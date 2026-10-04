import { ROLE, type Role } from '@/shared/constants/roles';
import type { AuditLog } from '@/shared/schemas';
import { attendanceChanges, attendanceRecords } from './attendance';
import { SESSION_MANUAL_HIGH_ID, SESSION_OTHER_ID, eventSeedById } from './events';
import { participantSeeds } from './participants';
import { addMinutes, tuBayGio, NGAY } from './time';
import { admin, organizerUsers } from './users';

/**
 * Nhat ky thao tac — BR-31. Ghi nguoi, doi tuong, hanh dong, thoi gian, ly do.
 * KHONG chua anh hay dac trung. Chi ADMIN xem, va chi doc.
 *
 * `targetLabel` la anh chup toi thieu (ho ten · email, ma su kien): nhat ky khong co khoa
 * ngoai cascade, nen phai tu luu nhan de doc duoc ca khi doi tuong da doi.
 */
interface LogSeed {
  action: string;
  targetType: 'Event' | 'Session' | 'AttendanceRecord' | 'FaceProfile' | 'User';
  /** Chi so trong pool (FaceProfile, User), hoac id su kien (Event, Session). */
  target: number | string;
  reason: string | null;
  actor: 'ADMIN' | 'ORGANIZER_MAIN' | 'ORGANIZER_OTHER';
  /** Phut tinh tu SEED_NOW. */
  at: number;
}

const ACTOR = {
  ADMIN: { name: admin.fullName, role: ROLE.ADMIN as Role },
  ORGANIZER_MAIN: { name: organizerUsers[0]!.fullName, role: ROLE.ORGANIZER as Role },
  ORGANIZER_OTHER: { name: organizerUsers[1]!.fullName, role: ROLE.ORGANIZER as Role },
};

const SEEDS: LogSeed[] = [
  { action: 'EVENT_CREATE', targetType: 'Event', target: 'ev-03', reason: null, actor: 'ORGANIZER_MAIN', at: -45 * NGAY },
  { action: 'EVENT_PUBLISH', targetType: 'Event', target: 'ev-03', reason: null, actor: 'ORGANIZER_MAIN', at: -44 * NGAY },
  { action: 'EVENT_CREATE', targetType: 'Event', target: 'ev-06', reason: null, actor: 'ORGANIZER_OTHER', at: -40 * NGAY },
  { action: 'EVENT_PUBLISH', targetType: 'Event', target: 'ev-06', reason: null, actor: 'ORGANIZER_OTHER', at: -39 * NGAY },
  { action: 'EVENT_UPDATE', targetType: 'Event', target: 'ev-04', reason: 'Đổi sang Hội trường B vì hội trường A bảo trì', actor: 'ORGANIZER_MAIN', at: -30 * NGAY },
  { action: 'FACE_PROFILE_DISABLE', targetType: 'FaceProfile', target: 68, reason: 'Người dùng báo hồ sơ nhận diện sai người, tạm vô hiệu hóa chờ gửi lại', actor: 'ADMIN', at: -28 * NGAY },
  { action: 'FACE_PROFILE_DISABLE', targetType: 'FaceProfile', target: 69, reason: 'Ảnh gửi lên chất lượng kém, tỷ lệ nhận diện thất bại cao', actor: 'ADMIN', at: -28 * NGAY + 15 },
  { action: 'FACE_PROFILE_DELETE', targetType: 'FaceProfile', target: 92, reason: 'Người dùng rút lại đồng ý, xóa dữ liệu khuôn mặt theo BR-23', actor: 'ADMIN', at: -27 * NGAY },
  { action: 'SESSION_OPEN', targetType: 'Session', target: 'ev-03', reason: null, actor: 'ORGANIZER_MAIN', at: -23 * NGAY - 10 },
  { action: 'ATTENDANCE_MANUAL', targetType: 'AttendanceRecord', target: 0, reason: 'Thử nhận diện 3 lượt không khớp, đã đối chiếu giấy tờ', actor: 'ORGANIZER_MAIN', at: -23 * NGAY + 5 },
  { action: 'ATTENDANCE_MANUAL', targetType: 'AttendanceRecord', target: 4, reason: 'Không qua kiểm tra người thật do ngược sáng, đã xác minh trực tiếp', actor: 'ORGANIZER_MAIN', at: -23 * NGAY + 9 },
  { action: 'ATTENDANCE_MANUAL', targetType: 'AttendanceRecord', target: 8, reason: 'Camera mất kết nối giữa chừng, check-in bù bằng tay', actor: 'ORGANIZER_MAIN', at: -23 * NGAY + 14 },
  { action: 'ATTENDANCE_MANUAL', targetType: 'AttendanceRecord', target: 68, reason: 'Hồ sơ khuôn mặt đang bị vô hiệu hóa, chờ gửi lại', actor: 'ORGANIZER_MAIN', at: -23 * NGAY + 18 },
  { action: 'ATTENDANCE_MANUAL', targetType: 'AttendanceRecord', target: 82, reason: 'Người tham gia chưa gửi khuôn mặt, đã đối chiếu giấy tờ', actor: 'ORGANIZER_MAIN', at: -23 * NGAY + 22 },
  { action: 'SESSION_CLOSE', targetType: 'Session', target: 'ev-03', reason: null, actor: 'ORGANIZER_MAIN', at: -23 * NGAY + 225 },
  { action: 'SESSION_CONFIRM', targetType: 'Session', target: 'ev-03', reason: null, actor: 'ORGANIZER_MAIN', at: -23 * NGAY + 240 },
  { action: 'ATTENDANCE_UPDATE', targetType: 'AttendanceRecord', target: 'chg', reason: 'Người tham gia có mặt nhưng camera không nhận diện được, đã đối chiếu giấy tờ', actor: 'ORGANIZER_MAIN', at: -23 * NGAY + 245 },
  { action: 'ATTENDANCE_UPDATE', targetType: 'AttendanceRecord', target: 'chg', reason: 'Người tham gia chưa gửi khuôn mặt, đối chiếu giấy tờ rồi ghi nhận có mặt', actor: 'ORGANIZER_MAIN', at: -23 * NGAY + 252 },
  { action: 'SESSION_OPEN', targetType: 'Session', target: 'ev-06', reason: null, actor: 'ORGANIZER_OTHER', at: -18 * NGAY - 10 },
  { action: 'ATTENDANCE_MANUAL', targetType: 'AttendanceRecord', target: 'gv-main-ev-06', reason: 'Người tham gia chưa gửi khuôn mặt, đã đối chiếu giấy tờ', actor: 'ORGANIZER_OTHER', at: -18 * NGAY + 3 },
  { action: 'SESSION_CONFIRM', targetType: 'Session', target: 'ev-06', reason: null, actor: 'ORGANIZER_OTHER', at: -18 * NGAY + 200 },
  { action: 'USER_LOCK', targetType: 'User', target: 13, reason: 'Tài khoản bị chia sẻ cho người khác, khóa chờ xác minh', actor: 'ADMIN', at: -10 * NGAY },
  { action: 'USER_LOCK', targetType: 'User', target: 47, reason: 'Người dùng yêu cầu tạm khóa tài khoản', actor: 'ADMIN', at: -10 * NGAY + 12 },
  { action: 'USER_RESET_PASSWORD', targetType: 'User', target: 30, reason: 'Người dùng quên mật khẩu, đã xác minh qua email', actor: 'ADMIN', at: -9 * NGAY },
  { action: 'SESSION_OPEN', targetType: 'Session', target: 'ev-01', reason: null, actor: 'ORGANIZER_MAIN', at: -40 },
];

