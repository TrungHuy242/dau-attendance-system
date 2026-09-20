import { API_ERROR_CODE } from '@/shared/constants/errors';
import { ROLE, type Role } from '@/shared/constants/roles';
import type { User } from '@/shared/schemas';
import { studentIdOfUser } from './data';
import { db, findClassSection, findUser } from './db';
import { errorResponse, forbidden, notFound } from './utils';

/**
 * Phien gia lap cua lop mock.
 *
 * KHAC BIET CO CHU DICH SO VOI BACKEND THAT: refresh token o day nam trong mot
 * cookie THUONG (khong HttpOnly) cong them ban sao o localStorage, vi Service Worker
 * cua MSW khong doc duoc cookie HttpOnly. Backend that BAT BUOC dung HttpOnly
 * (CLAUDE.md muc 6). Doi lai, mo phong duoc dung luong: F5 -> goi /auth/refresh.
 */
const REFRESH_COOKIE = 'dau_refresh';
const REFRESH_BACKUP_KEY = 'dau.mock.refresh';

export const ACCESS_TOKEN_PREFIX = 'mock-access.';

export const issueAccessToken = (userId: string) =>
  `${ACCESS_TOKEN_PREFIX}${userId}.${Date.now().toString(36)}`;

export function refreshCookieHeader(userId: string): string {
  return `${REFRESH_COOKIE}=${userId}; Path=/; SameSite=Lax; Max-Age=604800`;
}

export const clearRefreshCookieHeader = () =>
  `${REFRESH_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0`;

/** Ban sao trong bo nho, de handler chay duoc ca o moi truong khong co localStorage. */
let refreshInMemory: string | null = null;

export function rememberRefresh(userId: string): void {
  refreshInMemory = userId;
  try {
    localStorage.setItem(REFRESH_BACKUP_KEY, userId);
  } catch {
    /* che do rieng tu cua trinh duyet — van giu trong bo nho */
  }
}

export function forgetRefresh(): void {
  refreshInMemory = null;
  try {
    localStorage.removeItem(REFRESH_BACKUP_KEY);
  } catch {
    /* bo qua */
  }
}

export function readRefreshUserId(cookies: Record<string, string>): string | null {
  const fromCookie = cookies[REFRESH_COOKIE];
  if (fromCookie) return fromCookie;
  if (refreshInMemory) return refreshInMemory;
  try {
    return localStorage.getItem(REFRESH_BACKUP_KEY);
  } catch {
    return null;
  }
}

/** Giai ma access token gia -> user. Khong co token hop le thi tra null. */
export function userFromRequest(request: Request): User | null {
  const header = request.headers.get('Authorization') ?? '';
  if (!header.startsWith(`Bearer ${ACCESS_TOKEN_PREFIX}`)) return null;
  const userId = header.slice(`Bearer ${ACCESS_TOKEN_PREFIX}`.length).split('.')[0];
  if (!userId) return null;
  const user = findUser(userId);
  return user && user.isActive ? user : null;
}

export type Guard =
  | { ok: true; user: User }
  | { ok: false; response: Response };

/** Bat buoc dang nhap, va tuy chon gioi han theo vai tro. */
export function guard(request: Request, allow?: Role[]): Guard {
  const user = userFromRequest(request);
  if (!user) {
    return {
      ok: false,
      response: errorResponse(
        API_ERROR_CODE.UNAUTHORIZED,
        'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.',
      ),
    };
  }
  if (allow && !allow.includes(user.role)) {
    return { ok: false, response: forbidden() };
  }
  return { ok: true, user };
}

/**
 * RBAC pham vi — file 01 muc 4: "role check chua du, moi quyen 🔸 phai kiem tra
 * pham vi o backend". GV goi API voi lop khong phu trach -> 403.
 *
 * ADMIN di qua duoc moi lop. SINH VIEN khong co quyen o nhom endpoint nay.
 */
export function guardClassScope(user: User, classSectionId: string): Response | null {
  const cls = findClassSection(classSectionId);
  if (!cls) return notFound('Không tìm thấy lớp học phần.');

  if (user.role === ROLE.ADMIN) return null;

  if (user.role === ROLE.LECTURER) {
    if (cls.lecturerId !== user.id) {
      return forbidden('Bạn không phụ trách lớp học phần này.');
    }
    return null;
  }

  return forbidden();
}

/** Kiem pham vi theo buoi hoc: lay lop cua buoi roi kiem tiep. */
export function guardSessionScope(user: User, sessionId: string): Response | null {
  const session = db.sessions.find((s) => s.id === sessionId);
  if (!session) return notFound('Không tìm thấy buổi điểm danh.');
  return guardClassScope(user, session.classSectionId);
}

/**
 * studentId cua tai khoan sinh vien dang dang nhap.
 *
 * Tra bang `studentIdOfUser` — anh xa TUONG MINH userId -> studentId khai trong
 * `data/users.ts`. TUYET DOI khong tra bang vi tri trong mang: truoc day ham nay
 * lam the, va no chi dung nho `studentUsers` tinh co duoc sinh 1:1 theo index tu
 * `students`. Mot thao tac them hay xoa tai khoan lam lech index la sinh vien A
 * nhin thay ket qua diem danh cua sinh vien B — hong am, khong bao loi.
 * Xem test "RBAC 4.3" trong `__tests__/handlers.test.ts`.
 */
export function studentIdOf(user: User): string | null {
  if (user.role !== ROLE.STUDENT) return null;
  return studentIdOfUser.get(user.id) ?? null;
}
