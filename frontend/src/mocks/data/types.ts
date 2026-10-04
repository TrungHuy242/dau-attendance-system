import type { EventAudience, EventVenueType } from '@/shared/constants/events';

/**
 * Su kien nhu MAY CHU luu. `status`, `registeredCount`, `checkinSession` KHONG luu:
 * tinh khi doc (handler `suKienRa`) — luu ra hai noi thi som muon lech nhau.
 */
export interface EventRecord {
  id: string;
  code: string;
  name: string;
  description: string;
  startsAt: string;
  endsAt: string;
  venueName: string;
  venueType: EventVenueType;
  capacity: number | null;
  registrationDeadline: string;
  audience: EventAudience;
  publishedAt: string | null;
  organizerId: string;
  organizerName: string;
  createdAt: string;
}

export interface RegistrationRecord {
  id: string;
  eventId: string;
  participantId: string;
  registeredAt: string;
}
