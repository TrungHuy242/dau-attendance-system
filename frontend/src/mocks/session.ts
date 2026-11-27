import { API_ERROR_CODE } from '@/shared/constants/errors';
import type { EventTeam } from '@/shared/constants/events';
import { ROLE, type Role } from '@/shared/constants/roles';
import type { User } from '@/shared/schemas';
import { db, findEvent, findUser } from './db';
import { errorResponse, forbidden, notFound } from './utils';
import { hasAnyRole, hasRole } from '@/shared/utils/roles';

/**
 * Phien gia lap cua tang mock.
 *
 * KHAC BIET CO CHU DICH SO VOI BACKEND THAT: refresh token o day nam trong mot
 * cookie THUONG (khong HttpOnly) cong them ban sao o localStorage, vi Service Worker
 * cua MSW khong doc duoc cookie HttpOnly. Backend that BAT BUOC dung HttpOnly
 * (CLAUDE.md muc 6). Doi lai, mo phong duoc dung luong: F5 -> goi /auth/refresh.
 */
const REFRESH_COOKIE = 'dau_refresh';
const REFRESH_BACKUP_KEY = 'dau.mock.refresh';

export const ACCESS_TOKEN_PREFIX = 'mock-access.';

/**
 * PHIEN BAN TOKEN cua tung tai khoan — mo phong `token_version` (docs/04 muc 6 — an toan phien).
 *
 * Tang so nay la moi token DA phat cho tai khoan do mat hieu luc ngay lap tuc,
 * ke ca refresh token. Dung khi doi mat khau va khi Admin cap lai mat khau:
 * nguoi quan ly dang dang nhap o may van phong khoa phai bi day ra, khong the
 * tiep tuc lam viec bang mot phien ma chu tai khoan khong con kiem soat.
 *
 * Trang thai nam trong `db` de `resetDb()` don sach giua cac ca test.
 */
export const tokenVersionOf = (userId: string) => db.tokenVersions.get(userId) ?? 1;

export function bumpTokenVersion(userId: string): void {
  db.tokenVersions.set(userId, tokenVersionOf(userId) + 1);
}

export const issueAccessToken = (userId: string) =>
  `${ACCESS_TOKEN_PREFIX}${userId}.${tokenVersionOf(userId)}.${Date.now().toString(36)}`;

export function refreshCookieHeader(userId: string): string {
  // Phien ban nam trong chinh cookie: tang phien ban la refresh token cu hong theo.
  return `${REFRESH_COOKIE}=${userId}~${tokenVersionOf(userId)}; Path=/; SameSite=Lax; Max-Age=604800`;
}

export const clearRefreshCookieHeader = () =>
  `${REFRESH_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0`;

/** Ban sao trong bo nho, de handler chay duoc ca o moi truong khong co localStorage. */
let refreshInMemory: string | null = null;

