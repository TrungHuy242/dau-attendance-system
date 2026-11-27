import { describe, expect, it } from 'vitest';
import { eventSchema, registrationRowSchema, sessionSchema, type EventForm } from '@/shared/schemas';
import { z } from 'zod';
import { db } from '../db';
import { ADMIN, QL_MOI, QL_CHINH, QL_KHAC, SV, dungMayChu, goi, login } from './mayChu';

dungMayChu();

const dsSuKien = z.array(eventSchema);
const gio = (phutTuBayGio: number) => new Date(Date.now() + phutTuBayGio * 60_000).toISOString().replace(/\.\d{3}Z$/, '+00:00');

/** Form hop le: bat dau sau 3 ngay, keo dai 3 tieng. */
const formMoi = (them: Partial<EventForm> = {}): EventForm => ({
  name: 'Hội thảo Kiến trúc xanh',
  description: 'Chia sẻ kinh nghiệm thiết kế bền vững.',
  startsAt: gio(3 * 24 * 60),
  endsAt: gio(3 * 24 * 60 + 180),
  venueName: 'Hội trường A',
  venueType: 'INDOOR',
  capacity: 100,
  registrationDeadline: gio(2 * 24 * 60),
  audience: 'PUBLIC',
  hasGifts: false,
  giftQuantity: null,
  minPresencePercent: null,
  registrationForm: null,
  ...them,
});

/** Gia tri form tu mot su kien da co — de PATCH chi doi dung truong muon doi. */
const formTu = (e: z.infer<typeof eventSchema>): EventForm => ({
  name: e.name,
  description: e.description,
  startsAt: e.startsAt,
  endsAt: e.endsAt,
  venueName: e.venueName,
  venueType: e.venueType,
  capacity: e.capacity,
  registrationDeadline: e.registrationDeadline,
  audience: e.audience,
  hasGifts: e.hasGifts ?? false,
  giftQuantity: e.giftQuantity ?? null,
  minPresencePercent: e.minPresencePercent ?? null,
  registrationForm: e.registrationForm ?? null,
});

describe('MH-20 — GET /organizer/events', () => {
  it('chi su kien CUA MINH, ca ban nhap; khop schema', async () => {
    const { accessToken, user } = await login(QL_CHINH);
    const res = await goi(accessToken, '/organizer/events');
    expect(res.status).toBe(200);
    const ds = dsSuKien.parse(await res.json());
    expect(ds.length).toBeGreaterThan(0);
    expect(ds.every((e) => e.organizerId === user.id)).toBe(true);
    expect(ds.some((e) => e.status === 'DRAFT')).toBe(true);
  });

  it('hai nguoi quan ly thay hai tap su kien khong giao nhau', async () => {
    const a = dsSuKien.parse(await (await goi((await login(QL_CHINH)).accessToken, '/organizer/events')).json());
    const b = dsSuKien.parse(await (await goi((await login(QL_KHAC)).accessToken, '/organizer/events')).json());
    const idA = new Set(a.map((e) => e.id));
    expect(b.length).toBeGreaterThan(0);
    expect(b.some((e) => idA.has(e.id))).toBe(false);
  });

  it('nguoi quan ly chua co su kien -> mang rong, 200 chu KHONG phai 403', async () => {
    const res = await goi((await login(QL_MOI)).accessToken, '/organizer/events');
    expect(res.status).toBe(200);
    expect(dsSuKien.parse(await res.json())).toEqual([]);
  });

  it('nguoi tham gia khong thuoc ban to chuc nao -> 200 danh sach rong (docs/09 muc 6)', async () => {
    const res = await goi((await login(SV)).accessToken, '/organizer/events');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
  });
});

/**
 * CLAUDE.md muc 12 — DI DUNG DUONG man hinh di: MH-20 danh sach -> id tu phan hoi ->
 * MH-22 chi tiet + danh sach dang ky bang chinh id do.
 */
