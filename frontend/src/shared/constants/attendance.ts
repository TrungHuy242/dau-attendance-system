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
