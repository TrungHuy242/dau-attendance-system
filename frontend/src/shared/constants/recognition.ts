/** Ket qua mot luot nhan dien. STEP5 muc 5, Phu luc A.13. */

export const RECOGNIZE_OUTCOME = {
  ACCEPTED: 'ACCEPTED',
  ALREADY_RECORDED: 'ALREADY_RECORDED',
  NO_FACE: 'NO_FACE',
  LIVENESS_FAILED: 'LIVENESS_FAILED',
  LOW_CONFIDENCE: 'LOW_CONFIDENCE',
  /** Nguoi duoc nhan ra khong co trong danh sach dang ky cua su kien (BR-15). */
  NOT_REGISTERED: 'NOT_REGISTERED',
  /**
   * A.13 — so khop xong, dang cho thu thach liveness. KHONG tao ban ghi.
   * Chi ACCEPTED moi ghi nhan (BR-04).
   */
  CHALLENGE_PENDING: 'CHALLENGE_PENDING',
  /** A.13 — nhieu hon mot khuon mat trong khung: khong so khop, khong quyet gi. */
  MULTIPLE_FACES: 'MULTIPLE_FACES',
} as const;

export type RecognizeOutcome = (typeof RECOGNIZE_OUTCOME)[keyof typeof RECOGNIZE_OUTCOME];

export const RECOGNIZE_OUTCOME_LABEL: Record<RecognizeOutcome, string> = {
  ACCEPTED: 'Đã ghi nhận',
  ALREADY_RECORDED: 'Đã check-in trước đó',
  NO_FACE: 'Không thấy khuôn mặt',
  LIVENESS_FAILED: 'Không qua kiểm tra người thật',
  LOW_CONFIDENCE: 'Độ tương đồng thấp',
  NOT_REGISTERED: 'Chưa đăng ký sự kiện',
  CHALLENGE_PENDING: 'Đang chờ thử thách',
  MULTIPLE_FACES: 'Nhiều khuôn mặt trong khung',
};

/** Chi hai ket qua nay moi kem danh tinh nguoi tham gia (va ban ghi). */
export const OUTCOMES_WITH_PARTICIPANT: RecognizeOutcome[] = [
  RECOGNIZE_OUTCOME.ACCEPTED,
  RECOGNIZE_OUTCOME.ALREADY_RECORDED,
];

/** A.13 — loai thu thach liveness. May chu chon ngau nhien, nguoi dung khong doan truoc duoc. */
export const CHALLENGE_TYPE = {
  BLINK: 'BLINK',
  TURN_LEFT: 'TURN_LEFT',
  TURN_RIGHT: 'TURN_RIGHT',
} as const;

export type ChallengeType = (typeof CHALLENGE_TYPE)[keyof typeof CHALLENGE_TYPE];

/** A.13 — thu thach het han sau 5 giay neu may chu khong noi khac. */
export const CHALLENGE_TTL_MS = 5000;
