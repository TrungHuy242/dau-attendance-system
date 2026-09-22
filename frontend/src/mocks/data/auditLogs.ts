import { ROLE, type Role } from '@/shared/constants/roles';
import type { AuditLog } from '@/shared/schemas';
import { attendanceChanges, attendanceRecords } from './attendance';
import { students } from './students';
import { addMinutes } from './time';
import { admin, lecturerUsers } from './users';

/**
 * Nhat ky thao tac — BR-15. Ghi nguoi, doi tuong, hanh dong, thoi gian, ly do.
 * KHONG chua anh hay embedding. Chi ADMIN xem, va chi doc (file 01 muc 4.4).
 *
 * `targetLabel` la snapshot toi thieu (vi du MSSV) theo file 01 muc 5.3: audit_logs
 * khong co khoa ngoai cascade, nen phai tu luu nhan de doc.
 */
interface LogSeed {
  action: string;
  targetType: string;
  targetIndex: number | null;
  targetLabel: string;
  reason: string | null;
  actor: 'ADMIN' | 'LECTURER_MAIN' | 'LECTURER_OTHER';
  minuteOffset: number;
}

const ACTOR = {
  ADMIN: { name: admin.fullName, role: ROLE.ADMIN as Role },
  LECTURER_MAIN: { name: lecturerUsers[0]!.fullName, role: ROLE.LECTURER as Role },
  LECTURER_OTHER: { name: lecturerUsers[1]!.fullName, role: ROLE.LECTURER as Role },
};