describe('MH-22 — chi tiet su kien va danh sach dang ky', () => {
  it('duong man hinh: MH-20 -> id -> GET /events/:id + /events/:id/registrations', async () => {
    const { accessToken } = await login(QL_CHINH);
    const ds = dsSuKien.parse(await (await goi(accessToken, '/organizer/events')).json());
    const coNguoi = ds.find((e) => e.registeredCount > 0)!;

    const ct = eventSchema.parse(await (await goi(accessToken, `/events/${coNguoi.id}`)).json());
    expect(ct.id).toBe(coNguoi.id);
    expect(ct.registeredCount).toBe(coNguoi.registeredCount);

    const dk = z.array(registrationRowSchema).parse(await (await goi(accessToken, `/events/${coNguoi.id}/registrations`)).json());
    expect(dk).toHaveLength(coNguoi.registeredCount);
    expect(dk.every((r) => r.eventId === coNguoi.id)).toBe(true);
  });

  it('BR-27: danh sach dang ky CHI co trang thai ho so — khong truong anh hay dac trung', async () => {
    const { accessToken } = await login(QL_CHINH);
    const tho = await (await goi(accessToken, '/events/ev-01/registrations')).text();
    for (const cam of ['imageUrl', 'photoUrl', 'avatar', 'thumbnail', 'embedding', 'vector']) expect(tho).not.toContain(cam);
    const dk = z.array(registrationRowSchema).parse(JSON.parse(tho));
    // Khach ngoai truong co trong danh sach, khong MSSV.
    expect(dk.some((r) => r.studentCode === null)).toBe(true);
  });

  it('pham vi: su kien da cong bo cua nguoi khac -> 403; ban nhap cua nguoi khac -> 404; Admin xem duoc', async () => {
    const khac = await login(QL_KHAC);
    expect((await goi(khac.accessToken, '/events/ev-01')).status).toBe(403);
    expect((await goi(khac.accessToken, '/events/ev-01/registrations')).status).toBe(403);
    // Ban nhap cua nguoi khac: khong lo su kien co ton tai.
    expect((await goi(khac.accessToken, '/events/ev-09')).status).toBe(404);
    const admin = await login(ADMIN);
    expect((await goi(admin.accessToken, '/events/ev-09')).status).toBe(200);
  });
});

describe('MH-21 — tao va sua su kien', () => {
  it('duong man hinh: tao ban nhap -> id tu phan hoi -> chi tiet -> cong bo -> hien o MH-20', async () => {
    const { accessToken, user } = await login(QL_CHINH);
    const tao = await goi(accessToken, '/events', 'POST', formMoi());
    expect(tao.status).toBe(201);
    const moi = eventSchema.parse(await tao.json());
    expect(moi.status).toBe('DRAFT');
    expect(moi.organizerId).toBe(user.id);
    expect(moi.registeredCount).toBe(0);

    expect(eventSchema.parse(await (await goi(accessToken, `/events/${moi.id}`)).json()).name).toBe('Hội thảo Kiến trúc xanh');

    const cb = await goi(accessToken, `/events/${moi.id}/publish`, 'POST');
    expect(cb.status).toBe(200);
    expect(eventSchema.parse(await cb.json()).status).toBe('PUBLISHED');
    // Cong bo lan hai -> 409.
    expect((await goi(accessToken, `/events/${moi.id}/publish`, 'POST')).status).toBe(409);

    const ds = dsSuKien.parse(await (await goi(accessToken, '/organizer/events')).json());
    expect(ds.find((e) => e.id === moi.id)?.status).toBe('PUBLISHED');
  });

  it('form sai -> 400 kem loi theo tung truong (cung schema voi form)', async () => {
    const { accessToken } = await login(QL_CHINH);
    const res = await goi(accessToken, '/events', 'POST', formMoi({ name: '', endsAt: gio(3 * 24 * 60 - 10) }));
    expect(res.status).toBe(400);
    const { details } = (await res.json()) as { details: Record<string, string> };
    expect(details.name).toBeTruthy();
    expect(details.endsAt).toBeTruthy();
  });

  it('BR-05: Admin KHONG tao su kien; nguoi tham gia KHONG tao -> 403', async () => {
    expect((await goi((await login(ADMIN)).accessToken, '/events', 'POST', formMoi())).status).toBe(403);
    expect((await goi((await login(SV)).accessToken, '/events', 'POST', formMoi())).status).toBe(403);
  });

  it('BR-05: nguoi quan ly KHAC khong sua duoc -> 403, su kien nguyen ven', async () => {
    const { accessToken } = await login(QL_KHAC);
    const goc = db.events.find((e) => e.id === 'ev-07')!.name;
    const res = await goi(accessToken, '/events/ev-07', 'PATCH', { values: formMoi({ name: 'Đổi tên trái phép' }) });
    expect(res.status).toBe(403);
    expect(db.events.find((e) => e.id === 'ev-07')!.name).toBe(goc);
  });
});