export function rememberRefresh(userId: string): void {
  refreshInMemory = `${userId}~${tokenVersionOf(userId)}`;
  try {
    localStorage.setItem(REFRESH_BACKUP_KEY, refreshInMemory);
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

function docRefreshTho(cookies: Record<string, string>): string | null {
  const fromCookie = cookies[REFRESH_COOKIE];
  if (fromCookie) return fromCookie;
  if (refreshInMemory) return refreshInMemory;
  try {
    return localStorage.getItem(REFRESH_BACKUP_KEY);
  } catch {
    return null;
  }
}

/**
 * Tra userId neu refresh token con hieu luc.
 *
 * Phien ban trong token phai KHOP phien ban hien tai. Lech nghia la tai khoan
 * da doi mat khau hoac bi Admin cap lai mat khau ke tu luc phat token — phien
 * cu phai chet, khong duoc tu cuu bang refresh.
 */
export function readRefreshUserId(cookies: Record<string, string>): string | null {
  const tho = docRefreshTho(cookies);
  if (!tho) return null;

  const [userId, phienBan] = tho.split('~');
  if (!userId) return null;
  // Token cu (khong co phien ban) coi nhu phien ban 1.
  if (Number(phienBan ?? 1) !== tokenVersionOf(userId)) return null;
  return userId;
}

/** Giai ma access token gia -> user. Khong co token hop le thi tra null. */
export function userFromRequest(request: Request): User | null {
  const header = request.headers.get('Authorization') ?? '';
  if (!header.startsWith(`Bearer ${ACCESS_TOKEN_PREFIX}`)) return null;

  const [userId, phienBan] = header.slice(`Bearer ${ACCESS_TOKEN_PREFIX}`.length).split('.');
  if (!userId) return null;

  // Phien ban lech -> token da bi vo hieu (doi mat khau, hoac Admin reset).
  if (Number(phienBan ?? 1) !== tokenVersionOf(userId)) return null;

  const user = findUser(userId);
  return user && user.isActive ? user : null;
}

/**
 * Nhung duong DUY NHAT mot tai khoan dang dung mat khau tam con di duoc.
 * Vua du de doi mat khau roi lam tiep, khong hon.
 */
const DUONG_CHO_MAT_KHAU_TAM = [
  '/auth/me',
  '/auth/change-password',
  '/auth/logout',
  '/auth/refresh',
];

const laDuongDuocPhep = (request: Request) => {
  const duong = new URL(request.url).pathname;
  return DUONG_CHO_MAT_KHAU_TAM.some((d) => duong.endsWith(d));
};

export type Guard =
  | { ok: true; user: User }
  | { ok: false; response: Response };

/** Thanh vien ban to chuc cua it nhat mot su kien (docs/09 muc 6 — sinh vien lam thanh vien). */
export const laThanhVienBanToChuc = (userId: string) => db.eventMembers.some((m) => m.userId === userId);

/**
 * Bat buoc dang nhap, va tuy chon gioi han theo vai tro.
 *
 * Khop `require_ban_to_chuc` cua backend: `allow` co ORGANIZER thi THANH VIEN ban to chuc (sinh vien, chi co
 * PARTICIPANT) cung qua lop ngoai; pham vi tung su kien van do `guardEventScope` kiem. `chiQuanLy` = dung nghia
 * vai tro (vd tao su kien: sinh vien trong ban khong tao duoc).
 */
export function guard(request: Request, allow?: Role[], opts: { chiQuanLy?: boolean } = {}): Guard {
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
  /**
   * CHAN O SERVER, khong chi o router.
   *
   * Guard cua React chi la giao dien: nguoi co mat khau tam van co the mo
   * DevTools va goi thang API. CLAUDE.md muc 6 — "an nut tren UI khong phai la
   * phan quyen". Cho chan that nam o day.
   */
  if (user.mustChangePassword && !laDuongDuocPhep(request)) {
    return {
      ok: false,
      response: errorResponse(
        API_ERROR_CODE.PASSWORD_CHANGE_REQUIRED,
        'Bạn đang dùng mật khẩu tạm. Hãy đổi mật khẩu trước khi tiếp tục.',
      ),
    };
  }

  // Vai tro cong don: du MOT vai tro trong `allow` la qua.
  if (allow && !hasAnyRole(user, allow)) {
    const thanhVien = !opts.chiQuanLy && allow.includes(ROLE.ORGANIZER) && laThanhVienBanToChuc(user.id);
    if (!thanhVien) return { ok: false, response: forbidden() };
  }
  return { ok: true, user };
}

/**
 * Pham vi theo SU KIEN — "kiem vai tro chua du, moi quyen pham vi phai kiem o may chu"
 * (docs/04 muc 4). ADMIN xem duoc moi su kien; nguoi quan ly chi su kien CUA MINH;
 * nguoi tham gia khong co quyen o nhom endpoint quan ly.
 *
 * Su kien khong ton tai -> 404. Ban nhap cua nguoi khac cung 404 (khong lo ban nhap ton tai).
 */
export function guardEventScope(
  user: User,
  eventId: string,
  nhomDuocPhep: EventTeam[] = [],
): Response | null {
  const e = findEvent(eventId);
  if (!e) return notFound('Không tìm thấy sự kiện.');
  if (hasRole(user, ROLE.ADMIN)) return null;
  if (e.organizerId === user.id) return null;
  // Thanh vien xet TRUOC vai tro (khop backend): sinh vien trong ban chi co PARTICIPANT.
  const member = db.eventMembers.find((m) => m.eventId === e.id && m.userId === user.id);
  if (member) {
    if (nhomDuocPhep.includes(member.team)) return null;
    return forbidden('Bạn không có quyền thực hiện thao tác này.');
  }
  if (!e.publishedAt) return notFound('Không tìm thấy sự kiện.');
  return hasRole(user, ROLE.ORGANIZER) ? forbidden('Bạn không quản lý sự kiện này.') : forbidden();
}

/** Pham vi theo phien check-in: lay su kien cua phien roi kiem tiep. */
export function guardSessionScope(
  user: User,
  sessionId: string,
  nhomDuocPhep: EventTeam[] = [],
): Response | null {
  const session = db.sessions.find((s) => s.id === sessionId);
  if (!session) return notFound('Không tìm thấy phiên check-in.');
  return guardEventScope(user, session.eventId, nhomDuocPhep);
}