const SEEDS: LogSeed[] = [
  { action: 'FACE_PROFILE_CONFIRM', targetType: 'FaceProfile', targetIndex: 0, targetLabel: '', reason: null, actor: 'LECTURER_MAIN', minuteOffset: 0 },
  { action: 'FACE_PROFILE_CONFIRM', targetType: 'FaceProfile', targetIndex: 1, targetLabel: '', reason: null, actor: 'LECTURER_MAIN', minuteOffset: 12 },
  { action: 'FACE_PROFILE_CONFIRM', targetType: 'FaceProfile', targetIndex: 2, targetLabel: '', reason: null, actor: 'LECTURER_MAIN', minuteOffset: 25 },
  { action: 'FACE_PROFILE_DISABLE', targetType: 'FaceProfile', targetIndex: 68, targetLabel: '', reason: 'Sinh viên báo hồ sơ nhận diện sai người, tạm vô hiệu hóa chờ đăng ký lại', actor: 'ADMIN', minuteOffset: 90 },
  { action: 'FACE_PROFILE_DISABLE', targetType: 'FaceProfile', targetIndex: 69, targetLabel: '', reason: 'Ảnh đăng ký chất lượng kém, tỷ lệ nhận diện thất bại cao', actor: 'ADMIN', minuteOffset: 105 },
  { action: 'FACE_PROFILE_DELETE', targetType: 'FaceProfile', targetIndex: 92, targetLabel: '', reason: 'Sinh viên rút lại đồng ý tham gia, xóa embedding theo BR-11', actor: 'ADMIN', minuteOffset: 140 },
  { action: 'FACE_PROFILE_DELETE', targetType: 'FaceProfile', targetIndex: 94, targetLabel: '', reason: 'Sinh viên rút lại đồng ý tham gia, xóa embedding theo BR-11', actor: 'ADMIN', minuteOffset: 152 },
  { action: 'FACE_PROFILE_REPLACE', targetType: 'FaceProfile', targetIndex: 75, targetLabel: '', reason: null, actor: 'LECTURER_MAIN', minuteOffset: 200 },
  { action: 'FACE_PROFILE_REPLACE', targetType: 'FaceProfile', targetIndex: 76, targetLabel: '', reason: null, actor: 'LECTURER_OTHER', minuteOffset: 214 },
  { action: 'ATTENDANCE_MANUAL', targetType: 'AttendanceRecord', targetIndex: 0, targetLabel: '', reason: 'Thử nhận diện 3 lượt không khớp, đã đối chiếu thẻ sinh viên', actor: 'LECTURER_MAIN', minuteOffset: 300 },
  { action: 'ATTENDANCE_MANUAL', targetType: 'AttendanceRecord', targetIndex: 4, targetLabel: '', reason: 'Không qua kiểm tra người thật do ngược sáng, đã xác minh trực tiếp', actor: 'LECTURER_MAIN', minuteOffset: 312 },
  { action: 'ATTENDANCE_MANUAL', targetType: 'AttendanceRecord', targetIndex: 8, targetLabel: '', reason: 'Camera mất kết nối giữa buổi, điểm danh bù bằng tay', actor: 'LECTURER_MAIN', minuteOffset: 325 },
  { action: 'ATTENDANCE_MANUAL', targetType: 'AttendanceRecord', targetIndex: 12, targetLabel: '', reason: 'Giảng viên chủ động ghi nhận do lớp đông', actor: 'LECTURER_MAIN', minuteOffset: 338 },
  { action: 'ATTENDANCE_MANUAL', targetType: 'AttendanceRecord', targetIndex: 68, targetLabel: '', reason: 'Hồ sơ khuôn mặt đang bị vô hiệu hóa, chờ đăng ký lại', actor: 'LECTURER_MAIN', minuteOffset: 350 },
  { action: 'ATTENDANCE_MANUAL', targetType: 'AttendanceRecord', targetIndex: 82, targetLabel: '', reason: 'Sinh viên chưa đăng ký khuôn mặt, đã đối chiếu thẻ sinh viên', actor: 'LECTURER_MAIN', minuteOffset: 362 },
  { action: 'ATTENDANCE_UPDATE', targetType: 'AttendanceRecord', targetIndex: 5, targetLabel: '', reason: 'Sinh viên có mặt nhưng camera không nhận diện được, đã đối chiếu thẻ sinh viên', actor: 'LECTURER_MAIN', minuteOffset: 400 },
  { action: 'ATTENDANCE_UPDATE', targetType: 'AttendanceRecord', targetIndex: 82, targetLabel: '', reason: 'Sinh viên vào lớp từ tiết 2, ghi nhận lại số tiết vắng thực tế', actor: 'LECTURER_MAIN', minuteOffset: 412 },
  { action: 'ATTENDANCE_UPDATE', targetType: 'AttendanceRecord', targetIndex: 20, targetLabel: '', reason: 'Sinh viên nộp đơn xin phép nghỉ có xác nhận của khoa', actor: 'LECTURER_MAIN', minuteOffset: 425 },
  { action: 'SESSION_OPEN', targetType: 'Session', targetIndex: null, targetLabel: 'NLCB2026.01 · buổi 08/09', reason: null, actor: 'LECTURER_MAIN', minuteOffset: 500 },
  { action: 'SESSION_CLOSE', targetType: 'Session', targetIndex: null, targetLabel: 'NLCB2026.01 · buổi 08/09', reason: null, actor: 'LECTURER_MAIN', minuteOffset: 520 },
  { action: 'SESSION_CONFIRM', targetType: 'Session', targetIndex: null, targetLabel: 'NLCB2026.01 · buổi 08/09', reason: null, actor: 'LECTURER_MAIN', minuteOffset: 535 },
  { action: 'SESSION_OPEN', targetType: 'Session', targetIndex: null, targetLabel: 'TTNT2026.01 · buổi 13/09', reason: null, actor: 'LECTURER_MAIN', minuteOffset: 560 },
  { action: 'PRESENCE_TRACKING_ENABLE', targetType: 'Session', targetIndex: null, targetLabel: 'TTNT2026.01 · buổi 13/09', reason: null, actor: 'LECTURER_MAIN', minuteOffset: 562 },
  { action: 'PRESENCE_EVENT_UPDATE', targetType: 'PresenceEvent', targetIndex: null, targetLabel: 'pev-004', reason: 'Hệ thống ghi sớm 10 phút do nhiều người đi ngang cửa cùng lúc', actor: 'LECTURER_MAIN', minuteOffset: 600 },
  { action: 'USER_LOCK', targetType: 'User', targetIndex: 13, targetLabel: '', reason: 'Tài khoản bị chia sẻ cho người khác, khóa chờ xác minh', actor: 'ADMIN', minuteOffset: 700 },
  { action: 'USER_LOCK', targetType: 'User', targetIndex: 47, targetLabel: '', reason: 'Sinh viên đã bảo lưu kết quả học tập', actor: 'ADMIN', minuteOffset: 712 },
  { action: 'USER_RESET_PASSWORD', targetType: 'User', targetIndex: 30, targetLabel: '', reason: 'Sinh viên quên mật khẩu, đã xác minh qua email trường', actor: 'ADMIN', minuteOffset: 730 },
  { action: 'CLASS_SECTION_CREATE', targetType: 'ClassSection', targetIndex: null, targetLabel: 'KTPM2026.01', reason: null, actor: 'ADMIN', minuteOffset: 800 },
  { action: 'LECTURER_ASSIGN', targetType: 'ClassSection', targetIndex: null, targetLabel: 'NLCB2026.01', reason: 'Phân công lại theo quyết định của khoa đầu học kỳ', actor: 'ADMIN', minuteOffset: 815 },
  { action: 'STUDENT_IMPORT', targetType: 'ClassSection', targetIndex: null, targetLabel: 'NLCB2026.01 · 88 sinh viên', reason: null, actor: 'ADMIN', minuteOffset: 830 },
];

