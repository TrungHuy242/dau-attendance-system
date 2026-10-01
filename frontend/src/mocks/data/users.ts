import { ROLE } from '@/shared/constants/roles';
import type { Lecturer, User } from '@/shared/schemas';
import { students } from './students';

/** Mat khau chung cho moi tai khoan mock. Chi dung khi phat trien. */
export const MOCK_PASSWORD = '123456';

export const ADMIN_ID = 'u-admin-01';
/** Giang vien "dang dang nhap" trong kich ban demo. */
export const LECTURER_MAIN_ID = 'u-gv-01';
export const LECTURER_OTHER_ID = 'u-gv-02';
/**
 * Giang vien MOI, CHUA DUOC PHAN CONG lop nao.
 *
 * Khong phai du lieu ke them cho du: dau hoc ky giang vien nhan tai khoan
 * truoc, phong dao tao phan cong lop sau — khoang giua do la mot trang thai
 * co that cua he thong. Dung de xem man hinh S-20 o trang thai RONG.
 *
 * KHONG gan lop nao cho tai khoan nay. Can them lop de thu thi tao giang vien
 * thu tu, dung dong vao cai nay.
 */
export const LECTURER_UNASSIGNED_ID = 'u-gv-03';

export const admin: User = {
  id: ADMIN_ID,
  fullName: 'Nguyễn Thị Quản Trị',
  email: 'admin@dau.edu.vn',
  roles: [ROLE.ADMIN],
  isActive: true,
  mustChangePassword: false,
  createdAt: '2026-08-01T08:00:00+07:00',
};

export const lecturerUsers: User[] = [
  {
    id: LECTURER_MAIN_ID,
    fullName: 'Nguyễn Hữu Giảng',
    email: 'gv.nguyen@dau.edu.vn',
    roles: [ROLE.PARTICIPANT, ROLE.ORGANIZER],
    isActive: true,
    mustChangePassword: false,
    createdAt: '2026-08-01T08:05:00+07:00',
  },
  {
    id: LECTURER_OTHER_ID,
    fullName: 'Đặng Thị Kiều Trinh',
    email: 'gv.dang@dau.edu.vn',
    roles: [ROLE.PARTICIPANT, ROLE.ORGANIZER],
    isActive: true,
    mustChangePassword: false,
    createdAt: '2026-08-01T08:06:00+07:00',
  },
  {
    id: LECTURER_UNASSIGNED_ID,
    fullName: 'Võ Thị Mỹ Duyên',
    email: 'gv.moi@dau.edu.vn',
    roles: [ROLE.PARTICIPANT, ROLE.ORGANIZER],
    isActive: true,
    mustChangePassword: false,
    createdAt: '2026-09-15T08:00:00+07:00',
  },
];

export const lecturers: Lecturer[] = lecturerUsers.map((u) => ({
  id: u.id,
  fullName: u.fullName,
  email: u.email,
}));

export const lecturerById = new Map(lecturers.map((l) => [l.id, l]));

/** Tai khoan dang nhap cua tung sinh vien. Khoa vai tai khoan de man hinh Admin co du lieu that. */
const LOCKED_STUDENT_INDEXES = new Set([13, 47, 72]);

export const studentUsers: User[] = students.map((s, i) => ({
  id: `u-sv-${String(i + 1).padStart(3, '0')}`,
  fullName: s.fullName,
  email: s.email,
  roles: [ROLE.PARTICIPANT],
  isActive: !LOCKED_STUDENT_INDEXES.has(i),
  mustChangePassword: false,
  createdAt: '2026-08-15T09:00:00+07:00',
}));

export const users: User[] = [admin, ...lecturerUsers, ...studentUsers];

/** studentId cua tai khoan sinh vien (nguoi tham gia co MSSV). */
export const studentIdOfUser = new Map(
  studentUsers.map((u, i) => [u.id, students[i]!.id]),
);

/**
 * Ba tai khoan in san duoi form dang nhap o moi truong dev (STEP5 muc 6).
 * Mat khau chung: MOCK_PASSWORD.
 */
export const DEMO_ACCOUNTS = [
  { email: admin.email, label: 'Quản trị viên' },
  { email: lecturerUsers[0]!.email, label: 'Người quản lý sự kiện' },
  { email: lecturerUsers[2]!.email, label: 'Người quản lý chưa có lớp' },
  { email: studentUsers[0]!.email, label: 'Người tham gia' },
] as const;
