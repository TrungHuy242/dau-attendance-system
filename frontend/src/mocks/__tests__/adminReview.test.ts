import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { faceProfileSchema, faceVerificationSchema, paginatedSchema, userSchema } from '@/shared/schemas';
import { db } from '../db';
import { ADMIN, QL_CHINH, QL_MOI, SV, dungMayChu, goi, login } from './mayChu';

dungMayChu();

const dsCho = z.array(faceVerificationSchema);
const trangUser = paginatedSchema(userSchema);
const LY_DO = 'Đã đối chiếu thẻ sinh viên';

/** Ten truong khong bao gio duoc xuat hien trong phan hoi "Cho xac minh" (BR-27). */
const TRUONG_CAM = /image|photo|anh|embedding|vector|feature|base64|url/i;

const tatCaKhoa = (v: unknown): string[] =>
  v && typeof v === 'object'
    ? Object.entries(v as Record<string, unknown>).flatMap(([k, x]) => [k, ...tatCaKhoa(x)])
    : [];

describe('MH-13 — danh sach ho so "Cho xac minh" (UC-22, BR-26, BR-27) — chi xem', () => {
  /** CLAUDE.md muc 12 — danh sach -> userId tu phan hoi -> bang ho so cung nguoi do. */
  it('duong man hinh: GET /admin/face-verifications -> userId tu phan hoi -> /face-profiles cung nguoi, dang Cho xac minh', async () => {
    const { accessToken } = await login(ADMIN);
    const ds = dsCho.parse(await (await goi(accessToken, '/admin/face-verifications')).json());
    expect(ds.length).toBeGreaterThan(0);
    expect(new Set(ds.map((v) => v.reason))).toEqual(new Set(['UPLOAD', 'DUPLICATE']));
    for (const v of ds) {
      const trang = paginatedSchema(faceProfileSchema).parse(
        await (await goi(accessToken, `/face-profiles?search=${encodeURIComponent(v.email)}`)).json(),
      );
      expect(trang.items.find((x) => x.userId === v.userId)?.status).toBe('PENDING_VERIFICATION');
      if (v.reason === 'DUPLICATE') expect(v.matched?.email).not.toBe(v.email);
    }
  });

  it('BR-27: phan hoi KHONG co truong anh hay dac trung nao; schema strict', async () => {
    const { accessToken } = await login(ADMIN);
    const tho: unknown = await (await goi(accessToken, '/admin/face-verifications')).json();
    const khoa = tatCaKhoa(tho);
    expect(khoa.length).toBeGreaterThan(0);
    expect(khoa.filter((k) => TRUONG_CAM.test(k))).toEqual([]);
    expect(() => dsCho.parse(tho)).not.toThrow();
  });

  it('Admin KHONG duyet / tu choi: endpoint duyet cu khong ton tai, ho so van Cho xac minh', async () => {
    const { accessToken } = await login(ADMIN);
    const [v] = dsCho.parse(await (await goi(accessToken, '/admin/face-verifications')).json());
    for (const duong of [`/admin/face-reviews/${v!.userId}/approve`, `/admin/face-verifications/${v!.userId}/approve`, `/admin/face-verifications/${v!.userId}/reject`]) {
      const res = await goi(accessToken, duong, 'POST', { reason: LY_DO }).catch(() => null);
      if (res) expect([200, 201, 204]).not.toContain(res.status);
    }
    expect(db.faceProfiles.find((p) => p.userId === v!.userId)!.status).toBe('PENDING_VERIFICATION');
  });

  it('vo hieu hoa tu danh sach (bat buoc ly do) -> DISABLED, roi khoi danh sach, ghi nhat ky', async () => {
    const { accessToken } = await login(ADMIN);
    const [v] = dsCho.parse(await (await goi(accessToken, '/admin/face-verifications')).json());
    expect((await goi(accessToken, `/face-profiles/${v!.userId}/disable`, 'POST', {})).status).toBe(400);
    const res = await goi(accessToken, `/face-profiles/${v!.userId}/disable`, 'POST', { reason: 'Nghi ngờ dùng ảnh người khác' });
    expect(res.status).toBe(200);
    expect(faceProfileSchema.parse(await res.json()).status).toBe('DISABLED');
    const conLai = dsCho.parse(await (await goi(accessToken, '/admin/face-verifications')).json());
    expect(conLai.map((x) => x.userId)).not.toContain(v!.userId);
    expect(db.auditLogs.some((l) => l.action === 'FACE_PROFILE_DISABLE' && l.targetId === v!.userId)).toBe(true);
  });

  it('nguoi quan ly va nguoi tham gia -> 403', async () => {
    expect((await goi((await login(QL_CHINH)).accessToken, '/admin/face-verifications')).status).toBe(403);
    expect((await goi((await login(SV)).accessToken, '/admin/face-verifications')).status).toBe(403);
  });
});

