import {
  CHECKIN_OPEN_BEFORE_MINUTES,
  EVENT_STATUS,
  REGISTRATION_STATE,
  type EventStatus,
  type RegistrationState,
} from '@/shared/constants/events';

interface MocThoiGian {
  startsAt: string;
  endsAt: string;
}

/**
 * Trang thai su kien tinh tu dong ho (docs/04 muc 5.1). CHI may chu goi ham nay —
 * FE hien `status` may chu tra ve, khong tu suy (CLAUDE.md muc 8).
 */
export function eventStatusAt(e: MocThoiGian & { publishedAt: string | null }, nowMs: number): EventStatus {
  if (!e.publishedAt) return EVENT_STATUS.DRAFT;
  if (nowMs < Date.parse(e.startsAt)) return EVENT_STATUS.PUBLISHED;
  if (nowMs < Date.parse(e.endsAt)) return EVENT_STATUS.ONGOING;
  return EVENT_STATUS.ENDED;
}

export const CHECKIN_WINDOW = {
  /** Chua toi `startsAt - 30 phut`. */
  TOO_EARLY: 'TOO_EARLY',
  OPEN: 'OPEN',
  /** Da qua `endsAt`. */
  ENDED: 'ENDED',
} as const;

export type CheckinWindowState = (typeof CHECKIN_WINDOW)[keyof typeof CHECKIN_WINDOW];

/**
 * BR-11 — khung gio check-in `[startsAt - CHECKIN_OPEN_BEFORE_MINUTES, endsAt]`.
 * May chu dung de CHAN; FE dung de khoa nut va noi ly do. Mot ham, hai noi dung —
 * khong bao gio lech nhau.
 */
export function checkinWindow(e: MocThoiGian, nowMs: number): { state: CheckinWindowState; opensAt: number } {
  const opensAt = Date.parse(e.startsAt) - CHECKIN_OPEN_BEFORE_MINUTES * 60_000;
  if (nowMs < opensAt) return { state: CHECKIN_WINDOW.TOO_EARLY, opensAt };
  if (nowMs > Date.parse(e.endsAt)) return { state: CHECKIN_WINDOW.ENDED, opensAt };
  return { state: CHECKIN_WINDOW.OPEN, opensAt };
}

/**
 * Cong bo ban nhap — may chu tu choi khi `startsAt <= bay gio` (event_service.publish_event).
 * FE dung de khoa nut "Cong bo" KEM ly do, thay vi de nguoi dung bam roi lo mat thong bao
 * 3 giay (phan hoi test tay 09/11/2026). May chu van la noi chan.
 */
export function coTheCongBo(e: { startsAt: string }, nowMs: number): boolean {
  return Date.parse(e.startsAt) > nowMs;
}

/**
 * BR-07 — tinh trang dang ky TINH RA. May chu dung de CHAN dang ky; FE dung de hien nhan va
 * khoa nut. Het han uu tien hon het cho: qua han thi co nguoi huy cung khong mo lai.
 */
export function registrationState(
  e: { status: EventStatus; capacity: number | null; registeredCount: number; registrationDeadline: string },
  nowMs: number,
): RegistrationState | null {
  if (e.status !== EVENT_STATUS.PUBLISHED && e.status !== EVENT_STATUS.ONGOING) return null;
  if (nowMs > Date.parse(e.registrationDeadline)) return REGISTRATION_STATE.DEADLINE_PASSED;
  if (e.capacity !== null && e.registeredCount >= e.capacity) return REGISTRATION_STATE.FULL;
  return REGISTRATION_STATE.OPEN;
}
