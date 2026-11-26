import dayjs from 'dayjs';
import { MOVEMENT_DIRECTION } from '@/shared/constants/attendance';
import { PHASE, SUCCESS_KIND, isConnectionLost, type MachineState } from '@/shared/utils/recognitionMachine';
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
  | 'blink'
  | 'turnLeft'
  | 'turnRight'
  | 'liveness'
  | 'success'
  | 'checkedOut'
  | 'reentered'
  | 'already'
  | 'alreadyOut'
  | 'notCheckedIn'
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
  // Tram RA moi cho nguoi ra ve; tram VAO giu nguyen cau cu.
  const choDoi = m.direction === MOVEMENT_DIRECTION.OUT ? L.bannerIdleOut : L.bannerIdle;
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
    case PHASE.SUCCESS: {
      const t = m.success;
      if (!t) return view('neutral', 'idle', choDoi);
      // Ca ba la luot DA GHI NHAN (tone xanh), phan biet bang CHU + BIEU TUONG, khong chi bang mau.
      if (t.kind === SUCCESS_KIND.OUT) return view('success', 'checkedOut', L.bannerCheckedOut, t.fullName, t.organization);
      if (t.kind === SUCCESS_KIND.REENTER) return view('success', 'reentered', L.bannerReentered, t.fullName, t.organization);
      return view('success', 'success', L.bannerAccepted, t.fullName, t.organization);
    }
    case PHASE.CHALLENGE: {
      if (!m.challenge) return view('neutral', 'idle', choDoi);
      const c = m.challenge;
      if (c.type === 'BLINK') return view('main', 'blink', L.challengeBlink, c.fullName);
      if (c.type === 'TURN_LEFT') return view('main', 'turnLeft', L.challengeLeft, c.fullName);
      return view('main', 'turnRight', L.challengeRight, c.fullName);
    }
    case PHASE.FEEDBACK: {
      const f = m.feedback;
      if (!f) return view('neutral', 'idle', choDoi);
      switch (f.outcome) {
        // NO_FACE KHONG la loi — khong ai dung truoc may la binh thuong (muc 4).
        case 'NO_FACE':
          return view('neutral', 'idle', choDoi);
        case 'MULTIPLE_FACES':
          return view('warning', 'multiple', L.bannerMultiple);
        // B4 (01/11/2026): chi so trong danh sach dang ky — nguoi chua dang ky cung roi vao day, khong kem danh tinh.
        case 'LOW_CONFIDENCE':
          return view('warning', 'low', L.bannerLow);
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
        // Tram RA (docs/09 BR-61): hai ket qua TRUNG TINH, khong xanh, khong them dong vao bang.
        case 'ALREADY_CHECKED_OUT':
          return view(
            'info',
            'alreadyOut',
            L.bannerAlreadyOut(f.recordedAt ? dayjs(f.recordedAt).format('HH:mm') : '—'),
            f.fullName,
          );
        // Khong kem danh tinh: nguoi chua check-in dung o cua ra, man hinh quay ve dam dong.
        case 'NOT_CHECKED_IN':
          return view('info', 'notCheckedIn', L.bannerNotCheckedIn);
      }
      return view('neutral', 'idle', choDoi);
    }
    default:
      return view('neutral', 'idle', choDoi);
  }
}
