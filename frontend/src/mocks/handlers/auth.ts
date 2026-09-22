import { HttpResponse, http } from 'msw';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { MIN_PASSWORD_LENGTH, type AuthResponse } from '@/shared/schemas';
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
    const body = await readJson<{ email?: string; password?: string }>(request);

    const email = body?.email?.trim().toLowerCase() ?? '';
    const password = body?.password ?? '';

    if (!email || !password) {
      return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', {
        email: email ? '' : 'Nhập email',
        password: password ? '' : 'Nhập mật khẩu',
      });
    }

    const user = db.users.find((u) => u.email.toLowerCase() === email);

    // Khong phan biet "sai email" va "sai mat khau" — tranh do email ton tai hay khong.
    // So voi mat khau DANG CO HIEU LUC, khong voi hang so: sau khi doi mat khau
    // thi mat khau cu phai that bai (STEP6 muc 5).
    if (!user || password !== passwordOf(user.id)) {
      return errorResponse(API_ERROR_CODE.UNAUTHORIZED, 'Email hoặc mật khẩu không đúng.');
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

  http.post('*/api/auth/change-password', async ({ request }) => {
    await mockDelay();
    const g = guard(request);
    if (!g.ok) return g.response;

    const body = await readJson<{ currentPassword?: string; newPassword?: string }>(request);

    /**
     * Sai mat khau hien tai -> 422 BUSINESS_RULE_VIOLATION kem `details`, de man
     * hinh gan loi dung duoi o do (STEP6 muc 3). Khong dung thong bao chung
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
     * Doi mat khau lam moi token cu mat hieu luc (file 01 muc 5: tang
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
