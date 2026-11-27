import { MOVEMENT_DIRECTION, type MovementDirection } from '@/shared/constants/attendance';
import {
  RECOGNIZE_OUTCOME,
  type ChallengeType,
  type RecognizeOutcome,
} from '@/shared/constants/recognition';
import type { RecognizeResponse } from '@/shared/schemas';

/**
 * May trang thai cua vong nhan dien MH-23.
 *
 * REDUCER THUAN: khong React, khong camera, khong dong ho. Thoi gian di vao qua
 * truong `at` cua moi su kien, nen test dieu khien duoc tung mili giay.
 *
 * Reducer quyet dinh CO DUOC gui khung hinh hay khong (`canSendFrame`). Lop vong
 * lap (recognitionClient, Dot 2) chi hoi va lam theo — khong tu quyet.
 */

export const PHASE = {
  PAUSED: 'PAUSED',
  SCANNING: 'SCANNING',
  CHALLENGE: 'CHALLENGE',
  FEEDBACK: 'FEEDBACK',
  SUCCESS: 'SUCCESS',
  LOCKED: 'LOCKED',
} as const;
export type Phase = (typeof PHASE)[keyof typeof PHASE];

export const PAUSE_REASON = {
  /** Vua mo man hinh, camera chua san sang. */
  INITIAL: 'INITIAL',
  USER: 'USER',
  /** Tab bi an — hien lai thi nguoi quan ly phai bam Tiep tuc, KHONG tu chay lai. */
  HIDDEN: 'HIDDEN',
  CAMERA: 'CAMERA',
  /** Mo modal diem danh thu cong — tu tam dung (muc 10). */
  MANUAL: 'MANUAL',
} as const;
export type PauseReason = (typeof PAUSE_REASON)[keyof typeof PAUSE_REASON];

/** Muc 4 + muc 5 luat 3 — SUCCESS dung 3 giay, KHONG gui khung nao trong luc do. */
export const SUCCESS_LOCK_MS = 3000;
/** CLAUDE.md muc 7 — tran 3 lan/giay. Tran tren, khong phai nhip co dinh. */
export const MIN_FRAME_INTERVAL_MS = Math.ceil(1000 / 3);
/**
 * Bu lech dong ho khi tu het gio thu thach o phia client. May chu la noi quyet
 * dinh; client chi tu bo cuoc khi da qua han ma may chu van chua tra loi.
 */
export const CHALLENGE_GRACE_MS = 1000;

export type FeedbackOutcome =
  | typeof RECOGNIZE_OUTCOME.NO_FACE
  | typeof RECOGNIZE_OUTCOME.MULTIPLE_FACES
  | typeof RECOGNIZE_OUTCOME.LOW_CONFIDENCE
  | typeof RECOGNIZE_OUTCOME.ALREADY_RECORDED
  | typeof RECOGNIZE_OUTCOME.LIVENESS_FAILED
  | typeof RECOGNIZE_OUTCOME.NEEDS_VERIFICATION
  | typeof RECOGNIZE_OUTCOME.ALREADY_CHECKED_OUT
  | typeof RECOGNIZE_OUTCOME.NOT_CHECKED_IN;

/**
 * Thoi gian GIU mot phan hoi tren banner du nguoi tham gia kip doc.
 * NO_FACE = 0: khong ai dung truoc may la binh thuong (muc 4), khong giu gi ca.
 */
export const FEEDBACK_HOLD_MS: Record<FeedbackOutcome, number> = {
  NO_FACE: 0,
  MULTIPLE_FACES: 1500,
  /**
   * Tu 01/11/2026 (B4) nguoi CHUA dang ky cung nhan LOW_CONFIDENCE ("chua nhan ra — chua dang ky thi gap ban to
   * chuc"): giu du lau de doc het cau, nhu NOT_REGISTERED truoc day.
   */
  LOW_CONFIDENCE: 2500,
  LIVENESS_FAILED: 2000,
  ALREADY_RECORDED: 2500,
  /**
   * BR-36 — "Chao {ho ten} — vui long xuat trinh giay to": mot nguoi cu the, giu toi thieu 3 giay
   * nhu luot thanh cong (CLAUDE.md muc 8). KHONG khoa vong nhan dien: nguoi ke tiep van check-in.
   */
  NEEDS_VERIFICATION: SUCCESS_LOCK_MS,
  /** Tram RA (docs/09 BR-61) — trung tinh nhu ALREADY_RECORDED, giu du lau de doc. */
  ALREADY_CHECKED_OUT: 2500,
  NOT_CHECKED_IN: 2500,
};

