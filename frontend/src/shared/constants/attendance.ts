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
  ACTIVE: 'ACTIVE',
  /**
   * Cho xac minh giay to tai su kien (BR-26, BR-36): anh TAI LEN (khong bao gio thang ACTIVE)
   * hoac trung ho so tai khoan khac. Thay PENDING_REVIEW (08/10/2026).
   */
  PENDING_VERIFICATION: 'PENDING_VERIFICATION',
  DISABLED: 'DISABLED',
  REPLACED: 'REPLACED',
} as const;

export type FaceProfileStatus =
  (typeof FACE_PROFILE_STATUS)[keyof typeof FACE_PROFILE_STATUS];

export const FACE_PROFILE_STATUS_LABEL: Record<FaceProfileStatus, string> = {
  NOT_ENROLLED: 'Chưa đăng ký',
  ACTIVE: 'Hợp lệ',
  PENDING_VERIFICATION: 'Chờ xác minh',
  DISABLED: 'Vô hiệu hóa',
  REPLACED: 'Đã thay thế',
};

/**
 * Nguyen nhan check-in thu cong — 6 gia tri (docs/04 muc 7).
 * LIVENESS_FAILED tach khoi RECOGNITION_FAILED de biet that bai do liveness hay do model:
 * hai nguyen nhan can hai huong cai thien khac nhau, la du lieu cho chuong thuc nghiem.
 */
export const MANUAL_REASON = {
  RECOGNITION_FAILED: 'RECOGNITION_FAILED',
  LIVENESS_FAILED: 'LIVENESS_FAILED',
  CAMERA_ERROR: 'CAMERA_ERROR',
  NO_FACE_PROFILE: 'NO_FACE_PROFILE',
  PROFILE_DISABLED: 'PROFILE_DISABLED',
  MANUAL_CHOICE: 'MANUAL_CHOICE',
} as const;

export type ManualReason = (typeof MANUAL_REASON)[keyof typeof MANUAL_REASON];

export const MANUAL_REASON_LABEL: Record<ManualReason, string> = {
  RECOGNITION_FAILED: 'Nhận diện thất bại',
  LIVENESS_FAILED: 'Không qua kiểm tra người thật',
  CAMERA_ERROR: 'Lỗi camera',
  NO_FACE_PROFILE: 'Chưa có hồ sơ khuôn mặt',
  PROFILE_DISABLED: 'Hồ sơ khuôn mặt bị vô hiệu hóa',
  MANUAL_CHOICE: 'Người quản lý chủ động chọn',
};

/**
 * Vi sao nguoi quan ly sua mot ban ghi KHUON MAT tu Co mat -> Vang (BR-19, 25/09/2026).
 *
 * Luu thanh TRUONG RIENG tren AttendanceChange, khong chi nam trong chu ly do:
 * MISIDENTIFIED la ca he thong chap nhan nham nguoi (FA thuc dia, BR-20)
 * — ca nguy hiem nhat, ty le thu cong khong bat duoc. Day la nguon so lieu duy
 * nhat cho no o tang B (`faceFalseAcceptCount` trong bao cao).
 */
export const FACE_CORRECTION_KIND = {
  MISIDENTIFIED: 'MISIDENTIFIED',
  LEFT_AFTER_CHECKIN: 'LEFT_AFTER_CHECKIN',
  OTHER: 'OTHER',
} as const;

export type FaceCorrectionKind = (typeof FACE_CORRECTION_KIND)[keyof typeof FACE_CORRECTION_KIND];

export const FACE_CORRECTION_KIND_LABEL: Record<FaceCorrectionKind, string> = {
  MISIDENTIFIED: 'Hệ thống nhận nhầm người',
  LEFT_AFTER_CHECKIN: 'Rời sự kiện sau khi check-in',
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
 * Trang thai tham gia cua mot nguoi trong mot su kien (ABSENT = da dang ky ma khong den).
 * Bo sung 19/09/2026.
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

/**
 * Ra / vao (docs/09 muc 2). Huong cua TRAM camera va cua mot luot di chuyen. Luot VAO dau tien
 * cua moi nguoi la chinh ban ghi diem danh (`recordedAt`); cac luot sau la RA, VAO LAI...
 */
export const MOVEMENT_DIRECTION = {
  IN: 'IN',
  OUT: 'OUT',
} as const;

/**
 * Che do chong gia mao cua MOT cua (docs/09 muc 3.4-3.5, BR-74, BR-77). Khop backend `LIVENESS_MODE_*`.
 * PASSIVE: mo hinh thu dong — di qua la nhan, van chan anh in / man hinh. ACTION: thu thach dong tac. OFF: tat.
 */
export const LIVENESS_MODE = {
  PASSIVE: 'PASSIVE',
  ACTION: 'ACTION',
  OFF: 'OFF',
} as const;

export type LivenessMode = (typeof LIVENESS_MODE)[keyof typeof LIVENESS_MODE];

export const LIVENESS_MODE_LABEL: Record<LivenessMode, string> = {
  PASSIVE: 'Thụ động',
  ACTION: 'Có động tác',
  OFF: 'Tắt',
};

export type MovementDirection = (typeof MOVEMENT_DIRECTION)[keyof typeof MOVEMENT_DIRECTION];

export const MOVEMENT_DIRECTION_LABEL: Record<MovementDirection, string> = {
  IN: 'Vào',
  OUT: 'Ra',
};

/**
 * BR-63 — nguyen nhan check-out / vao lai thu cong = 6 nguyen nhan check-in + "Quen check-out".
 * De RIENG, khong them vao MANUAL_REASON: bao cao `manualByReason` dem dung 6 khoa cua luot check-in.
 */
export const MOVEMENT_MANUAL_REASON = {
  ...MANUAL_REASON,
  FORGOT_CHECKOUT: 'FORGOT_CHECKOUT',
} as const;

export type MovementManualReason = (typeof MOVEMENT_MANUAL_REASON)[keyof typeof MOVEMENT_MANUAL_REASON];

export const MOVEMENT_MANUAL_REASON_LABEL: Record<MovementManualReason, string> = {
  FORGOT_CHECKOUT: 'Quên check-out',
  ...MANUAL_REASON_LABEL,
};

/** BR-64 — ra truoc gio ket thuc qua so phut nay thi gan nhan "Ve som". Khop backend EARLY_LEAVE_MINUTES. */
export const EARLY_LEAVE_MINUTES = 15;
/**
 * Tram RA con nhan check-out them so phut nay sau gio ket thuc, ke ca khi phien da tu dong
 * (chua xac nhan). Khop backend CHECKOUT_GRACE_MINUTES. Tram VAO van tat dung gio ket thuc.
 */
export const CHECKOUT_GRACE_MINUTES = 30;
