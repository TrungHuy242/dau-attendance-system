/** Hang so cua viec TU GUI khuon mat (MH-31) — docs/04 muc 5.4, BR-22..BR-30. */

/**
 * Phien ban noi dung dong y (BR-23). Doi noi dung o man dong y thi TANG so nay: ban ghi dong
 * y luu kem phien ban de chung minh nguoi dung da doc dung noi dung nao.
 */
export const FACE_CONSENT_VERSION = '2026-10-v1';

/** Ket qua mot khung trong thu thach chong gia mao LUC GUI khuon mat (BR-25). */
export const ENROLL_LIVENESS_OUTCOME = {
  NO_FACE: 'NO_FACE',
  MULTIPLE_FACES: 'MULTIPLE_FACES',
  CHALLENGE_PENDING: 'CHALLENGE_PENDING',
  LIVENESS_FAILED: 'LIVENESS_FAILED',
  /** Qua thu thach — kem ve `livenessToken` dung de gui anh. */
  PASSED: 'PASSED',
} as const;

export type EnrollLivenessOutcome = (typeof ENROLL_LIVENESS_OUTCOME)[keyof typeof ENROLL_LIVENESS_OUTCOME];

/** Hai cach gui khuon mat (BR-24, 08/10/2026). */
export const FACE_ENROLL_METHOD = { LIVE: 'LIVE', UPLOAD: 'UPLOAD' } as const;
export type FaceEnrollMethod = (typeof FACE_ENROLL_METHOD)[keyof typeof FACE_ENROLL_METHOD];

/** Vi sao ho so "Cho xac minh" — CHI Admin thay, nguoi gui khong thay (BR-26). */
/** GUEST — khach tu dang ky qua link / QR (docs/05 v0.2): chua ai xac minh danh tinh, doi chieu giay to tai su kien. */
/** FACE_CHANGED — ho so dang Hop le gui lai mot khuon mat KHAC HAN mat cu (khoa doi mat, 31/10/2026). */
export const FACE_VERIFICATION_REASON = { UPLOAD: 'UPLOAD', DUPLICATE: 'DUPLICATE', GUEST: 'GUEST', FACE_CHANGED: 'FACE_CHANGED' } as const;
export type FaceVerificationReason = (typeof FACE_VERIFICATION_REASON)[keyof typeof FACE_VERIFICATION_REASON];
export const FACE_VERIFICATION_REASON_LABEL: Record<FaceVerificationReason, string> = {
  UPLOAD: 'Tải ảnh lên',
  DUPLICATE: 'Trùng hồ sơ',
  GUEST: 'Khách tự đăng ký',
  FACE_CHANGED: 'Đổi sang khuôn mặt khác',
};

/** Anh tai len khong dat — may chu bao ly do cu the, KHONG luu gi (BR-24). */
export const UPLOAD_QUALITY_ISSUE = {
  NO_FACE: 'NO_FACE',
  MULTIPLE_FACES: 'MULTIPLE_FACES',
  BLURRY: 'BLURRY',
  TOO_SMALL: 'TOO_SMALL',
} as const;
export type UploadQualityIssue = (typeof UPLOAD_QUALITY_ISSUE)[keyof typeof UPLOAD_QUALITY_ISSUE];
export const UPLOAD_QUALITY_ISSUE_LABEL: Record<UploadQualityIssue, string> = {
  NO_FACE: 'Không thấy khuôn mặt nào trong ảnh. Chọn ảnh chụp rõ mặt, nhìn thẳng.',
  MULTIPLE_FACES: 'Ảnh có nhiều hơn một khuôn mặt. Chọn ảnh chỉ có mình bạn.',
  BLURRY: 'Ảnh bị mờ. Chọn ảnh rõ nét, đủ sáng.',
  TOO_SMALL: 'Khuôn mặt trong ảnh quá nhỏ. Chọn ảnh chụp gần hơn, mặt chiếm phần lớn khung hình.',
};

/** BR-24 — tep tai len: chi JPG / PNG, toi da 5 MB (tham so UPLOAD_MAX_MB). */
export const UPLOAD_MAX_MB = 5;
export const UPLOAD_MAX_BYTES = UPLOAD_MAX_MB * 1024 * 1024;
export const UPLOAD_ACCEPTED_TYPES = ['image/jpeg', 'image/png'] as const;