/**
 * Loai luot "thanh cong" (khoa 3 giay, vao "5 luot gan nhat"): check-in lan dau, check-out,
 * vao lai sau khi da ra (docs/09). Banner va dai luot gan nhat doc loai nay de hien dung chu.
 */
export const SUCCESS_KIND = {
  IN: 'IN',
  OUT: 'OUT',
  REENTER: 'REENTER',
} as const;
export type SuccessKind = (typeof SUCCESS_KIND)[keyof typeof SUCCESS_KIND];

const LOAI_THANH_CONG: Partial<Record<RecognizeOutcome, SuccessKind>> = {
  [RECOGNIZE_OUTCOME.ACCEPTED]: SUCCESS_KIND.IN,
  [RECOGNIZE_OUTCOME.CHECKED_OUT]: SUCCESS_KIND.OUT,
  [RECOGNIZE_OUTCOME.REENTERED]: SUCCESS_KIND.REENTER,
};

/** "5 luot gan nhat" — luon hien, khong tu mat (CLAUDE.md muc 8). */
export const RECENT_LIMIT = 5;

/**
 * Mat mang — KHONG ban banner loi moi khung: 1-2 lan loi lien tiep
 * la im lang. Tu lan thu 3 moi hien "Mat ket noi, dang thu lai" va gian nhip
 * 1s -> 2s -> 4s, tran 8s. Co mot phan hoi hop le la ve nhip thuong ngay.
 */
export const LOI_TRUOC_KHI_BAO = 3;
export const GIAN_NHIP_DAU_MS = 1000;
export const GIAN_NHIP_TRAN_MS = 8000;

/** Thoi gian cho sau `soLoi` lan loi mang lien tiep. Duoi nguong thi 0 (nhip thuong). */
export function backoffMs(soLoi: number): number {
  if (soLoi < LOI_TRUOC_KHI_BAO) return 0;
  return Math.min(GIAN_NHIP_DAU_MS * 2 ** (soLoi - LOI_TRUOC_KHI_BAO), GIAN_NHIP_TRAN_MS);
}

export interface RecentEntry {
  fullName: string;
  organization: string;
  at: number;
  kind: SuccessKind;
}

export interface MachineState {
  phase: Phase;
  /**
   * Huong cua TRAM nay (docs/09 muc 3): VAO hay RA. Day la TRANG THAI MAY (CLAUDE.md muc 8), gui
   * kem moi khung hinh. Doi huong giua chung thi bo thu thach / phan hoi dang hien.
   */
  direction: MovementDirection;
  pauseReason: PauseReason | null;
  /** MOT request tai mot thoi diem. */
  inFlight: boolean;
  lastSentAt: number | null;
  challenge: {
    challengeId: string;
    type: ChallengeType;
    deadline: number;
    fullName: string;
    organization: string;
  } | null;
  feedback: {
    outcome: FeedbackOutcome;
    until: number;
    /**
     * ALREADY_RECORDED: "{ho ten} da check-in luc HH:mm". ALREADY_CHECKED_OUT: "{ho ten} da check-out
     * luc HH:mm". NEEDS_VERIFICATION: "Chao {ho ten}".
     */
    fullName: string | null;
    /** Moc gio hien tren banner: gio check-in (ALREADY_RECORDED) hoac gio ra cuoi (ALREADY_CHECKED_OUT). */
    recordedAt: string | null;
  } | null;
  success: { fullName: string; organization: string; until: number; kind: SuccessKind } | null;
  recent: RecentEntry[];
  /** So lan LOI MANG lien tiep. Ve 0 khi co mot phan hoi hop le. */
  consecutiveErrors: number;
  /** Chua duoc gui lai truoc moc nay (gian nhip). null = nhip thuong. */
  retryAt: number | null;
}

