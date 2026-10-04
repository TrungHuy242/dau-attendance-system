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
