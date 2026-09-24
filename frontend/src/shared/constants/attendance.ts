/** Enum khớp backend — xem CLAUDE.md mục 5. Không viết chuỗi enum rời trong component. */

export const ATTENDANCE_SOURCE = {
  FACE: 'FACE',
  MANUAL: 'MANUAL',
} as const;

export type AttendanceSource = (typeof ATTENDANCE_SOURCE)[keyof typeof ATTENDANCE_SOURCE];

export const ATTENDANCE_SOURCE_LABEL: Record<AttendanceSource, string> = {
  FACE: 'Khuôn mặt',
  MANUAL: 'Thủ công',
};

export const FACE_PROFILE_STATUS = {
  NOT_ENROLLED: 'NOT_ENROLLED',
  PENDING: 'PENDING',
  ACTIVE: 'ACTIVE',
  DISABLED: 'DISABLED',
  REPLACED: 'REPLACED',
} as const;

export type FaceProfileStatus =
  (typeof FACE_PROFILE_STATUS)[keyof typeof FACE_PROFILE_STATUS];

export const FACE_PROFILE_STATUS_LABEL: Record<FaceProfileStatus, string> = {
  NOT_ENROLLED: 'Chưa đăng ký',
  PENDING: 'Chờ xác nhận',
  ACTIVE: 'Hợp lệ',
  DISABLED: 'Vô hiệu hóa',
  REPLACED: 'Đã thay thế',
};

/**
 * Nguyen nhan diem danh thu cong — 6 gia tri, [CHOT] 19/09/2026 (STEP5 Phu luc A.6.4).
 * LIVENESS_FAILED tach khoi RECOGNITION_FAILED de biet that bai do liveness hay do model:
 * hai nguyen nhan can hai huong cai thien khac nhau, la du lieu cho chuong thuc nghiem.
 */
export const MANUAL_REASON = {
  RECOGNITION_FAILED: 'RECOGNITION_FAILED',
  LIVENESS_FAILED: 'LIVENESS_FAILED',
  CAMERA_ERROR: 'CAMERA_ERROR',
  NOT_ENROLLED: 'NOT_ENROLLED',
  PROFILE_DISABLED: 'PROFILE_DISABLED',
  MANUAL_CHOICE: 'MANUAL_CHOICE',
} as const;

export type ManualReason = (typeof MANUAL_REASON)[keyof typeof MANUAL_REASON];

export const MANUAL_REASON_LABEL: Record<ManualReason, string> = {
  RECOGNITION_FAILED: 'Nhận diện thất bại',
  LIVENESS_FAILED: 'Không qua kiểm tra người thật',
  CAMERA_ERROR: 'Lỗi camera',
  NOT_ENROLLED: 'Chưa đăng ký khuôn mặt',
  PROFILE_DISABLED: 'Hồ sơ khuôn mặt bị vô hiệu hóa',
  MANUAL_CHOICE: 'Giảng viên chủ động chọn',
};

/**
 * Vi sao GV sua mot ban ghi KHUON MAT tu Co mat -> Vang. Phu luc A.14 (25/09/2026).
 *
 * Luu thanh TRUONG RIENG tren AttendanceChange, khong chi nam trong chu ly do:
 * MISIDENTIFIED la ca he thong chap nhan nham nguoi (FA thuc dia, file 01 muc 6.4)
 * — ca nguy hiem nhat, ty le thu cong khong bat duoc. Day la nguon so lieu duy
 * nhat cho no o lop B (`faceFalseAcceptCount` trong bao cao).
 */
export const FACE_CORRECTION_KIND = {
  MISIDENTIFIED: 'MISIDENTIFIED',
  LEFT_AFTER_CHECKIN: 'LEFT_AFTER_CHECKIN',
  OTHER: 'OTHER',
} as const;

export type FaceCorrectionKind = (typeof FACE_CORRECTION_KIND)[keyof typeof FACE_CORRECTION_KIND];

export const FACE_CORRECTION_KIND_LABEL: Record<FaceCorrectionKind, string> = {
  MISIDENTIFIED: 'Hệ thống nhận nhầm người',
  LEFT_AFTER_CHECKIN: 'Sinh viên rời lớp sau khi điểm danh',
  OTHER: 'Lý do khác',
};

export const SESSION_STATUS = {
  OPEN: 'OPEN',
  CLOSED: 'CLOSED',
  CONFIRMED: 'CONFIRMED',
} as const;

export type SessionStatus = (typeof SESSION_STATUS)[keyof typeof SESSION_STATUS];

export const SESSION_STATUS_LABEL: Record<SessionStatus, string> = {
  OPEN: 'Đang mở',
  CLOSED: 'Đã đóng',
  CONFIRMED: 'Đã xác nhận',
};

/**
 * Trang thai diem danh cua mot sinh vien trong mot buoi.
 * Bo sung 19/09/2026 — STEP5 Phu luc A.2.
 */
export const ATTENDANCE_STATUS = {
  PRESENT: 'PRESENT',
  ABSENT: 'ABSENT',
} as const;

export type AttendanceStatus = (typeof ATTENDANCE_STATUS)[keyof typeof ATTENDANCE_STATUS];

export const ATTENDANCE_STATUS_LABEL: Record<AttendanceStatus, string> = {
  PRESENT: 'Có mặt',
  ABSENT: 'Vắng',
};

// PRESENCE_EVENT da chuyen sang `constants/presence.ts` va doi ten thanh
// PRESENCE_EVENT_TYPE, de khong va voi kieu doi tuong `PresenceEvent`.

export const ABSENCE_LEVEL_LABEL = {
  SAFE: 'Trong ngưỡng',
  NEAR: 'Gần ngưỡng',
  OVER: 'Vượt ngưỡng',
} as const;