const BASE = '2026-09-05T08:00:00+07:00';

/**
 * `targetId` phai tro dung loai doi tuong ma `targetType` noi.
 *
 * Truoc day moi dong co `targetIndex` deu lay id SINH VIEN, ke ca khi
 * `targetType` la `AttendanceRecord` — nen man hinh Audit Log bam vao mot dong
 * "Sua ket qua diem danh" roi goi `/attendance/{id}/changes` se nhan 404.
 * Loi nay chi lo ra khi co man hinh that su di theo duong lien ket do.
 */
let chiSoThayDoi = 0;

function giaiMaTargetId(seed: (typeof SEEDS)[number], i: number, target: (typeof students)[number] | null): string {
  if (seed.targetType !== 'AttendanceRecord') {
    return target ? target.id : `${seed.targetType.toLowerCase()}-${i + 1}`;
  }

  // Sua ket qua diem danh: tro thang toi ban ghi CO lich su thay doi, de man
  // hinh chi tiet hien duoc gia tri cu -> moi.
  if (seed.action === 'ATTENDANCE_UPDATE') {
    const doi = attendanceChanges[chiSoThayDoi % attendanceChanges.length]!;
    chiSoThayDoi += 1;
    return doi.recordId;
  }

  // Diem danh thu cong: tro toi ban ghi diem danh cua chinh sinh vien do.
  const banGhi = target ? attendanceRecords.find((r) => r.studentId === target.id) : undefined;
  return banGhi ? banGhi.id : `attendancerecord-${i + 1}`;
}

export const auditLogs: AuditLog[] = SEEDS.map((seed, i) => {
  const target = seed.targetIndex === null ? null : students[seed.targetIndex]!;
  const actor = ACTOR[seed.actor];

  return {
    id: `log-${String(i + 1).padStart(3, '0')}`,
    actorName: actor.name,
    actorRole: actor.role,
    action: seed.action,
    targetType: seed.targetType,
    targetId: giaiMaTargetId(seed, i, target),
    targetLabel: target ? `${target.studentCode} · ${target.fullName}` : seed.targetLabel,
    reason: seed.reason,
    createdAt: addMinutes(BASE, seed.minuteOffset),
  };
});