export type MachineEvent =
  | { type: 'RESUME'; at: number }
  | { type: 'PAUSE'; reason: PauseReason; at: number }
  | { type: 'FRAME_SENT'; at: number }
  | { type: 'RESPONSE'; response: RecognizeResponse; at: number }
  /**
   * NETWORK: khong co phan hoi, het gio, 5xx — tinh vao gian nhip.
   * REJECTED: may chu tu choi (4xx, vd. ma thu thach het hieu luc) — KHONG phai mat
   * mang nen khong gian nhip, nhung phai bo thu thach: gui lai dung ma do se bi tu
   * choi mai cho toi khi het gio.
   */
  | { type: 'REQUEST_FAILED'; at: number; reason: 'NETWORK' | 'REJECTED' }
  | { type: 'SESSION_CLOSED'; at: number }
  | { type: 'SET_DIRECTION'; direction: MovementDirection; at: number }
  | { type: 'TICK'; at: number };

export function createInitialState(direction: MovementDirection = MOVEMENT_DIRECTION.IN): MachineState {
  return {
    phase: PHASE.PAUSED,
    direction,
    pauseReason: PAUSE_REASON.INITIAL,
    inFlight: false,
    lastSentAt: null,
    challenge: null,
    feedback: null,
    success: null,
    recent: [],
    consecutiveErrors: 0,
    retryAt: null,
  };
}

/** Pha nao duoc gui khung hinh. SUCCESS KHONG co mat o day — do chinh la khoa 3 giay. */
const PHA_DUOC_GUI: ReadonlySet<Phase> = new Set([PHASE.SCANNING, PHASE.FEEDBACK, PHASE.CHALLENGE]);

/**
 * Co duoc gui mot khung hinh LUC NAY khong. Khung den luc `false` thi BO, khong
 * xep hang (CLAUDE.md muc 7).
 */
export function canSendFrame(state: MachineState, now: number): boolean {
  if (!PHA_DUOC_GUI.has(state.phase)) return false;
  if (state.inFlight) return false;
  if (state.lastSentAt !== null && now - state.lastSentAt < MIN_FRAME_INTERVAL_MS) return false;
  // Dang gian nhip vi mat mang.
  if (state.retryAt !== null && now < state.retryAt) return false;
  return true;
}

/** Hien "Mat ket noi, dang thu lai" — tu lan loi mang thu 3 lien tiep. */
export function isConnectionLost(state: MachineState): boolean {
  return state.consecutiveErrors >= LOI_TRUOC_KHI_BAO;
}

/**
 * Than request cho khung ke tiep: co `challengeId` khi dang trong thu thach; co `direction` khi tram
 * la tram RA. Tram VAO KHONG gui `direction` (may chu mac dinh VAO) — man gui khuon mat MH-31 dung
 * chung vong lap nen than request cua no giu nguyen nhu cu.
 */
export function nextRequest(state: MachineState): { challengeId?: string; direction?: MovementDirection } {
  const huong = state.direction === MOVEMENT_DIRECTION.OUT ? { direction: state.direction } : {};
  return state.phase === PHASE.CHALLENGE && state.challenge
    ? { challengeId: state.challenge.challengeId, ...huong }
    : huong;
}

const LA_PHAN_HOI = new Set<RecognizeOutcome>([
  RECOGNIZE_OUTCOME.NO_FACE,
  RECOGNIZE_OUTCOME.MULTIPLE_FACES,
  RECOGNIZE_OUTCOME.LOW_CONFIDENCE,
  RECOGNIZE_OUTCOME.ALREADY_RECORDED,
  RECOGNIZE_OUTCOME.LIVENESS_FAILED,
  RECOGNIZE_OUTCOME.NEEDS_VERIFICATION,
  RECOGNIZE_OUTCOME.ALREADY_CHECKED_OUT,
  RECOGNIZE_OUTCOME.NOT_CHECKED_IN,
]);