describe('MH-11 — cap / thu quyen Nguoi quan ly su kien (UC-19, BR-01)', () => {
  /** CLAUDE.md muc 12 — danh sach tai khoan -> id tu phan hoi -> cap quyen bang chinh id do. */
  it('duong man hinh: /users?role=PARTICIPANT -> id tu phan hoi -> cap quyen -> dang nhap lai co ORGANIZER', async () => {
    const { accessToken } = await login(ADMIN);
    const ds = trangUser.parse(await (await goi(accessToken, '/users?role=PARTICIPANT&pageSize=200')).json());
    const nguoi = ds.items.find((u) => u.isActive && !u.roles.includes('ORGANIZER') && !u.mustChangePassword)!;
    const res = await goi(accessToken, `/users/${nguoi.id}/organizer`, 'POST', { grant: true, reason: 'Phụ trách câu lạc bộ' });
    expect(res.status).toBe(200);
    expect(userSchema.parse(await res.json()).roles.sort()).toEqual(['ORGANIZER', 'PARTICIPANT']);

    const cuaHo = await login(nguoi.email);
    expect(cuaHo.user.roles).toContain('ORGANIZER');
    expect((await goi(cuaHo.accessToken, '/organizer/events')).status).toBe(200);
    expect(db.auditLogs.some((l) => l.action === 'USER_GRANT_ORGANIZER' && l.targetId === nguoi.id)).toBe(true);
  });

  it('thieu ly do -> 400; cap cho Admin -> 422; cap cho nguoi da co -> 409', async () => {
    const { accessToken } = await login(ADMIN);
    const sv = db.users.find((u) => u.email === SV)!;
    const admin = db.users.find((u) => u.email === ADMIN)!;
    const ql = db.users.find((u) => u.email === QL_MOI)!;
    expect((await goi(accessToken, `/users/${sv.id}/organizer`, 'POST', { grant: true })).status).toBe(400);
    expect((await goi(accessToken, `/users/${admin.id}/organizer`, 'POST', { grant: true, reason: LY_DO })).status).toBe(422);
    expect((await goi(accessToken, `/users/${ql.id}/organizer`, 'POST', { grant: true, reason: LY_DO })).status).toBe(409);
    expect(sv.roles).toEqual(['PARTICIPANT']);
  });

  it('thu quyen: con quan ly su kien chua ket thuc -> 409; khong con su kien nao -> thu duoc', async () => {
    const { accessToken } = await login(ADMIN);
    const chinh = db.users.find((u) => u.email === QL_CHINH)!;
    const moi = db.users.find((u) => u.email === QL_MOI)!;
    expect((await goi(accessToken, `/users/${chinh.id}/organizer`, 'POST', { grant: false, reason: LY_DO })).status).toBe(409);
    expect(chinh.roles).toContain('ORGANIZER');

    const res = await goi(accessToken, `/users/${moi.id}/organizer`, 'POST', { grant: false, reason: 'Hết nhiệm kỳ phụ trách' });
    expect(res.status).toBe(200);
    expect(userSchema.parse(await res.json()).roles).toEqual(['PARTICIPANT']);
    expect(db.auditLogs.some((l) => l.action === 'USER_REVOKE_ORGANIZER' && l.targetId === moi.id)).toBe(true);
  });

  it('nguoi quan ly khong cap quyen duoc -> 403', async () => {
    const { accessToken } = await login(QL_CHINH);
    const sv = db.users.find((u) => u.email === SV)!;
    expect((await goi(accessToken, `/users/${sv.id}/organizer`, 'POST', { grant: true, reason: LY_DO })).status).toBe(403);
  });
});
