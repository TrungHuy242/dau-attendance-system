import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  eventSchema,
  myRegistrationSchema,
  registrationRequestCreatedSchema,
  registrationRequestResultSchema,
  userSchema,
} from '@/shared/schemas';
import { db } from '../db';
import { SV, api, dungMayChu, goi } from './mayChu';

dungMayChu();

/** Dang ky qua link / QR (docs/05) — mock phai khop hop dong backend (registration_request_service). */

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
const form = (email: string) => ({ fullName: 'Lê Văn Link', email, organization: 'Khoa CNTT', phone: '' });

/** Duong man hinh: GET /public/events -> id TU PHAN HOI -> gui bieu mau (CLAUDE.md muc 12). */
async function suKienDangNhan() {
  const rows = z.array(eventSchema).parse(await (await api('/public/events?upcoming=true')).json());
  return rows.find((e) => e.audience === 'PUBLIC' && (e.capacity === null || e.registeredCount < e.capacity))!;
}

async function guiForm(eventId: string, email: string) {
  const res = await api(`/public/events/${eventId}/registration-requests`, json(form(email)));
  expect(res.status).toBe(201);
  return registrationRequestCreatedSchema.parse(await res.json());
}

const xacNhan = (requestId: string, code: string) => api(`/public/registration-requests/${requestId}/verify`, json({ code }));

describe('MH-08 — dang ky qua link / QR', () => {
  it('email moi: danh sach -> form -> ma -> tao tai khoan chua co mat khau, dang nhap, thay dang ky', async () => {
    const e = await suKienDangNhan();
    const tao = await guiForm(e.id, 'sv.2100008888@dau.edu.vn');
    expect(tao.emailMasked).toBe('s•••@dau.edu.vn');
    // Chua nhap ma: chua co tai khoan (BR-38)
    expect(db.users.some((u) => u.email === 'sv.2100008888@dau.edu.vn')).toBe(false);

    const res = await xacNhan(tao.requestId, db.lastVerifyCode!.code);
    expect(res.status).toBe(200);
    const kq = registrationRequestResultSchema.parse(await res.json());
    expect(kq).toMatchObject({ outcome: 'REGISTERED', accountCreated: true, signedIn: true, eventId: e.id });
    const user = userSchema.parse(kq.user);
    expect(user.hasPassword).toBe(false);
    expect(user.emailVerified).toBe(true);
    expect(user.studentCode).toBe('2100008888');

    const cuaToi = z.array(myRegistrationSchema).parse(await (await goi(kq.accessToken!, '/me/registrations')).json());
    expect(cuaToi.map((r) => r.event.id)).toContain(e.id);
    // Tai khoan chua co mat khau: dang nhap bang mat khau chung cua mock cung KHONG duoc (BR-39)
    const dn = await api('/auth/login', json({ email: 'sv.2100008888@dau.edu.vn', password: '123456' }));
    expect(dn.status).toBe(401);
  });

  it('email da co tai khoan co mat khau: ghi dang ky, KHONG cap phien, KHONG ghi de ho ten (BR-41)', async () => {
    const e = await suKienDangNhan();
    const sv = db.users.find((u) => u.email === SV)!;
    const tenCu = sv.fullName;
    const tao = await guiForm(e.id, SV);
    const kq = registrationRequestResultSchema.parse(await (await xacNhan(tao.requestId, db.lastVerifyCode!.code)).json());
    expect(kq.signedIn).toBe(false);
    expect(kq.accessToken).toBeNull();
    expect(kq.user).toBeNull();
    expect(db.users.find((u) => u.email === SV)!.fullName).toBe(tenCu);
  });

  it('ma sai -> 422 kem details.code; yeu cau da xong -> 404', async () => {
    const e = await suKienDangNhan();
    const tao = await guiForm(e.id, 'sai.ma@dau.edu.vn');
    const dung = db.lastVerifyCode!.code;
    const sai = await xacNhan(tao.requestId, dung === '000000' ? '111111' : '000000');
    expect(sai.status).toBe(422);
    expect(((await sai.json()) as { details: Record<string, string> }).details.code).toBeTruthy();
    expect((await xacNhan(tao.requestId, dung)).status).toBe(200);
    expect((await xacNhan(tao.requestId, dung)).status).toBe(404);
  });

  it('gui lai ma phai cho 60 giay', async () => {
    const e = await suKienDangNhan();
    const tao = await guiForm(e.id, 'cho.gui@dau.edu.vn');
    expect((await api(`/public/registration-requests/${tao.requestId}/resend`, { method: 'POST' })).status).toBe(422);
    db.registrationRequests.get(tao.requestId)!.lastSentAtMs -= 61_000;
    expect((await api(`/public/registration-requests/${tao.requestId}/resend`, { method: 'POST' })).status).toBe(204);
  });

  it('su kien noi bo: email ngoai ten mien -> 422 gan vao o email; ban nhap -> 404', async () => {
    const rows = z.array(eventSchema).parse(await (await api('/public/events?upcoming=true')).json());
    // Ten mien kiem TRUOC so cho (giong backend) -> khong can su kien con cho.
    const noiBo = rows.find((e) => e.audience === 'INTERNAL' && Date.parse(e.registrationDeadline) > Date.now());
    expect(noiBo, 'du lieu mau phai co su kien noi bo con han dang ky').toBeDefined();
    const res = await api(`/public/events/${noiBo!.id}/registration-requests`, json(form('khach@gmail.com')));
    expect(res.status).toBe(422);
    expect(((await res.json()) as { details: Record<string, string> }).details.email).toBeTruthy();
    expect((await api('/public/events/ev-09/registration-requests', json(form('a@dau.edu.vn')))).status).toBe(404);
  });

  it('dat mat khau lan dau roi dang nhap duoc; dat lan hai -> 409', async () => {
    const e = await suKienDangNhan();
    const tao = await guiForm(e.id, 'dat.mk@dau.edu.vn');
    const kq = registrationRequestResultSchema.parse(await (await xacNhan(tao.requestId, db.lastVerifyCode!.code)).json());
    const dat = await goi(kq.accessToken!, '/auth/set-password', 'POST', { newPassword: 'MatKhauMoi1', confirmPassword: 'MatKhauMoi1' });
    expect(dat.status).toBe(200);
    expect(userSchema.parse(await dat.json()).hasPassword).toBe(true);
    expect((await api('/auth/login', json({ email: 'dat.mk@dau.edu.vn', password: 'MatKhauMoi1' }))).status).toBe(200);
    expect((await goi(kq.accessToken!, '/auth/set-password', 'POST', { newPassword: 'MatKhauKhac2' })).status).toBe(409);
  });
});
