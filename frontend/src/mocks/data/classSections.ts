import type { ClassSection } from '@/shared/schemas';
import { students } from './students';
import { LECTURER_MAIN_ID, LECTURER_OTHER_ID, lecturerById } from './users';

export const CLASS_EMPTY_ID = 'cls-01';
export const CLASS_NO_SESSION_ID = 'cls-02';
export const CLASS_40_ID = 'cls-03';
export const CLASS_63_ID = 'cls-04';
/** Lop dong nhat — noi kiem BR-09 nguong vang 20%. */
export const CLASS_88_ID = 'cls-05';

interface ClassSeed {
  id: string;
  code: string;
  name: string;
  credits: number;
  totalPeriods: number;
  lecturerId: string | null;
  /** Chi so sinh vien trong pool: [tu, den) */
  enrollRange: [number, number];
  note: string;
}

/**
 * 5 lop hoc phan (STEP5 Phu luc A.2 muc 2). Si so: 0, 12, 40, 63, 88.
 * Hai lop cua giang vien dang dang nhap la cls-03 (40) va cls-05 (88) —
 * ca 6 buoi hoc deu thuoc hai lop nay de demo duoc tron ven mot vai tro.
 */
const CLASS_SEEDS: ClassSeed[] = [
  {
    id: CLASS_EMPTY_ID,
    code: 'KTPM2026.01',
    name: 'Kiểm thử phần mềm',
    credits: 3,
    totalPeriods: 45,
    lecturerId: null,
    enrollRange: [0, 0],
    note: 'Lớp RỖNG và CHƯA PHÂN CÔNG giảng viên — để thử EmptyState và trạng thái chưa có GV',
  },
  {
    id: CLASS_NO_SESSION_ID,
    code: 'CSDL2026.02',
    name: 'Cơ sở dữ liệu nâng cao',
    credits: 2,
    totalPeriods: 30,
    lecturerId: LECTURER_OTHER_ID,
    enrollRange: [0, 12],
    note: 'Có 12 sinh viên nhưng CHƯA CÓ BUỔI NÀO — để thử màn hình buổi học rỗng',
  },
  {
    id: CLASS_40_ID,
    code: 'TTNT2026.01',
    name: 'Nhập môn Trí tuệ nhân tạo',
    credits: 3,
    totalPeriods: 45,
    lecturerId: LECTURER_MAIN_ID,
    enrollRange: [0, 40],
    note: 'Lớp của GV đang đăng nhập. Chứa buổi OPEN, buổi tỷ lệ thủ công 0%, và buổi bật theo dõi ra/vào',
  },
  {
    id: CLASS_63_ID,
    code: 'MMT2026.03',
    name: 'Mạng máy tính',
    credits: 3,
    totalPeriods: 45,
    lecturerId: LECTURER_OTHER_ID,
    enrollRange: [20, 83],
    note: 'Lớp của giảng viên khác — để thử 403 khi GV đang đăng nhập cố truy cập',
  },
  {
    id: CLASS_88_ID,
    code: 'NLCB2026.01',
    name: 'Nguyên lý cơ bản',
    credits: 2,
    totalPeriods: 30,
    lecturerId: LECTURER_MAIN_ID,
    enrollRange: [0, 88],
    note: 'Lớp đông. totalPeriods 30 nên ngưỡng 20% = 6 tiết, đủ chỗ cho SV vượt ngưỡng',
  },
];

/** classSectionId -> danh sach studentId, theo dung thu tu pool. */
export const enrollments = new Map<string, string[]>(
  CLASS_SEEDS.map((c) => [
    c.id,
    students.slice(c.enrollRange[0], c.enrollRange[1]).map((s) => s.id),
  ]),
);

export const classSections: ClassSection[] = CLASS_SEEDS.map((c) => ({
  id: c.id,
  code: c.code,
  name: c.name,
  credits: c.credits,
  lecturerId: c.lecturerId,
  lecturerName: c.lecturerId ? (lecturerById.get(c.lecturerId)?.fullName ?? null) : null,
  studentCount: enrollments.get(c.id)!.length,
  totalPeriods: c.totalPeriods,
  /** BR-09 [XM] — tham so cau hinh, chi ADMIN sua duoc. Mac dinh 20. */
  absenceThresholdPercent: 20,
}));

export const classSectionById = new Map(classSections.map((c) => [c.id, c]));

export const CLASS_NOTES = new Map(CLASS_SEEDS.map((c) => [c.id, c.note]));

/** Danh sach lop cua mot giang vien. RBAC: GV chi thay lop duoc phan cong. */
export const classSectionsOfLecturer = (lecturerId: string) =>
  classSections.filter((c) => c.lecturerId === lecturerId);
