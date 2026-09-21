import { RECOGNIZE_OUTCOME, type RecognizeOutcome } from '@/shared/constants/recognition';

/**
 * Bo chuyen kich ban nhan dien — CHI CO O MOI TRUONG DEV (STEP5 muc 5).
 * Man hinh S-23 can thu du 6 outcome ma chua co model AI nao, nen mock cho phep
 * ep ket qua. Luu o localStorage de giu nguyen qua moi lan F5.
 */
export const SCENARIO_RANDOM = 'RANDOM';

export type RecognitionScenario = RecognizeOutcome | typeof SCENARIO_RANDOM;

const STORAGE_KEY = 'dau.mock.recognitionScenario';

/** Ty le mo phong thuc te, theo dung con so o STEP5 muc 5. */
export const RANDOM_DISTRIBUTION: ReadonlyArray<{ outcome: RecognizeOutcome; weight: number }> = [
  { outcome: RECOGNIZE_OUTCOME.ACCEPTED, weight: 70 },
  { outcome: RECOGNIZE_OUTCOME.LOW_CONFIDENCE, weight: 10 },
  { outcome: RECOGNIZE_OUTCOME.NO_FACE, weight: 10 },
  { outcome: RECOGNIZE_OUTCOME.LIVENESS_FAILED, weight: 5 },
  { outcome: RECOGNIZE_OUTCOME.NOT_IN_CLASS, weight: 5 },
];

export const SCENARIO_OPTIONS: ReadonlyArray<{ value: RecognitionScenario; label: string }> = [
  { value: SCENARIO_RANDOM, label: 'Ngẫu nhiên (70/10/10/5/5)' },
  { value: RECOGNIZE_OUTCOME.ACCEPTED, label: 'Ép: Đã ghi nhận' },
  { value: RECOGNIZE_OUTCOME.ALREADY_RECORDED, label: 'Ép: Đã điểm danh trước đó' },
  { value: RECOGNIZE_OUTCOME.NO_FACE, label: 'Ép: Không thấy khuôn mặt' },
  { value: RECOGNIZE_OUTCOME.LIVENESS_FAILED, label: 'Ép: Không qua kiểm tra người thật' },
  { value: RECOGNIZE_OUTCOME.LOW_CONFIDENCE, label: 'Ép: Độ tương đồng thấp' },
  { value: RECOGNIZE_OUTCOME.NOT_IN_CLASS, label: 'Ép: Không thuộc danh sách lớp' },
];

/**
 * Nguon chan ly la bien trong bo nho; localStorage chi de giu qua moi lan F5.
 * Nho vay ham nay chay duoc ca o moi truong test (node, khong co localStorage).
 */
let current: RecognitionScenario | null = null;

const isValid = (raw: string): raw is RecognitionScenario =>
  SCENARIO_OPTIONS.some((o) => o.value === raw);

export function getScenario(): RecognitionScenario {
  if (current) return current;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw && isValid(raw)) {
      current = raw;
      return current;
    }
  } catch {
    /* khong co localStorage — dung mac dinh */
  }
  return SCENARIO_RANDOM;
}

export function setScenario(value: RecognitionScenario): void {
  current = value;
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    /* khong co localStorage — van giu trong bo nho */
  }
}

/** Rut mot outcome theo ty le 70/10/10/5/5. */
export function drawRandomOutcome(): RecognizeOutcome {
  const total = RANDOM_DISTRIBUTION.reduce((sum, d) => sum + d.weight, 0);
  let roll = Math.random() * total;
  for (const { outcome, weight } of RANDOM_DISTRIBUTION) {
    roll -= weight;
    if (roll <= 0) return outcome;
  }
  return RECOGNIZE_OUTCOME.ACCEPTED;
}

/**
 * Outcome cho mot luot nhan dien.
 * ALREADY_RECORDED khong nam trong bang ty le vi no khong phai ket qua cua model —
 * no xay ra khi SV duoc nhan dung nhung da co ban ghi trong buoi (BR-05).
 * Vi the che do RANDOM van cham toi duoc no mot cach tu nhien.
 */
export function resolveOutcome(scenario: RecognitionScenario): RecognizeOutcome {
  return scenario === SCENARIO_RANDOM ? drawRandomOutcome() : scenario;
}
