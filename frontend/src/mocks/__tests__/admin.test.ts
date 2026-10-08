import { describe, expect, it } from 'vitest';
import { adminOverviewSchema, auditLogSchema, eventSchema, faceProfileSchema, paginatedSchema, userSchema } from '@/shared/schemas';
import { db } from '../db';
import { ADMIN, QL_MOI, QL_CHINH, QL_KHAC, SV, dungMayChu, goi, login } from './mayChu';

dungMayChu();

const trangSuKien = paginatedSchema(eventSchema);
const trangUser = paginatedSchema(userSchema);

describe('MH-12 — tat ca su kien (Admin chi xem va doi nguoi quan ly)', () => {
  it('Admin thay MOI su kien, ca ban nhap; phan trang o may chu', async () => {
    const { accessToken } = await login(ADMIN);
    const trang = trangSuKien.parse(await (await goi(accessToken, '/admin/events?pageSize=200')).json());
    expect(trang.total).toBe(db.events.length);
    expect(trang.items.some((e) => e.status === 'DRAFT')).toBe(true);
    const t1 = trangSuKien.parse(await (await goi(accessToken, '/admin/events?page=1&pageSize=5')).json());
    const t2 = trangSuKien.parse(await (await goi(accessToken, '/admin/events?page=2&pageSize=5')).json());
    expect(t2.items.some((e) => t1.items.some((x) => x.id === e.id))).toBe(false);
  });

  it('nguoi quan ly va nguoi tham gia -> 403', async () => {
    expect((await goi((await login(QL_CHINH)).accessToken, '/admin/events')).status).toBe(403);
    expect((await goi((await login(SV)).accessToken, '/admin/events')).status).toBe(403);
  });

  /**
   * CLAUDE.md muc 12 — duong man hinh: MH-12 danh sach -> su kien tu phan hoi -> danh sach
   * nguoi quan ly tu GET /users?role=ORGANIZER -> doi -> nguoi moi thay o MH-20 cua ho.
   */
  it('duong man hinh: MH-12 -> chon nguoi quan ly tu /users -> doi kem ly do -> hien o MH-20 cua nguoi moi', async () => {
    const { accessToken } = await login(ADMIN);
    const ds = trangSuKien.parse(await (await goi(accessToken, '/admin/events?pageSize=200')).json());
    const e = ds.items.find((x) => x.status === 'PUBLISHED' && x.organizerId === 'u-gv-01')!;
    const cacNguoi = trangUser.parse(await (await goi(accessToken, '/users?role=ORGANIZER&pageSize=200')).json());
    const moi = cacNguoi.items.find((u) => u.id !== e.organizerId && u.isActive)!;

    const res = await goi(accessToken, `/events/${e.id}/organizer`, 'PUT', { organizerId: moi.id, reason: 'Phân công lại theo khoa' });
    expect(res.status).toBe(200);
    expect(eventSchema.parse(await res.json()).organizerId).toBe(moi.id);

    const login2 = await login(moi.email);
    const cuaMoi = (await (await goi(login2.accessToken, '/organizer/events')).json()) as { id: string }[];
    expect(cuaMoi.map((x) => x.id)).toContain(e.id);

    const { items } = (await (await goi(accessToken, '/audit-logs?action=EVENT_ORGANIZER_CHANGE')).json()) as {
      items: { targetId: string; reason: string | null }[];
    };
    expect(items.find((l) => l.targetId === e.id)?.reason).toBe('Phân công lại theo khoa');
  });

  it('BR-05: doi nguoi quan ly THIEU ly do -> 400, khong doi', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await goi(accessToken, '/events/ev-07/organizer', 'PUT', { organizerId: 'u-gv-03' });
    expect(res.status).toBe(400);
    expect(db.events.find((e) => e.id === 'ev-07')!.organizerId).toBe('u-gv-01');
  });

  it('BR-09: phien dang MO -> 409; su kien da ket thuc -> 409', async () => {
    const { accessToken } = await login(ADMIN);
    expect((await goi(accessToken, '/events/ev-01/organizer', 'PUT', { organizerId: 'u-gv-03', reason: 'Đổi giữa phiên' })).status).toBe(409);
    expect((await goi(accessToken, '/events/ev-04/organizer', 'PUT', { organizerId: 'u-gv-03', reason: 'Đổi sau khi xong' })).status).toBe(409);
  });

  it('nguoi nhan khong phai nguoi quan ly su kien -> 400', async () => {
    const { accessToken } = await login(ADMIN);
    expect((await goi(accessToken, '/events/ev-07/organizer', 'PUT', { organizerId: 'u-sv-001', reason: 'Giao cho sinh viên' })).status).toBe(400);
  });

  it('chi Admin doi duoc — nguoi quan ly tu doi -> 403', async () => {
    const { accessToken } = await login(QL_CHINH);
    expect((await goi(accessToken, '/events/ev-07/organizer', 'PUT', { organizerId: 'u-gv-03', reason: 'Tự chuyển giao' })).status).toBe(403);
  });
});

