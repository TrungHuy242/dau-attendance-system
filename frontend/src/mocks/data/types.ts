import type { RegistrationFormConfig, StoredFormAnswers } from '@/shared/schemas';
import type { FaceEnrollMethod, FaceVerificationReason } from '@/shared/constants/face';
import type { EventAudience, EventTeam, EventVenueType } from '@/shared/constants/events';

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
  hasGifts: boolean;
  giftQuantity: number | null;
  /** BR-66 (docs/09) — khong co = khong xet. */
  minPresencePercent?: number | null;
  /** Bieu mau dang ky (docs/09 muc 4) — khong co = chi o co dinh. */
  registrationForm?: RegistrationFormConfig | null;
}

export interface RegistrationRecord {
  id: string;
  eventId: string;
  participantId: string;
  registeredAt: string;
  contactConsent: boolean;
  contactConsentedAt: string | null;
  /** Cau tra loi bieu mau (docs/09 muc 4). */
  formAnswers?: StoredFormAnswers | null;
}

/** Thành viên ban tổ chức sự kiện (docs/08 mục 5). */
export interface EventMemberRecord {
  id: string;
  eventId: string;
  userId: string;
  team: EventTeam;
  addedById: string;
  addedAt: string;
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
/**
 * Vi sao mot ho so dang PENDING_VERIFICATION (BR-26). Moi ho so cho xac minh mot ban — CHI Admin
 * thay ly do; nguoi gui chi thay "Cho xac minh". Khong anh, khong dac trung.
 */
export interface FaceVerificationRecord {
  userId: string;
  reason: FaceVerificationReason;
  method: FaceEnrollMethod;
  submittedAt: string;
  /** Chi khi reason = DUPLICATE. */
  matchedUserId: string | null;
  similarity: number | null;
}

/** BR-36 — mot luot cho doi chieu giay to tai su kien, sinh khi NEEDS_VERIFICATION. */
export interface IdentityVerificationRecord {
  id: string;
  sessionId: string;
  /** Chi nam phia may chu — FE xac minh bang `id`, khong bang id nguoi (CLAUDE.md muc 6). */
  participantId: string;
  createdAt: string;
  status: 'PENDING' | 'MATCHED' | 'MISMATCHED';
  similarity: number;
  decidedAt: string | null;
  decidedById: string | null;
  reason: string | null;
}

/** Khach moi su kien nhu MAY CHU luu (docs/08 muc 5, 7, BR-54). status tinh luc doc. */
export interface InvitationRecord {
  id: string;
  eventId: string;
  fullName: string;
  email: string;
  organization: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Ban ghi da phat qua su kien nhu MAY CHU luu (docs/08 muc 5, 7, BR-55). */
export interface GiftReceiptRecord {
  id: string;
  eventId: string;
  participantId: string;
  givenById: string;
  givenByName: string;
  givenAt: string;
}

