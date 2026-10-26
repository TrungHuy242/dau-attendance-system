import { HttpResponse, http } from 'msw';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import { ROLE } from '@/shared/constants/roles';
import { MIN_PASSWORD_LENGTH, VERIFY_CODE_LENGTH, type AuthResponse, type User } from '@/shared/schemas';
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

const bayGio = () => new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');

/** MH-03 — phat ma xac nhan moi. Mock: ma gia; cong cu dev doc `db.lastVerifyCode` de hien ra. */
function phatMa(user: User): void {
  const code = String(Math.floor(Math.random() * 10 ** VERIFY_CODE_LENGTH)).padStart(VERIFY_CODE_LENGTH, '0');
  db.verifyCodes.set(user.id, code);
  db.lastVerifyCode = { email: user.email, code };
}

/** MSSV suy tu email sinh vien DAU (sv.<10 so>@dau.edu.vn); khach ngoai truong -> null. */
const mssvTuEmail = (email: string) => /^sv\.(\d{10})@dau\.edu\.vn$/i.exec(email)?.[1] ?? null;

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
    // thi mat khau cu phai that bai .
    // Tai khoan tao qua link / QR chua dat mat khau (BR-39): bao y het sai mat khau.
    if (!user || !user.hasPassword || password !== passwordOf(user.id)) {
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

  /**
   * POST /auth/register — MH-02. Tai khoan tu tao LUON la PARTICIPANT (BR-01), email CHUA xac
   * nhan. Tao xong dang nhap luon va phat ma xac nhan (MH-03).
   */
  http.post('*/api/auth/register', async ({ request }) => {
    await mockDelay();
    const body = await readJson<{ fullName?: string; email?: string; password?: string; organization?: string; phone?: string }>(request);
    const email = body?.email?.trim().toLowerCase() ?? '';
    const details: Record<string, string> = {};
    if (!body?.fullName?.trim()) details.fullName = 'Nhập họ tên';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) details.email = 'Email không hợp lệ';
    if ((body?.password ?? '').length < MIN_PASSWORD_LENGTH) details.password = `Mật khẩu tối thiểu ${MIN_PASSWORD_LENGTH} ký tự`;
    if (!body?.organization?.trim()) details.organization = 'Nhập đơn vị (khoa, trường hoặc cơ quan)';
    if (Object.keys(details).length) return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', details);
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Email này đã có tài khoản.', { email: 'Email đã có tài khoản — đăng nhập thay vì tạo mới' });
    }

    const user: User = {
      id: `u-dk-${String(db.users.length + 1).padStart(3, '0')}`,
      fullName: body!.fullName!.trim(),
      email,
      roles: [ROLE.PARTICIPANT],
      organization: body!.organization!.trim(),
      studentCode: mssvTuEmail(email),
      phone: body?.phone?.trim() || null,
      emailVerified: false,
      isActive: true,
      mustChangePassword: false,
      hasPassword: true,
      isGuest: false,
      createdAt: bayGio(),
    };
    db.users.push(user);
    setPassword(user.id, body!.password!);
    db.faceProfiles.push({
      userId: user.id,
      fullName: user.fullName,
      email: user.email,
      organization: user.organization,
      status: FACE_PROFILE_STATUS.NOT_ENROLLED,
      version: 0,
      updatedAt: null,
      hasConsent: false,
    });
    phatMa(user);
    rememberRefresh(user.id);
    return HttpResponse.json(authBody(user.id), { status: 201, headers: { 'Set-Cookie': refreshCookieHeader(user.id) } });
  }),

  /** POST /auth/verify-email/send — gui lai ma. Da xac nhan roi thi 409. */
  http.post('*/api/auth/verify-email/send', async ({ request }) => {
    await mockDelay();
    const g = guard(request);
    if (!g.ok) return g.response;
    if (g.user.emailVerified) return errorResponse(API_ERROR_CODE.CONFLICT, 'Email đã được xác nhận.');
    phatMa(g.user);
    return new HttpResponse(null, { status: 204 });
  }),

  /** POST /auth/verify-email — MH-03, UC-03. Sai ma -> 422 kem details.code. */
  http.post('*/api/auth/verify-email', async ({ request }) => {
    await mockDelay();
    const g = guard(request);
    if (!g.ok) return g.response;
    if (g.user.emailVerified) return HttpResponse.json(g.user);
    const body = await readJson<{ code?: string }>(request);
    const dung = db.verifyCodes.get(g.user.id);
    if (!dung || body?.code?.trim() !== dung) {
      return errorResponse(API_ERROR_CODE.BUSINESS_RULE_VIOLATION, 'Mã xác nhận không đúng hoặc đã hết hạn.', {
        code: 'Mã không đúng — kiểm tra lại hoặc gửi lại mã',
      });
    }
    g.user.emailVerified = true;
    db.verifyCodes.delete(g.user.id);
    return HttpResponse.json(g.user);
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
