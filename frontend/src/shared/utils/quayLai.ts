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
