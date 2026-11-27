/** Ket qua mot luot nhan dien (hai pha: so khop -> thu thach -> ghi nhan, BR-13). */

export const RECOGNIZE_OUTCOME = {
  ACCEPTED: 'ACCEPTED',
  ALREADY_RECORDED: 'ALREADY_RECORDED',
  NO_FACE: 'NO_FACE',
  LIVENESS_FAILED: 'LIVENESS_FAILED',
  LOW_CONFIDENCE: 'LOW_CONFIDENCE',
  /** Nguoi duoc nhan ra khong co trong danh sach dang ky cua su kien (BR-15). */
  /**
   * So khop xong, dang cho thu thach liveness. KHONG tao ban ghi.
   * Chi ACCEPTED moi ghi nhan (BR-13).
   */
  CHALLENGE_PENDING: 'CHALLENGE_PENDING',
  /** Nhieu hon mot khuon mat trong khung: khong so khop, khong quyet gi. */
  MULTIPLE_FACES: 'MULTIPLE_FACES',
  /**
   * BR-36 — qua thu thach nhung ho so dang PENDING_VERIFICATION: CHUA tao ban ghi, cho nguoi
   * quan ly doi chieu giay to. Kem danh tinh (ho ten + don vi) de banner chao dung nguoi.
   */
  NEEDS_VERIFICATION: 'NEEDS_VERIFICATION',
  /** Ra / vao (docs/09 BR-61): tram RA qua thu thach -> them luot RA. Kem nguoi + ban ghi. */
  CHECKED_OUT: 'CHECKED_OUT',
  /** Tram RA gap nguoi da ra roi: tong trung tinh, KHONG mo thu thach, khong them luot. */
  ALREADY_CHECKED_OUT: 'ALREADY_CHECKED_OUT',
  /** Tram RA gap nguoi chua check-in: tong trung tinh, KHONG kem danh tinh, khong ghi gi. */
  NOT_CHECKED_IN: 'NOT_CHECKED_IN',
  /** Tram VAO gap nguoi da ra roi quay lai (BR-60): qua thu thach -> them luot VAO LAI. */
  REENTERED: 'REENTERED',
} as const;

export type RecognizeOutcome = (typeof RECOGNIZE_OUTCOME)[keyof typeof RECOGNIZE_OUTCOME];

export const RECOGNIZE_OUTCOME_LABEL: Record<RecognizeOutcome, string> = {
  ACCEPTED: 'Đã ghi nhận',
  ALREADY_RECORDED: 'Đã check-in trước đó',
  NO_FACE: 'Không thấy khuôn mặt',
  LIVENESS_FAILED: 'Không qua kiểm tra người thật',
  LOW_CONFIDENCE: 'Độ tương đồng thấp',
  CHALLENGE_PENDING: 'Đang chờ thử thách',
  MULTIPLE_FACES: 'Nhiều khuôn mặt trong khung',
  NEEDS_VERIFICATION: 'Chờ xác minh giấy tờ',
  CHECKED_OUT: 'Đã check-out',
  ALREADY_CHECKED_OUT: 'Đã check-out trước đó',
  NOT_CHECKED_IN: 'Chưa check-in',
  REENTERED: 'Đã vào lại',
};

/** Ket qua kem BAN GHI diem danh. */
export const OUTCOMES_WITH_RECORD: RecognizeOutcome[] = [
  RECOGNIZE_OUTCOME.ACCEPTED,
  RECOGNIZE_OUTCOME.ALREADY_RECORDED,
  RECOGNIZE_OUTCOME.CHECKED_OUT,
  RECOGNIZE_OUTCOME.ALREADY_CHECKED_OUT,
  RECOGNIZE_OUTCOME.REENTERED,
];

/** Ket qua kem danh tinh nguoi tham gia: hai ket qua co ban ghi + NEEDS_VERIFICATION (chua ban ghi). */
export const OUTCOMES_WITH_PARTICIPANT: RecognizeOutcome[] = [
  ...OUTCOMES_WITH_RECORD,
  RECOGNIZE_OUTCOME.NEEDS_VERIFICATION,
];

/** Loai thu thach chong gia mao. May chu chon ngau nhien, nguoi dung khong doan truoc duoc. */
export const CHALLENGE_TYPE = {
  BLINK: 'BLINK',
  TURN_LEFT: 'TURN_LEFT',
  TURN_RIGHT: 'TURN_RIGHT',
} as const;

export type ChallengeType = (typeof CHALLENGE_TYPE)[keyof typeof CHALLENGE_TYPE];

/** Thu thach het han sau 5 giay neu may chu khong noi khac. */
export const CHALLENGE_TTL_MS = 5000;
