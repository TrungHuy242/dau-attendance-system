import { describe, expect, it } from 'vitest';
import { db } from '../db';
import { MOCK_DELAY_MAX_MS, MOCK_DELAY_MIN_MS } from '../utils';
import { ADMIN, QL_CHINH, QL_KHAC, SV, api, dungMayChu, goi, login, withToken } from './mayChu';

dungMayChu();

const findUserTest = (id: string) => db.users.find((u) => u.id === id)!;

describe('UC-01 — dang nhap', () => {
  it('UC-01: ba tai khoan mock dang nhap duoc, moi tai khoan dung vai tro', async () => {
    // Vai tro cong don (docs/04 muc 1): nguoi quan ly su kien CUNG la nguoi tham gia.
    expect((await login(ADMIN)).user.roles).toEqual(['ADMIN']);
    expect((await login(QL_CHINH)).user.roles).toEqual(['PARTICIPANT', 'ORGANIZER']);
    expect((await login(SV)).user.roles).toEqual(['PARTICIPANT']);
  });

  it('UC-01: sai mat khau tra 401 va KHONG he lo email co ton tai hay khong', async () => {
    const dangNhap = (email: string, password: string) =>
      api('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
    const saiMatKhau = await dangNhap(ADMIN, 'sai-mat-khau');
    const khongCo = await dangNhap('khong-ton-tai@dau.edu.vn', '123456');
    expect(saiMatKhau.status).toBe(401);
    expect(khongCo.status).toBe(401);
    expect(await saiMatKhau.json()).toEqual(await khongCo.json());
  });

  it('UC-01: khong co token thi moi endpoint deu tra 401', async () => {
    expect((await api('/auth/me')).status).toBe(401);
    expect((await api('/organizer/events')).status).toBe(401);
    expect((await api('/audit-logs')).status).toBe(401);
  });
});

describe('Do tre gia — 400-900ms cho MOI handler TRU recognize', () => {
  /**
   * `POST /sessions/:id/recognize` CO CHU DICH bi loai khoi quy tac 400-900ms: vong nhan
   * dien chi cho MOT request chay mot luc (CLAUDE.md muc 7), ngu 400-900ms thi gan nhu moi
   * khung hinh bi bo. Cac endpoint con lai VAN phai cham, de con nhin thay Skeleton.
   */
  it('moi endpoint deu tre trong khoang 400-900ms', async () => {
    const { accessToken } = await login(QL_CHINH);
    for (const path of ['/auth/me', '/organizer/events', '/sessions/ses-01']) {
      const t0 = Date.now();
      await api(path, withToken(accessToken));
      const elapsed = Date.now() - t0;
      expect(elapsed, `${path} tre ${elapsed}ms`).toBeGreaterThanOrEqual(MOCK_DELAY_MIN_MS - 50);
      expect(elapsed, `${path} tre ${elapsed}ms`).toBeLessThan(MOCK_DELAY_MAX_MS + 600);
    }
  });
});

/**
 * MH-04 Doi mat khau. Doi mat khau phai co TAC DUNG THAT: dang nhap lai bang mat khau cu
 * phai that bai.
 */
describe('MH-04 — POST /auth/change-password', () => {
  const MOI = 'matkhaumoi2026';
  const doi = (token: string, currentPassword: string, newPassword: string) =>
    goi(token, '/auth/change-password', 'POST', { currentPassword, newPassword });
  const dangNhapTho = (email: string, password: string) =>
    api('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });

  it('MH-04: doi xong thi mat khau CU that bai, mat khau MOI dang nhap duoc', async () => {
    const { accessToken } = await login(QL_CHINH);
    expect((await doi(accessToken, '123456', MOI)).status).toBe(204);
    expect((await dangNhapTho(QL_CHINH, '123456')).status).toBe(401);
    expect((await dangNhapTho(QL_CHINH, MOI)).status).toBe(200);
  });

  it('MH-04: doi mat khau cua MINH khong anh huong tai khoan khac', async () => {
    const { accessToken } = await login(QL_CHINH);
    await doi(accessToken, '123456', MOI);
    expect((await dangNhapTho(QL_KHAC, '123456')).status).toBe(200);
  });

  it('MH-04: sai mat khau hien tai -> 422 kem details.currentPassword', async () => {
    const { accessToken } = await login(QL_CHINH);
    const res = await doi(accessToken, 'sai-bet', MOI);
    expect(res.status).toBe(422);
    const body = (await res.json()) as { code: string; details?: Record<string, string> };
    expect(body.code).toBe('BUSINESS_RULE_VIOLATION');
    expect(body.details?.currentPassword).toBeTruthy();
  });

  it('MH-04: mat khau moi duoi 8 ky tu -> 400 kem details.newPassword', async () => {
    const { accessToken } = await login(QL_CHINH);
    const res = await doi(accessToken, '123456', 'ngan12');
    expect(res.status).toBe(400);
    expect(((await res.json()) as { details?: Record<string, string> }).details?.newPassword).toBeTruthy();
  });

  it('MH-04: mat khau moi trung mat khau hien tai -> 400', async () => {
    const { accessToken } = await login(QL_CHINH);
    await doi(accessToken, '123456', MOI);
    const { accessToken: tokenMoi } = await login(QL_CHINH, MOI);
    expect((await doi(tokenMoi, MOI, MOI)).status).toBe(400);
  });

  it('MH-04: doi mat khau lam refresh token mat hieu luc', async () => {
    const { accessToken } = await login(QL_CHINH);
    await doi(accessToken, '123456', MOI);
    expect((await api('/auth/refresh', { method: 'POST' })).status).toBe(401);
  });

  it('MH-04: chua dang nhap thi khong goi duoc -> 401', async () => {
    const res = await api('/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: '123456', newPassword: MOI }),
    });
    expect(res.status).toBe(401);
  });
});

describe('MH-11 — reset mat khau va co mustChangePassword', () => {
  const GV_ID = 'u-gv-01';
  const reset = (token: string, userId: string, reason: string) =>
    goi(token, `/users/${userId}/reset-password`, 'POST', { reason });

  it('reset tra ve mat khau tam, mat khau cu that bai, va mat khau tam KHONG lo o GET /users', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await reset(accessToken, GV_ID, 'Người quản lý báo quên mật khẩu');
    expect(res.status).toBe(200);
    const { temporaryPassword } = (await res.json()) as { temporaryPassword: string };
    expect(temporaryPassword).toHaveLength(12);

    expect((await login(QL_CHINH)).accessToken).toBeUndefined();
    expect((await login(QL_CHINH, temporaryPassword)).accessToken).toBeTruthy();
    const ds = await goi(accessToken, '/users?pageSize=200');
    expect(JSON.stringify(await ds.json())).not.toContain(temporaryPassword);
  });

  it('SERVER chan: dang nhap bang mat khau tam -> /organizer/events tra 403 PASSWORD_CHANGE_REQUIRED', async () => {
    const admin = await login(ADMIN);
    const { temporaryPassword } = (await (await reset(admin.accessToken, GV_ID, 'Quên mật khẩu')).json()) as {
      temporaryPassword: string;
    };
    const { accessToken, user } = await login(QL_CHINH, temporaryPassword);
    expect(user.mustChangePassword).toBe(true);

    // Day la cho chan THAT. Guard cua router khong lien quan.
    const chan = await goi(accessToken, '/organizer/events');
    expect(chan.status).toBe(403);
    expect(((await chan.json()) as { code: string }).code).toBe('PASSWORD_CHANGE_REQUIRED');
  });

  it('SERVER chan: van di duoc cac duong toi thieu de doi mat khau, doi xong thi di lai binh thuong', async () => {
    const admin = await login(ADMIN);
    const { temporaryPassword } = (await (await reset(admin.accessToken, GV_ID, 'Quên mật khẩu')).json()) as {
      temporaryPassword: string;
    };
    const { accessToken } = await login(QL_CHINH, temporaryPassword);
    expect((await goi(accessToken, '/auth/me')).status).toBe(200);
    expect((await api('/auth/refresh', { method: 'POST' })).status).toBe(200);
    expect(
      (await goi(accessToken, '/auth/change-password', 'POST', { currentPassword: temporaryPassword, newPassword: 'matkhaumoi2026' }))
        .status,
    ).toBe(204);

    const sau = await login(QL_CHINH, 'matkhaumoi2026');
    expect(sau.user.mustChangePassword).toBe(false);
    expect((await goi(sau.accessToken, '/organizer/events')).status).toBe(200);
  });

  it('reset VO HIEU phien dang mo cua nguoi bi reset (token_version)', async () => {
    const { accessToken: tokenGV } = await login(QL_CHINH);
    expect((await goi(tokenGV, '/organizer/events')).status).toBe(200);
    // Gui tuong minh qua header Cookie: lop mock chi co mot o nho refresh dung chung.
    const refreshCuaGV = { Cookie: 'dau_refresh=u-gv-01~1' };
    expect((await api('/auth/refresh', { method: 'POST', headers: refreshCuaGV })).status).toBe(200);

    const { accessToken: adminToken } = await login(ADMIN);
    await reset(adminToken, GV_ID, 'Nghi ngờ tài khoản bị lộ');

    expect((await goi(tokenGV, '/organizer/events')).status).toBe(401);
    expect((await api('/auth/refresh', { method: 'POST', headers: refreshCuaGV })).status).toBe(401);
  });

  it('loc "chua doi mat khau lan dau" tra dung tai khoan vua reset', async () => {
    const { accessToken } = await login(ADMIN);
    expect((await reset(accessToken, GV_ID, 'Quên mật khẩu')).status).toBe(200);
    const { items } = (await (await goi(accessToken, '/users?mustChangePassword=true&pageSize=200')).json()) as {
      items: { id: string; mustChangePassword: boolean }[];
    };
    expect(items.map((u) => u.id)).toContain(GV_ID);
    expect(items.every((u) => u.mustChangePassword)).toBe(true);
  });

  it('reset KHONG dung cho chinh minh -> 422; THIEU ly do -> 400, mat khau khong doi', async () => {
    const { accessToken } = await login(ADMIN);
    expect((await reset(accessToken, 'u-admin-01', 'Thử tự cấp lại cho mình')).status).toBe(422);
    expect((await goi(accessToken, `/users/${GV_ID}/reset-password`, 'POST', {})).status).toBe(400);
    expect((await login(QL_CHINH)).accessToken).toBeTruthy();
  });
});

