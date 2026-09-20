/** Ket qua mot luot nhan dien. STEP5 muc 5. */

export const RECOGNIZE_OUTCOME = {
  ACCEPTED: 'ACCEPTED',
  ALREADY_RECORDED: 'ALREADY_RECORDED',
  NO_FACE: 'NO_FACE',
  LIVENESS_FAILED: 'LIVENESS_FAILED',
  LOW_CONFIDENCE: 'LOW_CONFIDENCE',
  NOT_IN_CLASS: 'NOT_IN_CLASS',
} as const;

export type RecognizeOutcome = (typeof RECOGNIZE_OUTCOME)[keyof typeof RECOGNIZE_OUTCOME];

export const RECOGNIZE_OUTCOME_LABEL: Record<RecognizeOutcome, string> = {
  ACCEPTED: 'Đã ghi nhận',
  ALREADY_RECORDED: 'Đã điểm danh trước đó',
  NO_FACE: 'Không thấy khuôn mặt',
  LIVENESS_FAILED: 'Không qua kiểm tra người thật',
  LOW_CONFIDENCE: 'Độ tương đồng thấp',
  NOT_IN_CLASS: 'Không thuộc danh sách lớp',
};

/** Chi hai ket qua nay moi kem danh tinh sinh vien. */
export const OUTCOMES_WITH_STUDENT: RecognizeOutcome[] = [
  RECOGNIZE_OUTCOME.ACCEPTED,
  RECOGNIZE_OUTCOME.ALREADY_RECORDED,
];
