import { HttpResponse, http } from 'msw';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import type { AuthResponse } from '@/shared/schemas';
import { MOCK_PASSWORD } from '../data';
import { db, findUser } from '../db';
import {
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
    if (!user || password !== MOCK_PASSWORD) {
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

    if (body?.currentPassword !== MOCK_PASSWORD) {
      return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', {
        currentPassword: 'Mật khẩu hiện tại không đúng',
      });
    }
    if (!body?.newPassword || body.newPassword.length < 6) {
      return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', {
        newPassword: 'Mật khẩu mới tối thiểu 6 ký tự',
      });
    }

    // Mock khong luu mat khau moi: moi tai khoan van dung MOCK_PASSWORD.
    return new HttpResponse(null, { status: 204 });
  }),
];
