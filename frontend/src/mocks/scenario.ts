import { CHALLENGE_TTL_MS } from '@/shared/constants/recognition';
import type { Rect } from '@/shared/utils/camera';

/**
 * Bo chuyen kich ban nhan dien — CHI CO O MOI TRUONG DEV (man check-in MH-23 can thu du cac ket qua khi chua co model AI).
 * Chua co model AI nao, nen mock cho phep ep ket qua. Luu localStorage de giu qua F5.
 *
 * TACH HAI VIEC, co chu dich:
 * - Kich ban quyet dinh "MO HINH NHIN THAY GI" (mot khuon mat khop nguoi X, hai
 *   khuon mat, nguoi khac dung vao giua thu thach...).
 * - Handler quyet dinh "MAY CHU LAM GI VOI CAI NHIN THAY DO" (tao thu thach, kiem
 *   danh tinh lien tuc, ghi ban ghi...).
 * Neu kich ban ep thang outcome thi kiem nguoc "bo kiem danh tinh lien tuc" se
 * khong co nghia: handler khong con quyet dinh gi de ma bo.
 */
export const RECOGNITION_SCENARIO = {
  RANDOM: 'RANDOM',
  /** CHALLENGE_PENDING -> ACCEPTED: luong day du. */
  CHAIN_ACCEPT: 'CHAIN_ACCEPT',
  /** CHALLENGE_PENDING -> nguoi khac dung vao chop mat -> LIVENESS_FAILED. */
  CHAIN_IMPOSTOR: 'CHAIN_IMPOSTOR',
  /** CHALLENGE_PENDING -> het gio -> LIVENESS_FAILED. */
  CHAIN_TIMEOUT: 'CHAIN_TIMEOUT',
  ALREADY_RECORDED: 'ALREADY_RECORDED',
  NO_FACE: 'NO_FACE',
  MULTIPLE_FACES: 'MULTIPLE_FACES',
  LOW_CONFIDENCE: 'LOW_CONFIDENCE',
  /** Nguoi CHUA dang ky dung truoc camera — B4: chi so trong danh sach, nen ra LOW_CONFIDENCE. */
  UNREGISTERED: 'UNREGISTERED',
  /** Mot khuon mat khop nguoi da dang ky nhung LECH TAM — luat 2 loai truoc khi so khop. */
  OFF_CENTER: 'OFF_CENTER',
  /**
   * BR-36 — nguoi dung truoc camera co ho so CHO XAC MINH: thu thach -> NEEDS_VERIFICATION.
   * Kich ban chi chon "ai dung truoc camera"; viec khong ghi ban ghi la handler quyet.
   */
  CHAIN_VERIFY: 'CHAIN_VERIFY',
} as const;

export type RecognitionScenario = (typeof RECOGNITION_SCENARIO)[keyof typeof RECOGNITION_SCENARIO];

/** Giu ten cu cho test va widget dang dung. */
export const SCENARIO_RANDOM = RECOGNITION_SCENARIO.RANDOM;

const STORAGE_KEY = 'dau.mock.recognitionScenario';

/** Pha 1 — mo hinh nhin thay gi trong khung hinh. */
export const PERCEPTION = {
  /** Mot khuon mat, khop mot nguoi DA DANG KY su kien. */
  MATCH: 'MATCH',
  /** Mot khuon mat, do tuong dong khong du. */
  LOW: 'LOW',
  /** Khong co khuon mat nao (sau khi loai mat nho / lech tam — luat 2). */
  NONE: 'NONE',
  /** Nhieu hon mot khuon mat — luat 1. */
  MULTIPLE: 'MULTIPLE',
  /** Mot khuon mat, khop mot nguoi KHONG dang ky su kien nay. */
  UNREGISTERED: 'UNREGISTERED',
} as const;

export type Perception = (typeof PERCEPTION)[keyof typeof PERCEPTION];

/**
 * Ty le cua che do RANDOM o pha 1. De xuat 24/09/2026, CHO DUYET.
 *
 * Giu hinh dang 70/10/10/5/5 cu, chi doi mot o: 5% LIVENESS_FAILED
 * cua pha 1 chuyen thanh MULTIPLE_FACES — vi voi hai pha (BR-13), liveness chi
 * con xay ra O PHA 2, trong thu thach. Ty le truot liveness nam o
 * `CHALLENGE_DISTRIBUTION` ben duoi.
 */
export const RANDOM_DISTRIBUTION: ReadonlyArray<{ perception: Perception; weight: number }> = [
  { perception: PERCEPTION.MATCH, weight: 70 },
  { perception: PERCEPTION.LOW, weight: 10 },
  { perception: PERCEPTION.NONE, weight: 10 },
  { perception: PERCEPTION.MULTIPLE, weight: 5 },
  { perception: PERCEPTION.UNREGISTERED, weight: 5 },
];

