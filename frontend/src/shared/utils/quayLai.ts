import { ROLE, type Role } from '@/shared/constants/roles';
import { hasRole, homePathOf } from '@/shared/utils/roles';

/**
 * Doc dich quay lai tu `location.state.from` (do `RequireAuth` hoac nut "Dang ky" o trang su
 * kien dat). Chi nhan duong NOI BO bat dau bang "/" — khong bao gio chuyen ra ngoai ung dung.
 */
export function duongQuayLai(state: unknown): string | null {
  if (typeof state !== 'object' || state === null || !('from' in state)) return null;
  const from = (state as { from: unknown }).from;
  if (typeof from === 'string') return from.startsWith('/') && !from.startsWith('//') ? from : null;
  if (typeof from === 'object' && from !== null && 'pathname' in from) {
    const { pathname, search } = from as { pathname: unknown; search?: unknown };
    if (typeof pathname !== 'string' || !pathname.startsWith('/') || pathname.startsWith('//')) return null;
    return pathname + (typeof search === 'string' ? search : '');
  }
  return null;
}

/**
 * Dang nhap xong di dau. Chi quay lai trang truoc khi trang do con viec de lam:
 * - Danh sach cong khai: chi la noi bam nut Dang nhap, ve trang chu cua vai tro.
 * - Trang cong khai voi ADMIN: admin khong dang ky su kien (BR-02), ve khu quan tri.
 * - Con lai giu nguyen: sinh vien dang o chi tiet su kien hay link dang ky quay lai de dang ky, va go nham khu cua vai
 *   tro khac van ra trang 403 (CLAUDE.md muc 6).
 */
export function dichSauDangNhap(user: { roles: readonly Role[] }, quayLai: string | null): string {
  const nha = homePathOf(user);
  if (!quayLai) return nha;
  const duong = quayLai.split('?')[0];
  if (duong === '/' || duong === '/events') return nha;
  const congKhai = duong.startsWith('/events/') || duong.startsWith('/dk/');
  if (congKhai && hasRole(user, ROLE.ADMIN)) return nha;
  return quayLai;
}
