/**
 * Vai tro — docs/04 muc 1. CONG DON: mot tai khoan mang `roles[]`, khong phai mot vai tro.
 * Tap hop le: {ADMIN}, {PARTICIPANT}, {PARTICIPANT, ORGANIZER} — kiem o `shared/utils/roles.ts`.
 */
export const ROLE = {
  ADMIN: 'ADMIN',
  ORGANIZER: 'ORGANIZER',
  PARTICIPANT: 'PARTICIPANT',
} as const;

export type Role = (typeof ROLE)[keyof typeof ROLE];

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: 'Quản trị viên',
  ORGANIZER: 'Người quản lý sự kiện',
  PARTICIPANT: 'Người tham gia',
};

export const HOME_PATH: Record<Role, string> = {
  ADMIN: '/admin',
  ORGANIZER: '/organizer',
  PARTICIPANT: '/participant',
};

/**
 * Thu tu khi mot tai khoan mang nhieu vai tro: quyet dinh trang chu, nhan tren header
 * va vai tro ghi vao nhat ky. Nguoi quan ly vao thang trang quan ly; nhom "Su kien toi
 * tham gia" van nam trong cung menu.
 */
export const ROLE_PRIORITY: readonly Role[] = [ROLE.ADMIN, ROLE.ORGANIZER, ROLE.PARTICIPANT];

/**
 * Tap vai tro tuong ung voi vai tro "cao nhat" ma Admin chon khi tao/sua tai khoan.
 * Cap ORGANIZER la CAP THEM tren PARTICIPANT (BR-01); ADMIN khong kiem vai tro khac (BR-02).
 */
export const ROLE_SET: Record<Role, Role[]> = {
  ADMIN: [ROLE.ADMIN],
  ORGANIZER: [ROLE.PARTICIPANT, ROLE.ORGANIZER],
  PARTICIPANT: [ROLE.PARTICIPANT],
};