describe('MH-13 — ho so khuon mat (chi trang thai)', () => {
  it('BR-27: phan hoi KHONG chua anh, duong dan anh hay dac trung', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await goi(accessToken, '/face-profiles?pageSize=200');
    expect(res.status).toBe(200);
    const tho = await res.text();
    for (const cam of ['imageUrl', 'photoUrl', 'avatar', 'thumbnail', 'embedding', 'vector']) expect(tho).not.toContain(cam);
    const { items } = JSON.parse(tho) as { items: unknown[] };
    expect(() => items.forEach((p) => faceProfileSchema.parse(p))).not.toThrow();
  });

  it('BR-02: Admin khong co ho so khuon mat; loc theo trang thai, tim theo email', async () => {
    const { accessToken } = await login(ADMIN);
    const tatCa = (await (await goi(accessToken, '/face-profiles?pageSize=200')).json()) as { items: { userId: string }[] };
    expect(tatCa.items.some((p) => p.userId === 'u-admin-01')).toBe(false);

    const cho = (await (await goi(accessToken, '/face-profiles?status=PENDING_VERIFICATION&pageSize=200')).json()) as { items: { status: string }[] };
    expect(cho.items.length).toBeGreaterThan(0);
    expect(cho.items.every((p) => p.status === 'PENDING_VERIFICATION')).toBe(true);

    const tim = (await (await goi(accessToken, '/face-profiles?search=khach01')).json()) as { items: { email: string }[] };
    expect(tim.items.map((p) => p.email)).toEqual(['khach01@truong-ngoai.test']);
  });

  it('vo hieu hoa BAT BUOC ly do; thieu -> 400 va trang thai giu nguyen', async () => {
    const { accessToken } = await login(ADMIN);
    const hoSo = db.faceProfiles.find((p) => p.status === 'ACTIVE')!;
    expect((await goi(accessToken, `/face-profiles/${hoSo.userId}/disable`, 'POST', {})).status).toBe(400);
    expect(db.faceProfiles.find((p) => p.userId === hoSo.userId)!.status).toBe('ACTIVE');

    const du = await goi(accessToken, `/face-profiles/${hoSo.userId}/disable`, 'POST', { reason: 'Ảnh gửi lên không đạt chất lượng' });
    expect(du.status).toBe(200);
    expect(faceProfileSchema.parse(await du.json()).status).toBe('DISABLED');
  });

  it('xoa du lieu -> NOT_ENROLLED, mat luon dong y, version ve 0', async () => {
    const { accessToken } = await login(ADMIN);
    const hoSo = db.faceProfiles.find((p) => p.status === 'ACTIVE')!;
    const res = await goi(accessToken, `/face-profiles/${hoSo.userId}`, 'DELETE', { reason: 'Người dùng yêu cầu rút đồng ý' });
    expect(res.status).toBe(200);
    const sau = faceProfileSchema.parse(await res.json());
    expect(sau.status).toBe('NOT_ENROLLED');
    expect(sau.hasConsent).toBe(false);
    expect(sau.version).toBe(0);
  });

  it('BR-27: nguoi quan ly su kien KHONG xem, vo hieu hoa hay xoa ho so -> 403', async () => {
    const { accessToken } = await login(QL_CHINH);
    const hoSo = db.faceProfiles.find((p) => p.status === 'ACTIVE')!;
    expect((await goi(accessToken, '/face-profiles')).status).toBe(403);
    expect((await goi(accessToken, `/face-profiles/${hoSo.userId}/disable`, 'POST', { reason: 'Thử vượt quyền' })).status).toBe(403);
    expect((await goi(accessToken, `/face-profiles/${hoSo.userId}`, 'DELETE', { reason: 'Thử vượt quyền' })).status).toBe(403);
    expect(db.faceProfiles.find((p) => p.userId === hoSo.userId)!.status).toBe('ACTIVE');
  });
});

