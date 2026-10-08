import dayjs from 'dayjs';
import { PHASE, isConnectionLost, type MachineState } from '@/shared/utils/recognitionMachine';
import { RECOGNITION_LABEL as L } from '../../constants/labels';

/**
 * Trang thai may -> noi dung banner. HAM THUAN, test bang Vitest dung tung dong
 * cua bang trang thai banner MH-23. Component chi ve, khong tu quyet cau chu hay tone.
 */

/** Tone cua banner. `info` = trung tinh (CLAUDE.md muc 8), KHONG xanh nhu thanh cong. */
export type BannerTone = 'neutral' | 'warning' | 'error' | 'main' | 'success' | 'info';

export type BannerIcon =
  | 'idle'
  | 'multiple'
  | 'low'
  | 'notRegistered'
  | 'blink'
  | 'turnLeft'
  | 'turnRight'
  | 'liveness'
  | 'success'
  | 'already'
  | 'verify'
  | 'paused'
  | 'locked'
  | 'offline';

export interface BannerView {
  tone: BannerTone;
  icon: BannerIcon;
  /** Phan chu DAM (ho ten), neu co. */
  name: string | null;
  /** Don vi (khoa, truong, co quan) — chi ACCEPTED (BR-16). */
  organization: string | null;
  text: string;
}

const view = (tone: BannerTone, icon: BannerIcon, text: string, name: string | null = null, organization: string | null = null): BannerView => ({
  tone,
  icon,
  text,
  name,
  organization,
});

export function bannerView(m: MachineState): BannerView {
  switch (m.phase) {
    case PHASE.LOCKED:
      return view('neutral', 'locked', L.bannerLocked);
    case PHASE.PAUSED:
      return view('neutral', 'paused', L.bannerPaused);
  }
  /**
   * Mat ket noi dung SAU LOCKED va PAUSED — dang tam dung thi khong gui gi, bao
   * mat mang luc do la bao dieu khong ai hoi. Dung TRUOC moi trang thai con lai:
   * dang mat mang thi ket qua cu tren banner khong con dang tin.
   */
  if (isConnectionLost(m)) return view('warning', 'offline', L.bannerOffline);

  switch (m.phase) {
    case PHASE.SUCCESS:
      return m.success
        ? view('success', 'success', L.bannerAccepted, m.success.fullName, m.success.organization)
        : view('neutral', 'idle', L.bannerIdle);
    case PHASE.CHALLENGE: {
      if (!m.challenge) return view('neutral', 'idle', L.bannerIdle);
      const c = m.challenge;
      if (c.type === 'BLINK') return view('main', 'blink', L.challengeBlink, c.fullName);
      if (c.type === 'TURN_LEFT') return view('main', 'turnLeft', L.challengeLeft, c.fullName);
      return view('main', 'turnRight', L.challengeRight, c.fullName);
    }
    case PHASE.FEEDBACK: {
      const f = m.feedback;
      if (!f) return view('neutral', 'idle', L.bannerIdle);
      switch (f.outcome) {
        // NO_FACE KHONG la loi — khong ai dung truoc may la binh thuong (muc 4).
        case 'NO_FACE':
          return view('neutral', 'idle', L.bannerIdle);
        case 'MULTIPLE_FACES':
          return view('warning', 'multiple', L.bannerMultiple);
        case 'LOW_CONFIDENCE':
          return view('warning', 'low', L.bannerLow);
        // BR-15 — KHONG noi nguoi duoc nhan ra la ai: ho khong co trong danh sach su kien.
        case 'NOT_REGISTERED':
          return view('error', 'notRegistered', L.bannerNotRegistered);
        case 'LIVENESS_FAILED':
          return view('warning', 'liveness', L.bannerLiveness);
        // BR-36 — chao dung nguoi, nho xuat trinh giay to. Tone am: "Cho xac minh" la trang thai can chu y.
        case 'NEEDS_VERIFICATION':
          return view('warning', 'verify', L.bannerNeedsVerification, f.fullName);
        case 'ALREADY_RECORDED':
          return view(
            'info',
            'already',
            L.bannerAlready(f.recordedAt ? dayjs(f.recordedAt).format('HH:mm') : '—'),
            f.fullName,
          );
      }
      return view('neutral', 'idle', L.bannerIdle);
    }
    default:
      return view('neutral', 'idle', L.bannerIdle);
  }
}