/** Luot thanh cong -> muc "5 luot gan nhat"; null neu khong phai luot thanh cong. */
function mucGanNhat(r: RecognizeResponse, at: number): RecentEntry | null {
  const kind = LOAI_THANH_CONG[r.outcome];
  if (!kind || !r.participant) return null;
  return { fullName: r.participant.fullName, organization: r.participant.organization, at, kind };
}

function veScanning(s: MachineState): MachineState {
  return { ...s, phase: PHASE.SCANNING, challenge: null, feedback: null, success: null };
}

function veFeedback(s: MachineState, r: RecognizeResponse, at: number): MachineState {
  const outcome = r.outcome as FeedbackOutcome;
  return {
    ...s,
    phase: PHASE.FEEDBACK,
    challenge: null,
    success: null,
    feedback: {
      outcome,
      until: at + FEEDBACK_HOLD_MS[outcome],
      fullName:
        outcome === RECOGNIZE_OUTCOME.ALREADY_RECORDED ||
        outcome === RECOGNIZE_OUTCOME.NEEDS_VERIFICATION ||
        outcome === RECOGNIZE_OUTCOME.ALREADY_CHECKED_OUT
          ? (r.participant?.fullName ?? null)
          : null,
      recordedAt:
        outcome === RECOGNIZE_OUTCOME.ALREADY_RECORDED
          ? (r.record?.recordedAt ?? null)
          : outcome === RECOGNIZE_OUTCOME.ALREADY_CHECKED_OUT
            ? (r.record?.lastOutAt ?? null)
            : null,
    },
  };
}

/** Xu ly phan hoi may chu. Chi goi khi pha dang "song" (khong PAUSED/LOCKED). */
function nhanPhanHoi(s: MachineState, r: RecognizeResponse, at: number): MachineState {
  const muc = mucGanNhat(r, at);
  if (muc) {
    return {
      ...s,
      phase: PHASE.SUCCESS,
      challenge: null,
      feedback: null,
      success: { fullName: muc.fullName, organization: muc.organization, until: at + SUCCESS_LOCK_MS, kind: muc.kind },
      recent: [muc, ...s.recent].slice(0, RECENT_LIMIT),
    };
  }

  if (r.outcome === RECOGNIZE_OUTCOME.CHALLENGE_PENDING && r.challenge) {
    return {
      ...s,
      phase: PHASE.CHALLENGE,
      feedback: null,
      success: null,
      challenge: {
        challengeId: r.challenge.challengeId,
        type: r.challenge.type,
        deadline: Date.parse(r.challenge.expiresAt),
        fullName: r.challenge.candidate.fullName,
        organization: r.challenge.candidate.organization,
      },
    };
  }

  if (LA_PHAN_HOI.has(r.outcome)) {
    /**
     * Dang giu mot phan hoi can doc (vd. LOW_CONFIDENCE) thi mot NO_FACE ngay sau
     * do KHONG duoc xoa no — nguoi vua bi tu choi buoc ra khoi khung la chuyen
     * binh thuong, va ho van can doc duoc cau "gap ban to chuc".
     */
    if (
      r.outcome === RECOGNIZE_OUTCOME.NO_FACE &&
      s.phase === PHASE.FEEDBACK &&
      s.feedback !== null &&
      at < s.feedback.until
    ) {
      return s;
    }
    return veFeedback(s, r, at);
  }

  return s;
}

