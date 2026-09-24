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
 * Toc do tra loi cua RIENG `POST /sessions/:id/recognize`.
 *
 * Cac handler khac tre 400-900ms de nhin thay trang thai cho. Recognize thi khong
 * the: vong nhan dien gui toi da 3 lan/giay, neu moi luot ngu 400-900ms thi man
 * hinh luc nao cung dang doi va khong bao gio thay ket qua nao.
 *
 * `SLOW` de thu ca DE NHAU: khung hinh moi den trong luc request truoc chua xong
 * thi phai bi BO, khong xep hang (CLAUDE.md muc 7).
 */
export const RECOGNIZE_DELAY_FAST_MS = 150;
export const RECOGNIZE_DELAY_SLOW_MS = 600;

export type RecognitionSpeed = 'FAST' | 'SLOW';

export const SPEED_OPTIONS: ReadonlyArray<{ value: RecognitionSpeed; label: string }> = [
  { value: 'FAST', label: `Nhanh (${RECOGNIZE_DELAY_FAST_MS}ms) — mac dinh` },
  { value: 'SLOW', label: `Cham (${RECOGNIZE_DELAY_SLOW_MS}ms) — thu ca de nhau` },
];

const SPEED_KEY = 'dau.mock.recognitionSpeed';
let currentSpeed: RecognitionSpeed | null = null;

export function getRecognitionSpeed(): RecognitionSpeed {
  if (currentSpeed) return currentSpeed;
  try {
    const raw = localStorage.getItem(SPEED_KEY);
    if (raw === 'FAST' || raw === 'SLOW') {
      currentSpeed = raw;
      return currentSpeed;
    }
  } catch {
    /* khong co localStorage — dung mac dinh */
  }
  return 'FAST';
}

export function setRecognitionSpeed(value: RecognitionSpeed): void {
  currentSpeed = value;
  try {
    localStorage.setItem(SPEED_KEY, value);
  } catch {
    /* khong co localStorage — van giu trong bo nho */
  }
}

export function recognizeDelayMs(): number {
  return getRecognitionSpeed() === 'SLOW' ? RECOGNIZE_DELAY_SLOW_MS : RECOGNIZE_DELAY_FAST_MS;
}

/**
 * Kich ban cho `POST /enrollment/capture` (S-29).
 *
 * Truoc day ket qua chup la NGAU NHIEN hoan toan: 25% bao trung, va co `sameClass`
 * cung tung dong xu — doc lap voi SV duoc chon. Man hinh khong the chup lai dung
 * mot trang thai, va test khong the khang dinh gi. Gio ep duoc tung ca.
 */
export const ENROLLMENT_SCENARIO = {
  RANDOM: 'RANDOM',
  PASS: 'PASS',
  LOW_QUALITY: 'LOW_QUALITY',
  DUPLICATE_SAME_CLASS: 'DUPLICATE_SAME_CLASS',
  DUPLICATE_OTHER_CLASS: 'DUPLICATE_OTHER_CLASS',
} as const;

export type EnrollmentScenario = (typeof ENROLLMENT_SCENARIO)[keyof typeof ENROLLMENT_SCENARIO];

export const ENROLLMENT_SCENARIO_OPTIONS: ReadonlyArray<{ value: EnrollmentScenario; label: string }> = [
  { value: 'RANDOM', label: 'Ngẫu nhiên' },
  { value: 'PASS', label: 'Ép: Ảnh đạt, không trùng' },
  { value: 'LOW_QUALITY', label: 'Ép: Ảnh không đạt' },
  { value: 'DUPLICATE_SAME_CLASS', label: 'Ép: Trùng SV cùng lớp' },
  { value: 'DUPLICATE_OTHER_CLASS', label: 'Ép: Trùng SV lớp khác' },
];

const ENROLLMENT_KEY = 'dau.mock.enrollmentScenario';
let currentEnrollment: EnrollmentScenario | null = null;

export function getEnrollmentScenario(): EnrollmentScenario {
  if (currentEnrollment) return currentEnrollment;
  try {
    const raw = localStorage.getItem(ENROLLMENT_KEY);
    if (raw && ENROLLMENT_SCENARIO_OPTIONS.some((o) => o.value === raw)) {
      currentEnrollment = raw as EnrollmentScenario;
      return currentEnrollment;
    }
  } catch {
    /* khong co localStorage — dung mac dinh */
  }
  return ENROLLMENT_SCENARIO.RANDOM;
}

export function setEnrollmentScenario(value: EnrollmentScenario): void {
  currentEnrollment = value;
  try {
    localStorage.setItem(ENROLLMENT_KEY, value);
  } catch {
    /* khong co localStorage — van giu trong bo nho */
  }
}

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
