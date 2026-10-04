import { SESSION_STATUS } from '@/shared/constants/attendance';
import { EVENT_STATUS } from '@/shared/constants/events';
import type { Event } from '@/shared/schemas';
import { checkinWindow, eventStatusAt, CHECKIN_WINDOW } from '@/shared/utils/events';
import type { EventRecord } from './data';
import { db, findEvent, registrationsOf, sessionOfEvent } from './db';

const bayGio = () => new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');

/**
 * docs/04 muc 5.2 — toi `endsAt` ma phien con OPEN thi may chu tu chuyen CLOSED: ngoai
 * khung gio thi khong duoc check-in nua, de phien "mo" la noi doi ve trang thai.
 * Goi o moi cho doc phien (lazy), khong can tac vu nen.
 */
export function tuDongDongPhien(sessionId: string): void {
  const s = db.sessions.find((x) => x.id === sessionId);
  if (!s || s.status !== SESSION_STATUS.OPEN) return;
  const e = findEvent(s.eventId);
  if (!e) return;
  if (checkinWindow(e, Date.now()).state === CHECKIN_WINDOW.ENDED) {
    s.status = SESSION_STATUS.CLOSED;
    s.closedAt = e.endsAt;
  }
}

/** Su kien nhu may chu TRA VE: trang thai, so dang ky, tom tat phien tinh luc doc. */
export function suKienRa(e: EventRecord): Event {
  const phien = sessionOfEvent(e.id);
  if (phien) tuDongDongPhien(phien.id);
  return {
    ...e,
    status: eventStatusAt(e, Date.now()),
    registeredCount: registrationsOf(e.id).length,
    checkinSession: phien ? { id: phien.id, status: phien.status } : null,
  };
}

/** Su kien da cong bo (khong phai ban nhap). */
export const daCongBo = (e: EventRecord) => eventStatusAt(e, Date.now()) !== EVENT_STATUS.DRAFT;

export { bayGio };
