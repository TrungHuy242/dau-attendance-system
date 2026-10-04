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

/** BR-23 — ban ghi dong y gui khuon mat. Luu de chung minh nguoi dung DA dong y, luc nao, ban nao. */
export interface FaceConsentRecord {
  userId: string;
  /** Phien ban noi dung dong y nguoi dung da doc. */
  version: string;
  acceptedAt: string;
}

/**
 * BR-26 — ho so gui len qua giong ho so ACTIVE cua TAI KHOAN KHAC. Chi Admin thay hai ben;
 * nguoi gui chi thay "dang cho quan tri vien xem xet". KHONG luu anh, KHONG luu dac trung o day.
 */
export interface FaceReviewRecord {
  id: string;
  userId: string;
  matchedUserId: string;
  similarity: number;
  submittedAt: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';
  decidedAt: string | null;
  decidedByName: string | null;
  reason: string | null;
}
