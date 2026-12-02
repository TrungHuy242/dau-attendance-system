import { LIVENESS_MODE } from '@/shared/constants/attendance';
import { ATTENDANCE_SOURCE, ATTENDANCE_STATUS, SESSION_STATUS } from '@/shared/constants/attendance';
import type { Session } from '@/shared/schemas';
import { attendanceRecords } from './attendance';
import { EVENT_SEEDS, mocCua, registrantIdsOf } from './events';
import { addMinutes } from './time';
import type { EventRecord, RegistrationRecord } from './types';
import { userById } from './users';

export const eventRecords: EventRecord[] = EVENT_SEEDS.map((e) => {
  const moc = mocCua(e);
  return {
    id: e.id,
    code: e.code,
    name: e.name,
    description: e.description,
    startsAt: moc.startsAt,
    endsAt: moc.endsAt,
    venueName: e.venueName,
    venueType: e.venueType,
    capacity: e.capacity,
    registrationDeadline: moc.registrationDeadline,
    audience: e.audience,
    publishedAt: moc.publishedAt,
    organizerId: e.organizerId,
    organizerName: userById.get(e.organizerId)!.fullName,
    createdAt: moc.createdAt,
    hasGifts: e.id === 'ev-01',
    giftQuantity: e.id === 'ev-01' ? 20 : null,
  };
});

/** Dang ky truoc han, moi nguoi cach nhau vai phut — thu tu on dinh qua moi lan nap. */
export const registrationRecords: RegistrationRecord[] = EVENT_SEEDS.flatMap((e) =>
  registrantIdsOf(e).map((participantId, i) => {
    const isConsentEv01 = e.id === 'ev-01' && (i === 0 || i === 44 || i === 45);
    return {
      id: `reg-${e.id.slice(3)}-${String(i + 1).padStart(3, '0')}`,
      eventId: e.id,
      participantId,
      registeredAt: addMinutes(mocCua(e).registrationDeadline, -24 * 60 - i * 7),
      contactConsent: isConsentEv01,
      contactConsentedAt: isConsentEv01 ? addMinutes(mocCua(e).registrationDeadline, -24 * 60 - i * 7) : null,
    };
  }),
);

/**
 * Phien check-in dung tu seed, `stats` TINH RA tu ban ghi chu khong go tay — go tay la
 * cach chac chan nhat de so lieu tren man hinh lech voi bang.
 */
export const sessions: Session[] = EVENT_SEEDS.flatMap((e) => {
  if (!e.session) return [];
  const moc = mocCua(e);
  const rows = attendanceRecords.filter((r) => r.sessionId === e.session!.id);
  const daDong = e.session.status !== SESSION_STATUS.OPEN;
  return [
    {
      id: e.session.id,
      eventId: e.id,
      eventCode: e.code,
      eventName: e.name,
      organizerId: e.organizerId,
      organizerName: userById.get(e.organizerId)!.fullName,
      status: e.session.status,
      openedAt: addMinutes(moc.startsAt, -10),
      closedAt: daDong ? moc.endsAt : null,
      confirmedAt: e.session.status === SESSION_STATUS.CONFIRMED ? addMinutes(moc.endsAt, 15) : null,
      stats: {
        total: rows.length,
        present: rows.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length,
        absent: rows.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length,
        byFace: rows.filter((r) => r.source === ATTENDANCE_SOURCE.FACE).length,
        byManual: rows.filter((r) => r.source === ATTENDANCE_SOURCE.MANUAL).length,
        inside: rows.filter((r) => r.status === 'PRESENT' && r.inside).length,
        checkedOut: rows.filter((r) => r.status === 'PRESENT' && !r.inside).length,
      },
      livenessModeIn: LIVENESS_MODE.ACTION,
      livenessModeOut: LIVENESS_MODE.ACTION,
      // Phien seed co san luot ra / vao (e2e ra-vao, tram, bao cao) -> bat. Phien MO MOI theo mac dinh that: chi check-in.
      checkoutEnabled: true,
    },
  ];
});
