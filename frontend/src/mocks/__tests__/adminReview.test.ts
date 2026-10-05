import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { faceProfileSchema, faceReviewSchema, paginatedSchema, userSchema } from '@/shared/schemas';
import { db } from '../db';
import { ADMIN, QL_CHINH, QL_MOI, SV, dungMayChu, goi, login } from './mayChu';

dungMayChu();

const dsDuyet = z.array(faceReviewSchema);
const trangUser = paginatedSchema(userSchema);
const LY_DO = 'Đã đối chiếu thẻ sinh viên';

/** Ten truong khong bao gio duoc xuat hien trong phan hoi duyet trung (BR-27). */
const TRUONG_CAM = /image|photo|anh|embedding|vector|feature|base64|url/i;

const tatCaKhoa = (v: unknown): string[] =>
  v && typeof v === 'object'
    ? Object.entries(v as Record<string, unknown>).flatMap(([k, x]) => [k, ...tatCaKhoa(x)])
    : [];

describe('MH-13 — hang cho duyet ho so trung (UC-22, BR-26, BR-27)', () => {
  /** CLAUDE.md muc 12 — danh sach -> id tu phan hoi -> chi tiet bang chinh id do. */
  it('duong man hinh: GET /admin/face-reviews -> id tu phan hoi -> GET /admin/face-reviews/:id', async () => {
    const { accessToken } = await login(ADMIN);
    const ds = dsDuyet.parse(await (await goi(accessToken, '/admin/face-reviews?status=PENDING')).json());
    expect(ds.length).toBeGreaterThan(0);
    for (const ban of ds) {
      const res = await goi(accessToken, `/admin/face-reviews/${ban.id}`);
      expect(res.status).toBe(200);
      const ct = faceReviewSchema.parse(await res.json());
      expect(ct.submitter.userId).toBe(ban.submitter.userId);
      expect(ct.matched.userId).not.toBe(ct.submitter.userId);
      expect(ct.submitter.faceStatus).toBe('PENDING_REVIEW');
      expect(ct.matched.faceStatus).toBe('ACTIVE');
    }
  });

  it('BR-27: phan hoi danh sach va chi tiet KHONG co truong anh hay dac trung nao', async () => {
    const { accessToken } = await login(ADMIN);
    const tho: unknown = await (await goi(accessToken, '/admin/face-reviews?status=ALL')).json();
    const khoa = tatCaKhoa(tho);
    expect(khoa.length).toBeGreaterThan(0);
    expect(khoa.filter((k) => TRUONG_CAM.test(k))).toEqual([]);
    // Schema `.strict()` — them bat ky truong la nao la hong ngay khi parse.
    expect(() => dsDuyet.parse(tho)).not.toThrow();
    const id = (tho as { id: string }[])[0]!.id;
    const ct: unknown = await (await goi(accessToken, `/admin/face-reviews/${id}`)).json();
    expect(tatCaKhoa(ct).filter((k) => TRUONG_CAM.test(k))).toEqual([]);
  });

  it('duyet -> ho so nguoi gui ACTIVE, roi khoi hang cho; duyet lan hai -> 409', async () => {
    const { accessToken } = await login(ADMIN);
    const [ban] = dsDuyet.parse(await (await goi(accessToken, '/admin/face-reviews')).json());
    const res = await goi(accessToken, `/admin/face-reviews/${ban!.id}/approve`, 'POST', { reason: LY_DO });
    expect(res.status).toBe(200);
    const kq = faceReviewSchema.parse(await res.json());
    expect(kq.status).toBe('APPROVED');
    expect(kq.submitter.faceStatus).toBe('ACTIVE');
    expect(kq.reason).toBe(LY_DO);

    // Bang ho so (the ben canh) thay ngay trang thai moi.
    const trang = paginatedSchema(faceProfileSchema).parse(
      await (await goi(accessToken, `/face-profiles?search=${encodeURIComponent(ban!.submitter.email)}`)).json(),
    );
    expect(trang.items.find((x) => x.userId === ban!.submitter.userId)?.status).toBe('ACTIVE');
    const conLai = dsDuyet.parse(await (await goi(accessToken, '/admin/face-reviews')).json());
    expect(conLai.map((x) => x.id)).not.toContain(ban!.id);

    expect((await goi(accessToken, `/admin/face-reviews/${ban!.id}/reject`, 'POST', { reason: LY_DO })).status).toBe(409);
    expect(db.auditLogs.some((l) => l.action === 'FACE_REVIEW_APPROVE' && l.targetId === ban!.submitter.userId)).toBe(true);
  });

  it('tu choi -> ho so nguoi gui ve NOT_ENROLLED, ghi nhat ky', async () => {
    const { accessToken } = await login(ADMIN);
    const [ban] = dsDuyet.parse(await (await goi(accessToken, '/admin/face-reviews')).json());
    const kq = faceReviewSchema.parse(
      await (await goi(accessToken, `/admin/face-reviews/${ban!.id}/reject`, 'POST', { reason: 'Không đối chiếu được giấy tờ' })).json(),
    );
    expect(kq.status).toBe('REJECTED');
    expect(kq.submitter.faceStatus).toBe('NOT_ENROLLED');
    expect(db.auditLogs.some((l) => l.action === 'FACE_REVIEW_REJECT' && l.targetId === ban!.submitter.userId)).toBe(true);
  });

  it('duyet / tu choi THIEU ly do -> 400, ho so van cho duyet', async () => {
    const { accessToken } = await login(ADMIN);
    const [ban] = dsDuyet.parse(await (await goi(accessToken, '/admin/face-reviews')).json());
    expect((await goi(accessToken, `/admin/face-reviews/${ban!.id}/approve`, 'POST', {})).status).toBe(400);
    expect((await goi(accessToken, `/admin/face-reviews/${ban!.id}/reject`, 'POST', { reason: ' ' })).status).toBe(400);
    expect(db.faceProfiles.find((p) => p.userId === ban!.submitter.userId)!.status).toBe('PENDING_REVIEW');
  });

  it('nguoi quan ly va nguoi tham gia -> 403', async () => {
    expect((await goi((await login(QL_CHINH)).accessToken, '/admin/face-reviews')).status).toBe(403);
    expect((await goi((await login(SV)).accessToken, '/admin/face-reviews')).status).toBe(403);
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