/** BR-33 — sua sau khi cong bo: doi thoi gian hoac dia diem bat buoc ly do; so cho khong duoi so dang ky. */
describe('BR-33 — sua su kien sau khi cong bo', () => {
  async function suKien(token: string, id: string) {
    return eventSchema.parse(await (await goi(token, `/events/${id}`)).json());
  }

  it('BR-33: doi DIA DIEM sau cong bo ma THIEU ly do -> 400 details.reason; kem ly do -> 200 va ghi nhat ky', async () => {
    const { accessToken } = await login(QL_CHINH);
    const e = await suKien(accessToken, 'ev-08');
    const values = { ...formTu(e), venueName: 'Hội trường B' };

    const thieu = await goi(accessToken, '/events/ev-08', 'PATCH', { values });
    expect(thieu.status).toBe(400);
    expect(((await thieu.json()) as { details: Record<string, string> }).details.reason).toBeTruthy();
    expect((await suKien(accessToken, 'ev-08')).venueName).toBe(e.venueName);

    const du = await goi(accessToken, '/events/ev-08', 'PATCH', { values, reason: 'Hội trường A đang sửa chữa' });
    expect(du.status).toBe(200);
    expect(eventSchema.parse(await du.json()).venueName).toBe('Hội trường B');

    const admin = await login(ADMIN);
    const { items } = (await (await goi(admin.accessToken, '/audit-logs?action=EVENT_UPDATE&pageSize=50')).json()) as {
      items: { targetId: string; reason: string | null }[];
    };
    expect(items.find((l) => l.targetId === 'ev-08')?.reason).toBe('Hội trường A đang sửa chữa');
  });

  it('BR-33: doi THOI GIAN sau cong bo ma thieu ly do -> 400', async () => {
    const { accessToken } = await login(QL_CHINH);
    const e = await suKien(accessToken, 'ev-08');
    const doiGio = { ...formTu(e), startsAt: gio(3 * 24 * 60 + 30) };
    expect((await goi(accessToken, '/events/ev-08', 'PATCH', { values: doiGio })).status).toBe(400);
  });

  it('BR-33: doi TEN, MO TA sau cong bo khong can ly do', async () => {
    const { accessToken } = await login(QL_CHINH);
    const e = await suKien(accessToken, 'ev-08');
    const res = await goi(accessToken, '/events/ev-08', 'PATCH', { values: { ...formTu(e), name: 'Tên mới của sự kiện' } });
    expect(res.status).toBe(200);
  });

  it('BR-33: ban nhap doi gio, doi noi tu do — khong ai dang ky nen khong can ly do', async () => {
    const { accessToken } = await login(QL_CHINH);
    const e = await suKien(accessToken, 'ev-09');
    const res = await goi(accessToken, '/events/ev-09', 'PATCH', { values: { ...formTu(e), venueName: 'Sân trường' } });
    expect(res.status).toBe(200);
  });

  it('BR-33: ha so cho thap hon so da dang ky -> 409 details.capacity', async () => {
    const { accessToken } = await login(QL_CHINH);
    const e = await suKien(accessToken, 'ev-08');
    const res = await goi(accessToken, '/events/ev-08', 'PATCH', { values: { ...formTu(e), capacity: e.registeredCount - 1 } });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { details: Record<string, string> }).details.capacity).toBeTruthy();
  });

  it('su kien da ket thuc -> khong sua duoc nua (409)', async () => {
    const { accessToken } = await login(QL_CHINH);
    const e = await suKien(accessToken, 'ev-04');
    expect(e.status).toBe('ENDED');
    expect((await goi(accessToken, '/events/ev-04', 'PATCH', { values: { ...formTu(e), name: 'Đổi sau khi kết thúc' } })).status).toBe(409);
  });
});

