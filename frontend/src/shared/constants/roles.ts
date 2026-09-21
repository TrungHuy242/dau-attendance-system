export const ROLE = {
  ADMIN: 'ADMIN',
  LECTURER: 'LECTURER',
  STUDENT: 'STUDENT',
} as const;

export type Role = (typeof ROLE)[keyof typeof ROLE];

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: 'Quản trị viên',
  LECTURER: 'Giảng viên',
  STUDENT: 'Sinh viên',
};

export const HOME_PATH: Record<Role, string> = {
  ADMIN: '/admin',
  LECTURER: '/lecturer',
  STUDENT: '/student',
};
