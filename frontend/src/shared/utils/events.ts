import { CHECKIN_OPEN_BEFORE_MINUTES, EVENT_STATUS, type EventStatus } from '@/shared/constants/events';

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
  if (nowMs < Date.parse(e.startsAt)) return EVENT_STATUS.REGISTRATION_OPEN;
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

/** BR-06 — email thuoc ten mien noi bo (khong phan biet hoa thuong, dung duoi `@domain`). */
export const isInternalEmail = (email: string, domain: string) =>
  email.trim().toLowerCase().endsWith(`@${domain.toLowerCase()}`);
