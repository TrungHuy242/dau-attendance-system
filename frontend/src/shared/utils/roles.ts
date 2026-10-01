import { HOME_PATH, ROLE, ROLE_PRIORITY, type Role } from '@/shared/constants/roles';

interface CoVaiTro {
  roles: readonly Role[];
}

/** Kiem "co chua", khong kiem "bang" — vai tro cong don (CLAUDE.md muc 6). */
export const hasRole = (user: CoVaiTro | null | undefined, role: Role): boolean =>
  user?.roles.includes(role) ?? false;

export const hasAnyRole = (user: CoVaiTro | null | undefined, allow: readonly Role[]): boolean =>
  allow.some((r) => hasRole(user, r));

/** Vai tro dai dien: trang chu, nhan tren header, vai tro ghi nhat ky. */
export function primaryRole(roles: readonly Role[]): Role {
  return ROLE_PRIORITY.find((r) => roles.includes(r)) ?? ROLE.PARTICIPANT;
}

export const homePathOf = (user: CoVaiTro): string => HOME_PATH[primaryRole(user.roles)];

/**
 * Tap vai tro hop le (docs/04 muc 1): {ADMIN}, {PARTICIPANT}, {PARTICIPANT, ORGANIZER}.
 * ADMIN khong kiem vai tro khac; ORGANIZER khong dung mot minh; khong trung, khong rong.
 */
export function isValidRoleSet(roles: readonly Role[]): boolean {
  const tap = new Set(roles);
  if (tap.size === 0 || tap.size !== roles.length) return false;
  if (tap.has(ROLE.ADMIN)) return tap.size === 1;
  if (tap.has(ROLE.ORGANIZER)) return tap.has(ROLE.PARTICIPANT);
  return tap.has(ROLE.PARTICIPANT);
}
