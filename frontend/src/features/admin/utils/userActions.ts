import { ROLE } from '@/shared/constants/roles';
import type { User } from '@/shared/schemas';
import { hasRole } from '@/shared/utils/roles';
import type { UserAction } from '../components/userColumns';
import { USER_ADMIN_LABEL as L } from '../constants/labels';

/**
 * `khoa` gom ca khoa lan mo khoa — cung mot endpoint, khac gia tri `isActive`.
 * `quyen` gom ca cap lan thu quyen Nguoi quan ly — theo vai tro hien tai cua nguoi do.
 */
export type ThaoTac = { kieu: UserAction; nguoi: User };

/** Noi dung hop ly do theo thao tac dang mo. */
export function noiDungHop(t: ThaoTac | null): { title: string; hint?: string; ok: string; danger: boolean } {
  if (!t) return { title: '', ok: '', danger: false };
  if (t.kieu === 'reset') return { title: L.modalResetTitle, hint: L.resetHint, ok: L.reset, danger: false };
  if (t.kieu === 'quyen') {
    const thu = hasRole(t.nguoi, ROLE.ORGANIZER);
    return thu
      ? { title: L.modalRevokeTitle(t.nguoi.fullName), hint: L.revokeHint, ok: L.revokeOrganizer, danger: true }
      : { title: L.modalGrantTitle(t.nguoi.fullName), ok: L.grantOrganizer, danger: false };
  }
  return t.nguoi.isActive
    ? { title: L.modalLockTitle, ok: L.lock, danger: true }
    : { title: L.modalUnlockTitle, ok: L.unlock, danger: false };
}
