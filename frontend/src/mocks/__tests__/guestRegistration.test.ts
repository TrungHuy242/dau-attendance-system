import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { eventSchema, guestRegistrationResultSchema, myRegistrationSchema, userSchema } from '@/shared/schemas';
import { db } from '../db';
import { SV, api, dungMayChu, goi } from './mayChu';

dungMayChu();

/** Dang ky qua link / QR, MOT bieu mau chung (docs/05 v0.3) — mock phai khop backend (guest_registration_service). */

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
const form = (email: string, them: Record<string, unknown> = {}) => ({
  fullName: 'Lê Khách Link',
  email,
  organization: 'Công ty Thử Nghiệm',
  phone: '',
  ...them,
});

/** Con cho VA con han dang ky. */
const dangNhan = (e: z.infer<typeof eventSchema>) =>
  (e.capacity === null || e.registeredCount < e.capacity) && Date.parse(e.registrationDeadline) > Date.now();

/** Duong man hinh: GET /public/events -> id TU PHAN HOI -> gui bieu mau (CLAUDE.md muc 12). */
async function suKienCongKhaiConCho() {
  const rows = z.array(eventSchema).parse(await (await api('/public/events?upcoming=true')).json());
  return rows.find((e) => e.audience === 'PUBLIC' && dangNhan(e))!;
}

const dangKy = (eventId: string, email: string, them: Record<string, unknown> = {}) =>
  api(`/public/events/${eventId}/guest-registrations`, json(form(email, them)));

describe('MH-08 — dang ky khach qua link / QR (khong ma email)', () => {
  it('khach moi: danh sach -> form -> tao tai khoan khach, cap phien, thay dang ky; gui anh -> Cho xac minh ly do GUEST', async () => {
    const e = await suKienCongKhaiConCho();
    const res = await dangKy(e.id, 'khach.moi@truong-ngoai.test');
    expect(res.status).toBe(201);
    const kq = guestRegistrationResultSchema.parse(await res.json());
    expect(kq).toMatchObject({ outcome: 'REGISTERED', accountCreated: true, signedIn: true, eventId: e.id });
    const user = userSchema.parse(kq.user);
    expect(user.isGuest).toBe(true);
    expect(user.hasPassword).toBe(false);
    expect(user.emailVerified).toBe(false);

    const cuaToi = z.array(myRegistrationSchema).parse(await (await goi(kq.accessToken!, '/me/registrations')).json());
    expect(cuaToi.map((r) => r.event.id)).toContain(e.id);

    // Khach khong co email da xac nhan VAN gui duoc anh; anh luon cho xac minh, ly do GUEST
    const gui = await goi(kq.accessToken!, '/me/face-profile/upload', 'POST', {
      imageBase64: 'data:image/jpeg;base64,AAAA',
      consentAccepted: true,
      consentVersion: '2026-10-v1',
    });
    expect(gui.status).toBe(200);
    expect(db.faceVerifications.find((v) => v.userId === user.id)?.reason).toBe('GUEST');
  });

  it('email tai khoan truong + ho ten khop (khac hoa thuong) -> ghi vao tai khoan do, KHONG cap phien', async () => {
    const sv = db.users.find((u) => u.email === SV)!;
    const rows = z.array(eventSchema).parse(await (await api('/public/events?upcoming=true')).json());
    // Su kien cong khai con cho ma SV CHUA dang ky (du lieu mau co dang ky san).
    const e = rows.find((x) => x.audience === 'PUBLIC' && dangNhan(x) && !db.registrations.some((r) => r.eventId === x.id && r.participantId === sv.id))!;
    expect(e, 'can mot su kien SV chua dang ky').toBeDefined();
    const res = await dangKy(e.id, SV.toUpperCase(), { fullName: `  ${sv.fullName.toUpperCase()} ` });
    expect(res.status).toBe(201);
    const kq = guestRegistrationResultSchema.parse(await res.json());
    expect(kq).toMatchObject({ outcome: 'REGISTERED', schoolAccount: true, accountCreated: false, signedIn: false, accessToken: null, user: null });
    expect(db.registrations.some((r) => r.eventId === e.id && r.participantId === sv.id)).toBe(true);
    expect(db.users.find((u) => u.id === sv.id)!.organization).toBe(sv.organization); // khong sua tai khoan
  });

  it('email tai khoan truong + ho ten KHONG khop -> 422 gan o Ho ten, khong ghi dang ky', async () => {
    const e = await suKienCongKhaiConCho();
    const truoc = db.registrations.length;
    const res = await dangKy(e.id, SV, { fullName: 'Người Gõ Hộ' });
    expect(res.status).toBe(422);
    expect(((await res.json()) as { details: Record<string, string> }).details.fullName).toMatch(/không khớp/);
    expect(db.registrations.length).toBe(truoc);
  });

  it('khach quay lai: ghi dang ky nhung KHONG cap phien; da dang ky -> ALREADY_REGISTERED', async () => {
    const rows = z.array(eventSchema).parse(await (await api('/public/events?upcoming=true')).json());
    const conCho = rows.filter((e) => e.audience === 'PUBLIC' && dangNhan(e));
    expect(conCho.length).toBeGreaterThanOrEqual(2);
    const [e1, e2] = conCho;
    await dangKy(e1!.id, 'khach.quay.lai@truong-ngoai.test');
    const lan2 = guestRegistrationResultSchema.parse(await (await dangKy(e2!.id, 'khach.quay.lai@truong-ngoai.test')).json());
    expect(lan2).toMatchObject({ outcome: 'REGISTERED', accountCreated: false, signedIn: false, accessToken: null, user: null });
    const lan3 = guestRegistrationResultSchema.parse(await (await dangKy(e2!.id, 'khach.quay.lai@truong-ngoai.test')).json());
    expect(lan3.outcome).toBe('ALREADY_REGISTERED');
  });

  it('su kien noi bo: email ngoai -> 422 chi nhan tai khoan truong; ban nhap -> 404; du lieu sai -> 400 theo tung o', async () => {
    const rows = z.array(eventSchema).parse(await (await api('/public/events?upcoming=true')).json());
    const noiBo = rows.find((e) => e.audience === 'INTERNAL' && Date.parse(e.registrationDeadline) > Date.now());
    expect(noiBo, 'du lieu mau phai co su kien noi bo con han dang ky').toBeDefined();
    const truocTk = db.users.length;
    const res = await dangKy(noiBo!.id, 'khach@truong-ngoai.test');
    expect(res.status).toBe(422);
    expect(((await res.json()) as { message: string }).message).toMatch(/tài khoản trường/);
    expect(db.users.length).toBe(truocTk); // khong tao tai khoan khach
    expect((await dangKy('ev-09', 'a@truong-ngoai.test')).status).toBe(404);
    const sai = await api(`/public/events/${(await suKienCongKhaiConCho()).id}/guest-registrations`, json({ fullName: '', email: 'x', organization: '' }));
    expect(sai.status).toBe(400);
  });
});
