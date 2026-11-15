import { ROLE } from '@/shared/constants/roles';
import type { User } from '@/shared/schemas';
import { participantSeeds } from './participants';

/** Mat khau chung cho moi tai khoan mock. Chi dung khi phat trien. */
export const MOCK_PASSWORD = '123456';

export const ADMIN_ID = 'u-admin-01';
/** Nguoi quan ly su kien "dang dang nhap" trong kich ban demo. */
export const ORGANIZER_MAIN_ID = 'u-gv-01';
export const ORGANIZER_OTHER_ID = 'u-gv-02';
/**
 * Nguoi quan ly MOI, CHUA co su kien nao — de xem MH-20 o trang thai rong.
 * Khong gan su kien nao cho tai khoan nay.
 */
export const ORGANIZER_EMPTY_ID = 'u-gv-03';
export const ORGANIZER_OPS_ID = 'u-gv-04';
export const ORGANIZER_GUESTS_ID = 'u-gv-05';

export const admin: User = {
  id: ADMIN_ID,
  fullName: 'Nguyễn Thị Quản Trị',
  email: 'admin@dau.edu.vn',
  roles: [ROLE.ADMIN],
  organization: 'Phòng Quản trị hệ thống, ĐH Kiến trúc Đà Nẵng',
  studentCode: null,
  emailVerified: true,
  isActive: true,
  mustChangePassword: false,
  hasPassword: true,
  isGuest: false,
  createdAt: '2026-08-01T08:00:00+07:00',
};

/** Vai tro cong don: nguoi quan ly su kien CUNG la nguoi tham gia (docs/04 muc 1). */
export const organizerUsers: User[] = [
  {
    id: ORGANIZER_MAIN_ID,
    fullName: 'Nguyễn Hữu Giảng',
    email: 'quanly.nguyen@dau.edu.vn',
    organization: 'Khoa Công nghệ thông tin, ĐH Kiến trúc Đà Nẵng',
    createdAt: '2026-08-01T08:05:00+07:00',
  },
  {
    id: ORGANIZER_OTHER_ID,
    fullName: 'Đặng Thị Kiều Trinh',
    email: 'quanly.dang@dau.edu.vn',
    organization: 'Khoa Xây dựng, ĐH Kiến trúc Đà Nẵng',
    createdAt: '2026-08-01T08:06:00+07:00',
  },
  {
    id: ORGANIZER_EMPTY_ID,
    fullName: 'Võ Thị Mỹ Duyên',
    email: 'quanly.moi@dau.edu.vn',
    organization: 'Khoa Kiến trúc, ĐH Kiến trúc Đà Nẵng',
    createdAt: '2026-09-15T08:00:00+07:00',
  },
  {
    id: ORGANIZER_OPS_ID,
    fullName: 'Trần Văn Vận Hành',
    email: 'quanly.vanhanh@dau.edu.vn',
    organization: 'Khoa Công nghệ thông tin, ĐH Kiến trúc Đà Nẵng',
    createdAt: '2026-09-20T08:00:00+07:00',
  },
  {
    id: ORGANIZER_GUESTS_ID,
    fullName: 'Lê Thị Mời Khách',
    email: 'quanly.moikhach@dau.edu.vn',
    organization: 'Phòng Công tác sinh viên, ĐH Kiến trúc Đà Nẵng',
    createdAt: '2026-09-20T08:05:00+07:00',
  },
].map((u) => ({
  ...u,
  roles: [ROLE.PARTICIPANT, ROLE.ORGANIZER],
  studentCode: null,
  emailVerified: true,
  isActive: true,
  mustChangePassword: false,
  hasPassword: true,
  isGuest: false,
}));

/** Khoa vai tai khoan de man hinh Admin co du lieu that. */
const LOCKED_INDEXES = new Set([13, 47, 72]);
/** Chua xac nhan email (BR-03, BR-06): mot sinh vien va hai khach. */
export const UNVERIFIED_INDEXES = new Set([79, 93, 94]);

export const participantUsers: User[] = participantSeeds.map((p) => ({
  id: p.id,
  fullName: p.fullName,
  email: p.email,
  roles: [ROLE.PARTICIPANT],
  organization: p.organization,
  studentCode: p.studentCode,
  emailVerified: !UNVERIFIED_INDEXES.has(p.index),
  isActive: !LOCKED_INDEXES.has(p.index),
  mustChangePassword: false,
  hasPassword: true,
  isGuest: p.studentCode === null,
  createdAt: '2026-08-15T09:00:00+07:00',
}));

export const users: User[] = [admin, ...organizerUsers, ...participantUsers];

export const userById = new Map(users.map((u) => [u.id, u]));

/**
 * Tai khoan in san duoi form dang nhap o moi truong dev. Mat khau chung: MOCK_PASSWORD.
 */
export const DEMO_ACCOUNTS = [
  { email: admin.email, label: 'Quản trị viên', chiCoTrongMock: false },
  { email: organizerUsers[0]!.email, label: 'Người quản lý sự kiện', chiCoTrongMock: false },
  // Seed cua backend (python -m app.commands.seed) KHONG co tai khoan nay: tat mock thi phai an di,
  // khong thi bam vao la dang nhap loi.
  { email: organizerUsers[2]!.email, label: 'Người quản lý chưa có sự kiện', chiCoTrongMock: true },
  // Seed backend co tu T7 (quanly.vanhanh / quanly.moikhach la thanh vien SK-<nam>-001) nen hien ca khi tat mock.
  { email: organizerUsers[3]!.email, label: 'Ban tổ chức — Vận hành', chiCoTrongMock: false },
  { email: organizerUsers[4]!.email, label: 'Ban tổ chức — Mời khách', chiCoTrongMock: false },
  // Sinh vien CHI dang nhap bang MSSV (BR-47): o nay dien MSSV, khong dien email.
  { email: participantUsers[0]!.studentCode!, label: 'Người tham gia (sinh viên)', chiCoTrongMock: false },
  { email: participantUsers[80]!.email, label: 'Khách ngoài trường', chiCoTrongMock: false },
] as const;
