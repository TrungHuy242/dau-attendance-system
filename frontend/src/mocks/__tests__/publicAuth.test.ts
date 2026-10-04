import { describe, expect, it } from 'vitest';
import { authResponseSchema, eventSchema, myRegistrationSchema, userSchema } from '@/shared/schemas';
import { z } from 'zod';
import { db } from '../db';
import { KHACH, SV, api, dungMayChu, goi, login } from './mayChu';

dungMayChu();

const ds = z.array(eventSchema);
const dangKyTk = (body: Record<string, unknown>) =>
  api('/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const tkMoi = (them: Record<string, unknown> = {}) => ({
  fullName: 'Phạm Thị Thu Hà',
  email: 'sv.2100009999@dau.edu.vn',
  password: 'matkhau2026',
  organization: 'Khoa Kiến trúc, ĐH Kiến trúc Đà Nẵng',
  ...them,
});

describe('MH-05, MH-06 — su kien cong khai, khong can dang nhap', () => {
  it('duong man hinh: GET /public/events (khong token) -> id tu phan hoi -> GET /public/events/:id', async () => {
    const res = await api('/public/events');
    expect(res.status).toBe(200);
    const rows = ds.parse(await res.json());
    expect(rows.length).toBeGreaterThan(0);
    const mot = rows[0]!;
    const ct = eventSchema.parse(await (await api(`/public/events/${mot.id}`)).json());
    expect(ct.id).toBe(mot.id);
    expect(ct.registeredCount).toBe(mot.registeredCount);
  });

  it('ban nhap KHONG bao gio lo ra: khong co trong danh sach, chi tiet -> 404', async () => {
    const rows = ds.parse(await (await api('/public/events')).json());
    expect(rows.some((e) => e.status === 'DRAFT')).toBe(false);
    expect((await api('/public/events/ev-09')).status).toBe(404);
  });

  it('BR-06: su kien noi bo VAN hien trong danh sach cong khai, kem doi tuong INTERNAL', async () => {
    const rows = ds.parse(await (await api('/public/events')).json());
    expect(rows.some((e) => e.audience === 'INTERNAL')).toBe(true);
  });

  it('loc sap dien ra -> chi su kien Da cong bo; loc trong nha / ngoai troi', async () => {
    const sapToi = ds.parse(await (await api('/public/events?upcoming=true')).json());
    expect(sapToi.length).toBeGreaterThan(0);
    expect(sapToi.every((e) => e.status === 'PUBLISHED')).toBe(true);
    const ngoai = ds.parse(await (await api('/public/events?venueType=OUTDOOR')).json());
    expect(ngoai.length).toBeGreaterThan(0);
    expect(ngoai.every((e) => e.venueType === 'OUTDOOR')).toBe(true);
  });

  it('duong man hinh dang ky: danh sach -> su kien dang nhan dang ky -> dang ky -> /me/registrations -> huy', async () => {
    const { accessToken } = await login(SV);
    const cuaToi = async () => z.array(myRegistrationSchema).parse(await (await goi(accessToken, '/me/registrations')).json());
    const daCo = new Set((await cuaToi()).map((r) => r.event.id));
    const rows = ds.parse(await (await api('/public/events?upcoming=true')).json());
    const e = rows.find((x) => x.audience === 'PUBLIC' && !daCo.has(x.id) && (x.capacity === null || x.registeredCount < x.capacity))!;

    const dk = await goi(accessToken, `/events/${e.id}/registrations`, 'POST');
    expect(dk.status).toBe(201);
    expect(myRegistrationSchema.parse(await dk.json()).event.registeredCount).toBe(e.registeredCount + 1);
    expect((await cuaToi()).some((r) => r.event.id === e.id)).toBe(true);

    expect((await goi(accessToken, `/events/${e.id}/registrations/me`, 'DELETE')).status).toBe(204);
    expect((await cuaToi()).some((r) => r.event.id === e.id)).toBe(false);
    expect(eventSchema.parse(await (await api(`/public/events/${e.id}`)).json()).registeredCount).toBe(e.registeredCount);
  });
});

