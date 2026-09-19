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

export const MANUAL_REASON = {
  RECOGNITION_FAILED: 'RECOGNITION_FAILED',
  CAMERA_ERROR: 'CAMERA_ERROR',
  NOT_ENROLLED: 'NOT_ENROLLED',
  MANUAL_CHOICE: 'MANUAL_CHOICE',
} as const;

export type ManualReason = (typeof MANUAL_REASON)[keyof typeof MANUAL_REASON];

export const MANUAL_REASON_LABEL: Record<ManualReason, string> = {
  RECOGNITION_FAILED: 'Nhận diện thất bại',
  CAMERA_ERROR: 'Lỗi camera',
  NOT_ENROLLED: 'Chưa đăng ký khuôn mặt',
  MANUAL_CHOICE: 'Giảng viên chủ động chọn',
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

export const PRESENCE_EVENT = {
  ENTER: 'ENTER',
  EXIT: 'EXIT',
} as const;

export type PresenceEvent = (typeof PRESENCE_EVENT)[keyof typeof PRESENCE_EVENT];

export const PRESENCE_EVENT_LABEL: Record<PresenceEvent, string> = {
  ENTER: 'Vào',
  EXIT: 'Ra',
};

export const ABSENCE_LEVEL_LABEL = {
  SAFE: 'Trong ngưỡng',
  NEAR: 'Gần ngưỡng',
  OVER: 'Vượt ngưỡng',
} as const;