/** Pha 2 — trong thu thach, mo hinh nhin thay gi. */
export const CHALLENGE_PERCEPTION = {
  /** Van la ung vien ban dau, DA lam dung thu thach. */
  SAME_DONE: 'SAME_DONE',
  /** Van la ung vien ban dau, CHUA lam thu thach (khung truoc luc chop mat). */
  SAME_WAITING: 'SAME_WAITING',
  /** Khuon mat KHONG con la ung vien ban dau. */
  OTHER_PERSON: 'OTHER_PERSON',
} as const;

export type ChallengePerception = (typeof CHALLENGE_PERCEPTION)[keyof typeof CHALLENGE_PERCEPTION];

/** Ty le pha 2 cua che do RANDOM. De xuat, CHO DUYET cung luc voi bang tren. */
export const CHALLENGE_DISTRIBUTION: ReadonlyArray<{ perception: ChallengePerception; weight: number }> = [
  { perception: CHALLENGE_PERCEPTION.SAME_DONE, weight: 85 },
  { perception: CHALLENGE_PERCEPTION.SAME_WAITING, weight: 10 },
  { perception: CHALLENGE_PERCEPTION.OTHER_PERSON, weight: 5 },
];

export const SCENARIO_OPTIONS: ReadonlyArray<{ value: RecognitionScenario; label: string }> = [
  { value: 'RANDOM', label: 'Ngẫu nhiên (70/10/10/5/5, qua thử thách)' },
  { value: 'CHAIN_ACCEPT', label: 'Chuỗi: thử thách → Đã ghi nhận' },
  { value: 'CHAIN_IMPOSTOR', label: 'Chuỗi: thử thách → đổi người → Thất bại' },
  { value: 'CHAIN_TIMEOUT', label: 'Chuỗi: thử thách → hết giờ' },
  { value: 'ALREADY_RECORDED', label: 'Ép: Đã check-in trước đó' },
  { value: 'NO_FACE', label: 'Ép: Không thấy khuôn mặt' },
  { value: 'MULTIPLE_FACES', label: 'Ép: Nhiều khuôn mặt' },
  { value: 'LOW_CONFIDENCE', label: 'Ép: Độ tương đồng thấp' },
  { value: 'UNREGISTERED', label: 'Ép: Người chưa đăng ký (→ chưa nhận ra)' },
  { value: 'OFF_CENTER', label: 'Ép: Mặt đứng lệch khỏi khung' },
  { value: 'CHAIN_VERIFY', label: 'Chuỗi: hồ sơ chờ xác minh → thử thách → Chờ xác minh giấy tờ' },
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

function rutTheoTrongSo<T>(bang: ReadonlyArray<{ weight: number } & T>): T {
  const tong = bang.reduce((t, d) => t + d.weight, 0);
  let tung = Math.random() * tong;
  for (const dong of bang) {
    tung -= dong.weight;
    if (tung <= 0) return dong;
  }
  return bang[0]!;
}

/** Rut mot "cai nhin thay" pha 1 theo ty le RANDOM_DISTRIBUTION. */
export function drawRandomPerception(): Perception {
  return rutTheoTrongSo(RANDOM_DISTRIBUTION).perception;
}

/**
 * Pha 1: mo hinh nhin thay gi. ALREADY_RECORDED va cac chuoi CHAIN_* deu la MATCH —
 * viec "da diem danh roi" hay "phai qua thu thach" la may chu quyet, khong phai model.
 */
export function perceptionForScan(scenario: RecognitionScenario): Perception {
  switch (scenario) {
    case 'NO_FACE':
      return PERCEPTION.NONE;
    case 'MULTIPLE_FACES':
      return PERCEPTION.MULTIPLE;
    case 'LOW_CONFIDENCE':
      return PERCEPTION.LOW;
    case 'UNREGISTERED':
      return PERCEPTION.UNREGISTERED;
    case 'RANDOM':
      return drawRandomPerception();
    default:
      return PERCEPTION.MATCH;
  }
}

/**
 * Vi tri khuon mat LON NHAT trong khung (chuan hoa 0..1). Mock khong co anh that,
 * nen "vi tri" do kich ban quyet: binh thuong o giua, OFF_CENTER dat sat mep trai.
 * Handler loc bang `isFaceInZone(hop, CENTER_ZONE)` — CUNG hang so FE dung de ve.
 */
export function faceBoxForScan(scenario: RecognitionScenario): Rect {
  return scenario === 'OFF_CENTER'
    ? { x: 0.02, y: 0.35, width: 0.12, height: 0.18 }
    : { x: 0.42, y: 0.3, width: 0.16, height: 0.24 };
}

/** Pha 2: trong thu thach, mo hinh nhin thay gi. */
export function perceptionForChallenge(scenario: RecognitionScenario): ChallengePerception {
  if (scenario === 'CHAIN_IMPOSTOR') return CHALLENGE_PERCEPTION.OTHER_PERSON;
  if (scenario === 'RANDOM') return rutTheoTrongSo(CHALLENGE_DISTRIBUTION).perception;
  return CHALLENGE_PERCEPTION.SAME_DONE;
}

/**
 * Thoi han thu thach. CHAIN_TIMEOUT cho han 1ms — lan gui tiep theo (it nhat 150ms
 * sau) chac chan da qua han. May chu van kiem han THAT; kich ban chi rut ngan no.
 */
export function challengeTtlMs(scenario: RecognitionScenario): number {
  return scenario === 'CHAIN_TIMEOUT' ? 1 : CHALLENGE_TTL_MS;
}

/**
 * Kich ban GUI KHUON MAT (MH-31) — dev, ap cho CA HAI cach. Chua co model that de so trung:
 * OK = khong trung; DUPLICATE = giong ho so cua tai khoan khac -> PENDING_VERIFICATION (BR-26).
 */
export const ENROLL_SCENARIO = { OK: 'OK', DUPLICATE: 'DUPLICATE' } as const;
export type EnrollScenario = (typeof ENROLL_SCENARIO)[keyof typeof ENROLL_SCENARIO];
export const ENROLL_SCENARIO_OPTIONS: ReadonlyArray<{ value: EnrollScenario; label: string }> = [
  { value: 'OK', label: 'Gửi khuôn mặt: không trùng ai' },
  { value: 'DUPLICATE', label: 'Gửi khuôn mặt: ép trùng tài khoản khác → Chờ xác minh' },
];

const ENROLL_KEY = 'dau.mock.enrollScenario';
let currentEnroll: EnrollScenario | null = null;

export function getEnrollScenario(): EnrollScenario {
  if (currentEnroll) return currentEnroll;
  try {
    const raw = localStorage.getItem(ENROLL_KEY);
    if (raw === 'OK' || raw === 'DUPLICATE') {
      currentEnroll = raw;
      return currentEnroll;
    }
  } catch {
    /* khong co localStorage — dung mac dinh */
  }
  return ENROLL_SCENARIO.OK;
}

export function setEnrollScenario(value: EnrollScenario): void {
  currentEnroll = value;
  try {
    localStorage.setItem(ENROLL_KEY, value);
  } catch {
    /* van giu trong bo nho */
  }
}

/**
 * Kich ban CHAT LUONG ANH TAI LEN (MH-31, BR-24) — dev. Chua co model that de dem mat / do net:
 * OK = dat; con lai = may chu bao ly do cu the va KHONG luu gi.
 */
export const UPLOAD_SCENARIO = {
  OK: 'OK',
  NO_FACE: 'NO_FACE',
  MULTIPLE_FACES: 'MULTIPLE_FACES',
  BLURRY: 'BLURRY',
  TOO_SMALL: 'TOO_SMALL',
} as const;
export type UploadScenario = (typeof UPLOAD_SCENARIO)[keyof typeof UPLOAD_SCENARIO];
export const UPLOAD_SCENARIO_OPTIONS: ReadonlyArray<{ value: UploadScenario; label: string }> = [
  { value: 'OK', label: 'Ảnh tải lên: đạt' },
  { value: 'NO_FACE', label: 'Ảnh tải lên: không có khuôn mặt' },
  { value: 'MULTIPLE_FACES', label: 'Ảnh tải lên: hai khuôn mặt' },
  { value: 'BLURRY', label: 'Ảnh tải lên: mờ' },
  { value: 'TOO_SMALL', label: 'Ảnh tải lên: mặt quá nhỏ' },
];

const UPLOAD_KEY = 'dau.mock.uploadScenario';
let currentUpload: UploadScenario | null = null;

export function getUploadScenario(): UploadScenario {
  if (currentUpload) return currentUpload;
  try {
    const raw = localStorage.getItem(UPLOAD_KEY);
    if (raw && UPLOAD_SCENARIO_OPTIONS.some((o) => o.value === raw)) {
      currentUpload = raw as UploadScenario;
      return currentUpload;
    }
  } catch {
    /* khong co localStorage — dung mac dinh */
  }
  return UPLOAD_SCENARIO.OK;
}

export function setUploadScenario(value: UploadScenario): void {
  currentUpload = value;
  try {
    localStorage.setItem(UPLOAD_KEY, value);
  } catch {
    /* van giu trong bo nho */
  }
}
