import { EVENT_AUDIENCE, INTERNAL_EMAIL_DOMAIN, REGISTRATION_STATE } from '@/shared/constants/events';
import { ROLE } from '@/shared/constants/roles';
import type { Event, User } from '@/shared/schemas';
import { isInternalEmail, registrationState } from '@/shared/utils/events';
import { hasRole } from '@/shared/utils/roles';
import { PUBLIC_DETAIL_LABEL as L } from '../constants/labels';

/**
 * Ly do KHONG dang ky duoc, bang chu — hoac null neu dang ky duoc. Chi la giao dien: may chu
 * chan lai dung nhung dieu nay (BR-06, BR-07). Nguoi chua dang nhap khong bi chan o day: bam
 * Dang ky se mo bieu mau dang ky qua link (MH-08). Dung chung cho MH-06 va MH-08.
 */
export function lyDoKhoa(event: Event, user: User | null, now: number): { text: string; verify?: boolean } | null {
  const tt = registrationState(event, now);
  if (tt === null) return { text: L.lockedEnded };
  if (tt === REGISTRATION_STATE.DEADLINE_PASSED) return { text: L.lockedDeadline };
  if (user && !hasRole(user, ROLE.PARTICIPANT)) return { text: L.lockedAdmin };
  if (user && event.audience === EVENT_AUDIENCE.INTERNAL) {
    if (!isInternalEmail(user.email, INTERNAL_EMAIL_DOMAIN)) return { text: L.lockedDomain(INTERNAL_EMAIL_DOMAIN) };
    if (!user.emailVerified) return { text: L.lockedUnverified, verify: true };
  }
  if (tt === REGISTRATION_STATE.FULL) return { text: L.lockedFull };
  return null;
}