/**
 * BR-10, BR-11 — mo phien check-in. Moi su kien MOT phien, mo tay trong khung
 * [bat dau − 30 phut, ket thuc]. Su kien da ket thuc ma chua co phien: lap phien DA DONG.
 */
describe('BR-10, BR-11 — mo phien check-in', () => {
  it('BR-11: trong khung (bat dau sau 20 phut) -> 201 OPEN, moi nguoi dang ky mot dong Vang', async () => {
    const { accessToken } = await login(QL_CHINH);
    const e = eventSchema.parse(await (await goi(accessToken, '/events/ev-07')).json());
    const res = await goi(accessToken, '/events/ev-07/session', 'POST');
    expect(res.status).toBe(201);
    const phien = sessionSchema.parse(await res.json());
    expect(phien.status).toBe('OPEN');
    expect(phien.eventId).toBe('ev-07');
    expect(phien.stats.total).toBe(e.registeredCount);
    expect(phien.stats.absent).toBe(e.registeredCount);

    // MH-22 doc lai: su kien mang phien vua mo.
    const sau = eventSchema.parse(await (await goi(accessToken, '/events/ev-07')).json());
    expect(sau.checkinSession).toEqual({ id: phien.id, status: 'OPEN' });
  });

  it('BR-11: QUA SOM (hon 30 phut truoc gio bat dau) -> 422, khong tao phien', async () => {
    const { accessToken } = await login(QL_CHINH);
    const truoc = db.sessions.length;
    // ev-11 bat dau sau 2 ngay.
    const res = await goi(accessToken, '/events/ev-11/session', 'POST');
    expect(res.status).toBe(422);
    expect(((await res.json()) as { message: string }).message).toContain('30 phút');
    expect(db.sessions.length).toBe(truoc);
  });

  it('BR-11: BIEN — dung 30 phut truoc gio bat dau thi mo duoc', async () => {
    const e = db.events.find((x) => x.id === 'ev-11')!;
    // Dat gio bat dau = bay gio + 29 phut: da qua moc mo (bat dau − 30 phut).
    e.startsAt = gio(29);
    e.endsAt = gio(29 + 120);
    const { accessToken } = await login(QL_CHINH);
    expect((await goi(accessToken, '/events/ev-11/session', 'POST')).status).toBe(201);
  });

  it('BR-11: su kien DA KET THUC ma chua co phien -> lap phien DA DONG de check-in thu cong', async () => {
    const e = db.events.find((x) => x.id === 'ev-11')!;
    e.startsAt = gio(-300);
    e.endsAt = gio(-120);
    const { accessToken } = await login(QL_CHINH);
    const res = await goi(accessToken, '/events/ev-11/session', 'POST');
    expect(res.status).toBe(201);
    expect(sessionSchema.parse(await res.json()).status).toBe('CLOSED');
  });

  it('BR-10: su kien da co phien -> 409, khong tao them', async () => {
    const { accessToken } = await login(QL_CHINH);
    const truoc = db.sessions.length;
    expect((await goi(accessToken, '/events/ev-01/session', 'POST')).status).toBe(409);
    expect((await goi(accessToken, '/events/ev-05/session', 'POST')).status).toBe(409);
    expect(db.sessions.length).toBe(truoc);
  });

  it('ban nhap -> 422; su kien cua nguoi khac -> 403', async () => {
    const { accessToken } = await login(QL_CHINH);
    expect((await goi(accessToken, '/events/ev-09/session', 'POST')).status).toBe(422);
    expect((await goi((await login(QL_KHAC)).accessToken, '/events/ev-07/session', 'POST')).status).toBe(403);
  });
});