let chiSoThayDoi = 0;

/**
 * `targetId` phai tro DUNG loai doi tuong ma `targetType` noi (TEST-01): dong "Sua ket
 * qua" tro toi ban ghi CO lich su, dong "Check-in thu cong" tro toi ban ghi cua chinh
 * nguoi do o dung phien.
 */
function dichDen(seed: LogSeed): { id: string; label: string } {
  if (seed.targetType === 'Event' || seed.targetType === 'Session') {
    const e = eventSeedById.get(String(seed.target))!;
    return seed.targetType === 'Event'
      ? { id: e.id, label: `${e.code} · ${e.name}` }
      : { id: e.session!.id, label: `${e.code} · ${e.name}` };
  }
  if (seed.targetType === 'AttendanceRecord') {
    if (seed.target === 'chg') {
      const doi = attendanceChanges[chiSoThayDoi % attendanceChanges.length]!;
      chiSoThayDoi += 1;
      const r = attendanceRecords.find((x) => x.id === doi.recordId)!;
      return { id: r.id, label: `${r.fullName} · ${r.organization}` };
    }
    if (seed.target === 'gv-main-ev-06') {
      const r = attendanceRecords.find((x) => x.sessionId === SESSION_OTHER_ID && x.participantId === organizerUsers[0]!.id)!;
      return { id: r.id, label: `${r.fullName} · ${r.organization}` };
    }
    const p = participantSeeds[Number(seed.target)]!;
    const r = attendanceRecords.find((x) => x.sessionId === SESSION_MANUAL_HIGH_ID && x.participantId === p.id)!;
    return { id: r.id, label: `${r.fullName} · ${r.organization}` };
  }
  const p = participantSeeds[Number(seed.target)]!;
  return { id: p.id, label: `${p.fullName} · ${p.email}` };
}

export const auditLogs: AuditLog[] = SEEDS.map((seed, i) => {
  const actor = ACTOR[seed.actor];
  const dich = dichDen(seed);
  return {
    id: `log-${String(i + 1).padStart(3, '0')}`,
    actorName: actor.name,
    actorRole: actor.role,
    action: seed.action,
    targetType: seed.targetType,
    targetId: dich.id,
    targetLabel: dich.label,
    reason: seed.reason,
    createdAt: addMinutes(tuBayGio(0), seed.at),
  };
})
  // Moi nhat len dau, nhu may chu tra ve.
  .reverse();
