import { FACE_PROFILE_STATUS, type FaceProfileStatus } from '@/shared/constants/attendance';
import type { FaceProfile } from '@/shared/schemas';
import { participantSeeds } from './participants';
import type { FaceReviewRecord } from './types';
import { ORGANIZER_EMPTY_ID, ORGANIZER_MAIN_ID, ORGANIZER_OTHER_ID, organizerUsers } from './users';

/**
 * Ho so khuon mat — CHI TRANG THAI. Khong anh, khong dac trung (BR-27). Moi nguoi tham
 * gia mot ho so, dung cho moi su kien (BR-22). Admin khong co (BR-02).
 *
 * Phan bo theo chi so pool: dau pool ACTIVE de phien check-in co nguoi nhan dien duoc;
 * mot vai khach ngoai truong (88..92) cung ACTIVE de banner hien don vi ngoai truong.
 */
function trangThai(i: number): FaceProfileStatus {
  if (i === 60 || i === 61) return FACE_PROFILE_STATUS.PENDING_REVIEW;
  if (i >= 68 && i <= 74) return FACE_PROFILE_STATUS.DISABLED;
  if (i >= 75 && i <= 79) return FACE_PROFILE_STATUS.REPLACED;
  if ((i >= 80 && i <= 87) || i >= 93) return FACE_PROFILE_STATUS.NOT_ENROLLED;
  return FACE_PROFILE_STATUS.ACTIVE;
}

/**
 * BR-23 — CHUA DONG Y thi khong duoc ACTIVE. Rut dong y: xoa dac trung, ve NOT_ENROLLED.
 * Cac chi so nay deu nam trong nhom NOT_ENROLLED.
 */
const NO_CONSENT = new Set([80, 83, 86, 93, 94]);

const ngay = (i: number) => `2026-09-${String((i % 10) + 1).padStart(2, '0')}T09:30:00+07:00`;

const cuaNguoiThamGia: FaceProfile[] = participantSeeds.map((p) => {
  const hasConsent = !NO_CONSENT.has(p.index);
  const status = hasConsent ? trangThai(p.index) : FACE_PROFILE_STATUS.NOT_ENROLLED;
  const daGui = status !== FACE_PROFILE_STATUS.NOT_ENROLLED;
  return {
    userId: p.id,
    fullName: p.fullName,
    email: p.email,
    organization: p.organization,
    status,
    version: status === FACE_PROFILE_STATUS.REPLACED ? 2 : daGui ? 1 : 0,
    updatedAt: daGui ? ngay(p.index) : null,
    hasConsent,
  };
});

/** Nguoi quan ly cung la nguoi tham gia: nguoi chinh CHUA gui khuon mat, nguoi kia da gui. */
const KE_HOACH_QUAN_LY: Record<string, FaceProfileStatus> = {
  [ORGANIZER_MAIN_ID]: FACE_PROFILE_STATUS.NOT_ENROLLED,
  [ORGANIZER_OTHER_ID]: FACE_PROFILE_STATUS.ACTIVE,
  [ORGANIZER_EMPTY_ID]: FACE_PROFILE_STATUS.NOT_ENROLLED,
};

const cuaNguoiQuanLy: FaceProfile[] = organizerUsers.map((u, i) => {
  const status = KE_HOACH_QUAN_LY[u.id]!;
  const daGui = status !== FACE_PROFILE_STATUS.NOT_ENROLLED;
  return {
    userId: u.id,
    fullName: u.fullName,
    email: u.email,
    organization: u.organization,
    status,
    version: daGui ? 1 : 0,
    updatedAt: daGui ? ngay(i) : null,
    hasConsent: daGui,
  };
});

export const faceProfiles: FaceProfile[] = [...cuaNguoiQuanLy, ...cuaNguoiThamGia];

/** Hai ho so dang cho duyet trung (chi so 60, 61) — moi ho so giong mot nguoi khac dang ACTIVE. */
export const faceReviewSeeds: FaceReviewRecord[] = [
  { idx: 60, khop: 20, giong: 0.94, ngay: '2026-09-28T10:15:00+07:00' },
  { idx: 61, khop: 21, giong: 0.91, ngay: '2026-09-29T14:40:00+07:00' },
].map((r, i) => ({
  id: `fr-${String(i + 1).padStart(3, '0')}`,
  userId: participantSeeds[r.idx]!.id,
  matchedUserId: participantSeeds[r.khop]!.id,
  similarity: r.giong,
  submittedAt: r.ngay,
  status: 'PENDING',
  decidedAt: null,
  decidedByName: null,
  reason: null,
}));