describe('MH-11 — tao / khoa / doi vai tro', () => {
  const moi = { fullName: 'Lê Văn Mới', email: 'moi@dau.edu.vn', organization: 'Phòng Đào tạo', roles: ['PARTICIPANT'] };

  it('tao tai khoan THIEU ly do -> 400; THIEU don vi -> 400; khong tao gi ca', async () => {
    const { accessToken } = await login(ADMIN);
    const truoc = db.users.length;
    const thieuLyDo = await goi(accessToken, '/users', 'POST', moi);
    expect(thieuLyDo.status).toBe(400);
    expect(((await thieuLyDo.json()) as { details?: Record<string, string> }).details?.reason).toBeTruthy();

    const thieuDonVi = await goi(accessToken, '/users', 'POST', { ...moi, organization: '', reason: 'Cán bộ mới nhận công tác' });
    expect(thieuDonVi.status).toBe(400);
    expect(((await thieuDonVi.json()) as { details?: Record<string, string> }).details?.organization).toBeTruthy();
    expect(db.users.length).toBe(truoc);
  });

  it('BR-35: tao tai khoan kem ly do -> 201, bat doi mat khau, ly do vao nhat ky', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await goi(accessToken, '/users', 'POST', { ...moi, reason: 'Cán bộ mới nhận công tác từ tháng 10' });
    expect(res.status).toBe(201);
    const user = (await res.json()) as { mustChangePassword: boolean; organization: string };
    expect(user.mustChangePassword).toBe(true);
    expect(user.organization).toBe('Phòng Đào tạo');

    const { items } = (await (await goi(accessToken, '/audit-logs')).json()) as { items: { action: string; reason: string | null }[] };
    expect(items.find((l) => l.action === 'USER_CREATE')?.reason).toBe('Cán bộ mới nhận công tác từ tháng 10');
  });

  it('Admin KHONG tu khoa, KHONG tu doi vai tro cua chinh minh -> 422; van doi duoc ten', async () => {
    const { accessToken } = await login(ADMIN);
    expect((await goi(accessToken, '/users/u-admin-01/lock', 'POST', { isActive: false, reason: 'Thử tự khóa' })).status).toBe(422);
    expect(findUserTest('u-admin-01').isActive).toBe(true);
    expect((await goi(accessToken, '/users/u-admin-01', 'PATCH', { roles: ['PARTICIPANT'] })).status).toBe(422);
    expect(findUserTest('u-admin-01').roles).toEqual(['ADMIN']);
    expect((await goi(accessToken, '/users/u-admin-01', 'PATCH', { fullName: 'Quản trị (đã đổi)' })).status).toBe(200);
  });

  it('Admin khoa duoc tai khoan NGUOI KHAC', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await goi(accessToken, '/users/u-gv-02/lock', 'POST', { isActive: false, reason: 'Nghỉ công tác từ tháng 10' });
    expect(res.status).toBe(200);
    expect(findUserTest('u-gv-02').isActive).toBe(false);
  });

  it('BR-01: Admin cap them ORGANIZER cho nguoi tham gia -> tap {PARTICIPANT, ORGANIZER}; tap sai -> 400', async () => {
    const { accessToken } = await login(ADMIN);
    const ok = await goi(accessToken, '/users/u-sv-001', 'PATCH', { roles: ['PARTICIPANT', 'ORGANIZER'] });
    expect(ok.status).toBe(200);
    expect(findUserTest('u-sv-001').roles.sort()).toEqual(['ORGANIZER', 'PARTICIPANT']);
    // BR-02: Admin khong kiem vai tro khac.
    expect((await goi(accessToken, '/users/u-sv-002', 'PATCH', { roles: ['ADMIN', 'PARTICIPANT'] })).status).toBe(400);
  });
});