describe('MH-02 — tao tai khoan', () => {
  it('tao tai khoan -> 201, dang nhap luon; Nguoi tham gia, email CHUA xac nhan, ho so chua co', async () => {
    const res = await dangKyTk(tkMoi({ phone: '0905123456' }));
    expect(res.status).toBe(201);
    const { accessToken, user } = authResponseSchema.parse(await res.json());
    expect(user.roles).toEqual(['PARTICIPANT']);
    expect(user.emailVerified).toBe(false);
    expect(user.phone).toBe('0905123456');
    expect(user.studentCode).toBe('2100009999');
    expect(db.faceProfiles.find((p) => p.userId === user.id)?.status).toBe('NOT_ENROLLED');
    expect((await goi(accessToken, '/auth/me')).status).toBe(200);
  });

  it('so dien thoai KHONG bat buoc; don vi BAT BUOC (BR-04); email trung -> 409', async () => {
    const khongSdt = await dangKyTk(tkMoi({ email: 'khach99@truong-ngoai.test' }));
    expect(khongSdt.status).toBe(201);
    expect(authResponseSchema.parse(await khongSdt.json()).user.phone).toBeNull();

    const thieuDonVi = await dangKyTk(tkMoi({ email: 'khac@truong-ngoai.test', organization: '' }));
    expect(thieuDonVi.status).toBe(400);
    expect(((await thieuDonVi.json()) as { details: Record<string, string> }).details.organization).toBeTruthy();

    const trung = await dangKyTk(tkMoi({ email: SV }));
    expect(trung.status).toBe(409);
    expect(((await trung.json()) as { details: Record<string, string> }).details.email).toBeTruthy();
  });
});

describe('MH-03 — xac nhan email bang ma gia', () => {
  it('sai ma -> 422 details.code; dung ma -> emailVerified; da xac nhan thi gui lai ma -> 409', async () => {
    const { accessToken, user } = authResponseSchema.parse(await (await dangKyTk(tkMoi())).json());
    const sai = await goi(accessToken, '/auth/verify-email', 'POST', { code: '000000' === db.verifyCodes.get(user.id) ? '111111' : '000000' });
    expect(sai.status).toBe(422);
    expect(((await sai.json()) as { details: Record<string, string> }).details.code).toBeTruthy();

    // Ma gia: cong cu dev doc dung cho nay de hien cho nguoi thu.
    expect(db.lastVerifyCode?.email).toBe(user.email);
    const dung = await goi(accessToken, '/auth/verify-email', 'POST', { code: db.lastVerifyCode!.code });
    expect(dung.status).toBe(200);
    expect(userSchema.parse(await dung.json()).emailVerified).toBe(true);
    expect((await goi(accessToken, '/auth/verify-email/send', 'POST')).status).toBe(409);
  });

  it('gui lai ma -> ma cu het hieu luc', async () => {
    const { accessToken, user } = authResponseSchema.parse(await (await dangKyTk(tkMoi())).json());
    const cu = db.verifyCodes.get(user.id)!;
    expect((await goi(accessToken, '/auth/verify-email/send', 'POST')).status).toBe(204);
    const moi = db.verifyCodes.get(user.id)!;
    if (moi !== cu) expect((await goi(accessToken, '/auth/verify-email', 'POST', { code: cu })).status).toBe(422);
    expect((await goi(accessToken, '/auth/verify-email', 'POST', { code: moi })).status).toBe(200);
  });

  it('BR-06 tron luong: tai khoan @dau.edu.vn moi tao chua dang ky duoc su kien noi bo; xac nhan xong thi duoc', async () => {
    const { accessToken } = authResponseSchema.parse(await (await dangKyTk(tkMoi())).json());
    const noiBo = ds.parse(await (await api('/public/events?upcoming=true')).json()).find((e) => e.audience === 'INTERNAL')!;
    // Tra mot cho de loi duy nhat con lai la dieu kien email.
    const i = db.registrations.findIndex((r) => r.eventId === noiBo.id);
    if (i >= 0) db.registrations.splice(i, 1);

    expect((await goi(accessToken, `/events/${noiBo.id}/registrations`, 'POST')).status).toBe(422);
    await goi(accessToken, '/auth/verify-email', 'POST', { code: db.lastVerifyCode!.code });
    expect((await goi(accessToken, `/events/${noiBo.id}/registrations`, 'POST')).status).toBe(201);
  });

  it('khach ngoai truong da xac nhan van KHONG dang ky duoc su kien noi bo', async () => {
    const { accessToken } = await login(KHACH);
    const noiBo = ds.parse(await (await api('/public/events?upcoming=true')).json()).find((e) => e.audience === 'INTERNAL')!;
    const i = db.registrations.findIndex((r) => r.eventId === noiBo.id);
    if (i >= 0) db.registrations.splice(i, 1);
    expect((await goi(accessToken, `/events/${noiBo.id}/registrations`, 'POST')).status).toBe(422);
  });
});