describe('MH-14 — nhat ky he thong', () => {
  it('loc theo vai tro, hanh dong va doi tuong', async () => {
    const { accessToken } = await login(ADMIN);
    const a = (await (await goi(accessToken, '/audit-logs?actorRole=ORGANIZER&pageSize=200')).json()) as { items: { actorRole: string }[] };
    expect(a.items.length).toBeGreaterThan(0);
    expect(a.items.every((l) => l.actorRole === 'ORGANIZER')).toBe(true);
    const b = (await (await goi(accessToken, '/audit-logs?action=SESSION_CONFIRM&pageSize=200')).json()) as { items: { action: string }[] };
    expect(b.items.every((l) => l.action === 'SESSION_CONFIRM')).toBe(true);
    const c = (await (await goi(accessToken, '/audit-logs?targetType=Event&pageSize=200')).json()) as { items: { targetType: string }[] };
    expect(c.items.length).toBeGreaterThan(0);
    expect(c.items.every((l) => l.targetType === 'Event')).toBe(true);
  });

  it('phan trang o PHIA MAY CHU; moi dong khop schema, khong co TRUONG anh hay dac trung', async () => {
    const { accessToken } = await login(ADMIN);
    const t1 = (await (await goi(accessToken, '/audit-logs?page=1&pageSize=5')).json()) as { items: { id: string }[]; total: number };
    const t2 = (await (await goi(accessToken, '/audit-logs?page=2&pageSize=5')).json()) as { items: { id: string }[] };
    expect(t1.items).toHaveLength(5);
    expect(t2.items.some((l) => t1.items.some((x) => x.id === l.id))).toBe(false);

    const { items } = (await (await goi(accessToken, '/audit-logs?pageSize=200')).json()) as { items: Record<string, unknown>[] };
    const CAM = ['imageurl', 'photourl', 'avatar', 'thumbnail', 'embedding', 'vector'];
    for (const dong of items) for (const ten of Object.keys(dong)) expect(CAM).not.toContain(ten.toLowerCase());
    expect(() => items.forEach((l) => auditLogSchema.parse(l))).not.toThrow();
  });

  /**
   * TEST-01 — man hinh bam vao dong "sua ket qua" roi goi `/attendance/{targetId}/changes`.
   * targetId tro nham loai doi tuong thi Drawer nhan 404.
   */
  it('TEST-01: targetId cua dong "sua ket qua" tro DUNG toi ban ghi co lich su', async () => {
    const { accessToken } = await login(ADMIN);
    const { items } = (await (await goi(accessToken, '/audit-logs?action=ATTENDANCE_UPDATE&pageSize=50')).json()) as {
      items: { targetId: string; targetType: string }[];
    };
    expect(items.length).toBeGreaterThan(0);
    for (const dong of items) {
      expect(dong.targetType).toBe('AttendanceRecord');
      const ls = await goi(accessToken, `/attendance/${dong.targetId}/changes`);
      expect(ls.status).toBe(200);
      expect(((await ls.json()) as unknown[]).length).toBeGreaterThan(0);
    }
  });

  it('nguoi quan ly khong xem duoc nhat ky -> 403; khong co endpoint sua hay xoa nhat ky', async () => {
    expect((await goi((await login(QL_CHINH)).accessToken, '/audit-logs')).status).toBe(403);
    const { accessToken } = await login(ADMIN);
    const mot = db.auditLogs[0]!;
    for (const method of ['PATCH', 'DELETE', 'PUT']) {
      const res = await goi(accessToken, `/audit-logs/${mot.id}`, method).catch(() => null);
      if (res) expect([200, 201, 204]).not.toContain(res.status);
    }
  });
});

describe('MH-10 — GET /admin/overview', () => {
  it('so lieu khop schema va khop du lieu goc', async () => {
    const { accessToken } = await login(ADMIN);
    const so = adminOverviewSchema.parse(await (await goi(accessToken, '/admin/overview')).json());
    expect(so.eventCount).toBe(db.events.filter((e) => e.publishedAt !== null).length);
    expect(so.faceProfileActiveCount).toBe(db.faceProfiles.filter((p) => p.status === 'ACTIVE').length);
    expect(so.faceProfilePendingVerificationCount).toBe(db.faceProfiles.filter((p) => p.status === 'PENDING_VERIFICATION').length);
    expect(so.faceProfilePendingVerificationCount).toBeGreaterThan(0);
    expect(so.openSessionCount).toBe(db.sessions.filter((s) => s.status === 'OPEN').length);
  });

  it('BR-21: ty le thu cong tren cap (nguoi, su kien) da xac nhan; nguoi khong den khong vao mau so', async () => {
    const { accessToken } = await login(ADMIN);
    const so = adminOverviewSchema.parse(await (await goi(accessToken, '/admin/overview')).json());
    const daXacNhan = new Set(db.sessions.filter((s) => s.status === 'CONFIRMED').map((s) => s.id));
    const thamGia = db.attendance.filter((r) => daXacNhan.has(r.sessionId) && r.status === 'PRESENT');
    const thuCong = thamGia.filter((r) => r.source === 'MANUAL');
    expect(so.totalParticipations).toBe(thamGia.length);
    expect(so.manualParticipations).toBe(thuCong.length);
    expect(so.manualRatePercent).toBeCloseTo((thuCong.length / thamGia.length) * 100, 1);
    expect(so.totalParticipations).toBeLessThan(db.attendance.filter((r) => daXacNhan.has(r.sessionId)).length);
  });

  it('nguoi quan ly khong xem duoc tong quan toan truong -> 403', async () => {
    expect((await goi((await login(QL_KHAC)).accessToken, '/admin/overview')).status).toBe(403);
    expect((await goi((await login(QL_MOI)).accessToken, '/admin/overview')).status).toBe(403);
  });
});