export function recognitionReducer(s: MachineState, e: MachineEvent): MachineState {
  // LOCKED la diem cuoi: phien khong con OPEN thi khong gi keo no ra duoc.
  if (s.phase === PHASE.LOCKED) {
    return e.type === 'RESPONSE' || e.type === 'REQUEST_FAILED' ? { ...s, inFlight: false } : s;
  }


  switch (e.type) {
    case 'SESSION_CLOSED':
      return { ...s, phase: PHASE.LOCKED, pauseReason: null, inFlight: false, challenge: null, feedback: null, success: null };

    case 'PAUSE':
      /**
       * `inFlight` GIU NGUYEN. Tam dung KHONG huy request dang bay: may chu co the
       * da ghi nhan, va phan hoi ve muon van phai vao "5 luot gan nhat" va vao bang.
       * Dat lai `inFlight = false` o day thi nguoi quan ly bam Tiep tuc ngay la reducer cho gui
       * request thu hai trong khi request cu con bay — vo luat mot-request-mot-luc.
       */
      return { ...s, phase: PHASE.PAUSED, pauseReason: e.reason, challenge: null, feedback: null, success: null };

    case 'RESUME':
      return s.phase === PHASE.PAUSED ? { ...veScanning(s), pauseReason: null } : s;

    case 'SET_DIRECTION':
      if (e.direction === s.direction) return s;
      // Thu thach / phan hoi dang hien la cua huong cu: bo, quet lai. Dang tam dung thi giu tam dung.
      // SUCCESS cung bo khoa 3 giay: nguoi vua check-in KHONG con dung o tram nay sau khi doi huong.
      return s.phase === PHASE.PAUSED ? { ...s, direction: e.direction } : { ...veScanning(s), direction: e.direction };

    case 'FRAME_SENT':
      // Lop chan thu hai cua "mot request tai mot thoi diem": khung khong hop le thi bo qua.
      if (!canSendFrame(s, e.at)) return s;
      return { ...s, inFlight: true, lastSentAt: e.at };

    case 'REQUEST_FAILED': {
      if (e.reason === 'REJECTED') {
        // Khong phai mat mang: khong dem, khong gian nhip. Bo thu thach neu dang co.
        return s.phase === PHASE.CHALLENGE
          ? { ...s, inFlight: false, phase: PHASE.SCANNING, challenge: null }
          : { ...s, inFlight: false };
      }
      const soLoi = s.consecutiveErrors + 1;
      const cho = backoffMs(soLoi);
      return { ...s, inFlight: false, consecutiveErrors: soLoi, retryAt: cho > 0 ? e.at + cho : null };
    }

    case 'RESPONSE': {
      // Co phan hoi hop le = mang da ve: ve nhip thuong NGAY.
      const daNhan = { ...s, inFlight: false, consecutiveErrors: 0, retryAt: null };
      if (s.phase === PHASE.PAUSED) {
        // Ket qua ve muon sau khi da tam dung. Ghi nhan la su that da xay ra o may chu:
        // dua vao "5 luot gan nhat", nhung KHONG doi pha.
        const muc = mucGanNhat(e.response, e.at);
        return muc ? { ...daNhan, recent: [muc, ...s.recent].slice(0, RECENT_LIMIT) } : daNhan;
      }
      // SUCCESS khong gui gi nen khong the co phan hoi hop le; bo qua cho chac.
      if (s.phase === PHASE.SUCCESS) return daNhan;
      return nhanPhanHoi(daNhan, e.response, e.at);
    }

    case 'TICK':
      if (s.phase === PHASE.SUCCESS && s.success && e.at >= s.success.until) return veScanning(s);
      if (s.phase === PHASE.FEEDBACK && s.feedback && e.at >= s.feedback.until) return veScanning(s);
      if (s.phase === PHASE.CHALLENGE && s.challenge && e.at >= s.challenge.deadline + CHALLENGE_GRACE_MS) {
        // Het gio ma may chu chua tra loi: tu bo thu thach, bao that bai.
        return {
          ...s,
          phase: PHASE.FEEDBACK,
          challenge: null,
          feedback: {
            outcome: RECOGNIZE_OUTCOME.LIVENESS_FAILED,
            until: e.at + FEEDBACK_HOLD_MS.LIVENESS_FAILED,
            fullName: null,
            recordedAt: null,
          },
        };
      }
      return s;
  }
}
