import { HttpResponse, http } from 'msw';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { MIN_PASSWORD_LENGTH, type AuthResponse } from '@/shared/schemas';
import { isStudentCode } from '@/shared/utils/studentCode';
import { db, findUser, passwordOf, setPassword } from '../db';
import {
  bumpTokenVersion,
  clearRefreshCookieHeader,
  forgetRefresh,
  guard,
  issueAccessToken,
  readRefreshUserId,
  refreshCookieHeader,
  rememberRefresh,
} from '../session';
import { errorResponse, mockDelay, readJson, validationError } from '../utils';

const authBody = (userId: string): AuthResponse => ({
  accessToken: issueAccessToken(userId),
  user: findUser(userId)!,
});

export const authHandlers = [
  http.post('*/api/auth/login', async ({ request }) => {
    await mockDelay();
    // BR-47 — khop may chu that: khoa `identifier` (email HOAC MSSV), van nhan khoa `email` cu.
    const body = await readJson<{ identifier?: string; email?: string; password?: string }>(request);

    const identifier = (body?.identifier ?? body?.email ?? '').trim().toLowerCase();
    const password = body?.password ?? '';

    if (!identifier || !password) {
      return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', {
        identifier: identifier ? '' : 'Nhập email hoặc MSSV',
        password: password ? '' : 'Nhập mật khẩu',
      });
    }

    // Tai khoan CO MSSV chi dang nhap bang MSSV; go email cua ho coi nhu khong co tai khoan.
    const user = isStudentCode(identifier)
      ? db.users.find((u) => u.studentCode === identifier)
      : db.users.find((u) => u.email.toLowerCase() === identifier && !u.studentCode);

    // Khong phan biet "sai email" va "sai mat khau" — tranh do email ton tai hay khong.
    // So voi mat khau DANG CO HIEU LUC, khong voi hang so: sau khi doi mat khau
    // thi mat khau cu phai that bai .
    // Tai khoan tao qua link / QR chua dat mat khau (BR-39): bao y het sai mat khau.
    if (!user || !user.hasPassword || password !== passwordOf(user.id)) {
      return errorResponse(API_ERROR_CODE.UNAUTHORIZED, 'Tài khoản hoặc mật khẩu không đúng.');
    }

    if (!user.isActive) {
      return errorResponse(
        API_ERROR_CODE.FORBIDDEN,
        'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.',
      );
    }

    rememberRefresh(user.id);
    return HttpResponse.json(authBody(user.id), {
      headers: { 'Set-Cookie': refreshCookieHeader(user.id) },
    });
  }),

  /** Khong co body, danh tinh doc tu cookie refresh. */
  http.post('*/api/auth/refresh', async ({ cookies }) => {
    await mockDelay();
    const userId = readRefreshUserId(cookies);
    const user = userId ? findUser(userId) : undefined;

    if (!user || !user.isActive) {
      forgetRefresh();
      return errorResponse(
        API_ERROR_CODE.UNAUTHORIZED,
        'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.',
      );
    }

    rememberRefresh(user.id);
    return HttpResponse.json(authBody(user.id), {
      headers: { 'Set-Cookie': refreshCookieHeader(user.id) },
    });
  }),

  http.post('*/api/auth/logout', async () => {
    await mockDelay();
    forgetRefresh();
    return new HttpResponse(null, {
      status: 204,
      headers: { 'Set-Cookie': clearRefreshCookieHeader() },
    });
  }),

  http.get('*/api/auth/me', async ({ request }) => {
    await mockDelay();
    const g = guard(request);
    if (!g.ok) return g.response;
    return HttpResponse.json(g.user);
  }),

  /**
   * POST /auth/set-password — BR-40: tai khoan tao qua link / QR dat mat khau LAN DAU, khong hoi mat
   * khau cu. Da co mat khau -> 409. Phien dang dung giu nguyen (khong tang phien ban token).
   */
  http.post('*/api/auth/set-password', async ({ request }) => {
    await mockDelay();
    const g = guard(request);
    if (!g.ok) return g.response;
    if (g.user.hasPassword) return errorResponse(API_ERROR_CODE.CONFLICT, 'Tài khoản đã có mật khẩu — hãy dùng Đổi mật khẩu.');
    const body = await readJson<{ newPassword?: string }>(request);
    const moi = body?.newPassword ?? '';
    if (moi.length < MIN_PASSWORD_LENGTH) {
      return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', {
        newPassword: `Mật khẩu mới tối thiểu ${MIN_PASSWORD_LENGTH} ký tự`,
      });
    }
    setPassword(g.user.id, moi);
    g.user.hasPassword = true;
    return HttpResponse.json(findUser(g.user.id));
  }),

  http.post('*/api/auth/change-password', async ({ request }) => {
    await mockDelay();
    const g = guard(request);
    if (!g.ok) return g.response;

    const body = await readJson<{ currentPassword?: string; newPassword?: string }>(request);

    /**
     * Sai mat khau hien tai -> 422 BUSINESS_RULE_VIOLATION kem `details`, de man
     * hinh gan loi dung duoi o do . Khong dung thong bao chung
     * chung: nguoi dung phai biet o NAO sai, khong phai doan.
     */
    if (body?.currentPassword !== passwordOf(g.user.id)) {
      return errorResponse(
        API_ERROR_CODE.BUSINESS_RULE_VIOLATION,
        'Mật khẩu hiện tại không đúng.',
        { currentPassword: 'Mật khẩu hiện tại không đúng' },
      );
    }

    const newPassword = body?.newPassword ?? '';
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', {
        newPassword: `Mật khẩu mới tối thiểu ${MIN_PASSWORD_LENGTH} ký tự`,
      });
    }
    if (newPassword === body?.currentPassword) {
      return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', {
        newPassword: 'Mật khẩu mới phải khác mật khẩu hiện tại',
      });
    }

    setPassword(g.user.id, newPassword);
    // Doi mat khau xong thi het bi ep: co go, nguoi dung di lai binh thuong.
    g.user.mustChangePassword = false;
    bumpTokenVersion(g.user.id);

    /**
     * Doi mat khau lam moi token cu mat hieu luc (tang
     * `token_version`). Mo phong bang cach quen refresh token ngay tai day, nen
     * FE khong the tu cuu phien — dung phai dang nhap lai.
     */
    forgetRefresh();

    return new HttpResponse(null, {
      status: 204,
      headers: { 'Set-Cookie': clearRefreshCookieHeader() },
    });
  }),
];
