import { FACE_PROFILE_STATUS, type FaceProfileStatus } from '@/shared/constants/attendance';
import type { FaceProfile } from '@/shared/schemas';
import { students } from './students';
import { lecturerUsers } from './users';

/**
 * Ho so khuon mat — CHI TRANG THAI. Khong anh, khong embedding (BR-13, BR-16, TC-10).
 *
 * Phan bo 95 sinh vien theo 5 trang thai. Cac SV dau pool deu ACTIVE de buoi diem danh
 * co du nguoi nhan dien duoc; cac trang thai con lai don ve cuoi pool.
 */
const STATUS_PLAN: Array<{ status: FaceProfileStatus; count: number }> = [
  { status: FACE_PROFILE_STATUS.ACTIVE, count: 60 },
  { status: FACE_PROFILE_STATUS.PENDING, count: 8 },
  { status: FACE_PROFILE_STATUS.DISABLED, count: 7 },
  { status: FACE_PROFILE_STATUS.REPLACED, count: 5 },
  { status: FACE_PROFILE_STATUS.NOT_ENROLLED, count: 15 },
];

/**
 * BR-11 — sinh vien CHUA DONG Y thi khong duoc ACTIVE.
 * Sau khi rut dong y: xoa embedding, trang thai ve NOT_ENROLLED (STEP5 Phu luc A.1).
 * Sau chi so nay deu nam trong nhom NOT_ENROLLED cuoi pool.
 */
const NO_CONSENT_INDEXES = new Set([80, 83, 86, 89, 92, 94]);

function buildStatuses(): FaceProfileStatus[] {
  const out: FaceProfileStatus[] = [];
  for (const { status, count } of STATUS_PLAN) {
    for (let i = 0; i < count; i += 1) out.push(status);
  }
  return out;
}

const statuses = buildStatuses();

export const faceProfiles: FaceProfile[] = students.map((s, i) => {
  const hasConsent = !NO_CONSENT_INDEXES.has(i);
  const status = hasConsent
    ? statuses[i]!
    : // BR-11: khong dong y thi bat buoc ve NOT_ENROLLED, du ke hoach phan bo noi gi.
      FACE_PROFILE_STATUS.NOT_ENROLLED;

  const enrolled = status !== FACE_PROFILE_STATUS.NOT_ENROLLED;
  const verified =
    status === FACE_PROFILE_STATUS.ACTIVE || status === FACE_PROFILE_STATUS.REPLACED;

  return {
    studentId: s.id,
    studentCode: s.studentCode,
    fullName: s.fullName,
    status,
    /** REPLACED la ho so cu bi thay the nen version cao hon (UC-18). */
    version: status === FACE_PROFILE_STATUS.REPLACED ? 2 : enrolled ? 1 : 0,
    updatedAt: enrolled ? `2026-09-${String(((i % 10) + 1)).padStart(2, '0')}T09:30:00+07:00` : null,
    /** BR-14 — ho so chi ACTIVE sau khi GV xac nhan, nen luu ten nguoi xac nhan. */
    verifiedByName: verified ? lecturerUsers[i % 2]!.fullName : null,
    hasConsent,
  };
});

export const faceProfileByStudentId = new Map(faceProfiles.map((p) => [p.studentId, p]));

/** BR-03, BR-23 — chi so khop / theo doi SV co ho so ACTIVE. */
export const hasActiveFaceProfile = (studentId: string) =>
  faceProfileByStudentId.get(studentId)?.status === FACE_PROFILE_STATUS.ACTIVE;
