import type { AttendanceChange, AttendanceRecord, AuditLog, FaceProfile, Session, User } from '@/shared/schemas';
import type { ChallengeType } from '@/shared/constants/recognition';
import {
  attendanceChanges,
  attendanceRecords,
  auditLogs,
  eventMemberSeeds,
  eventRecords,
  faceProfiles,
  faceVerificationSeeds,
  giftReceiptSeeds,
  invitationSeeds,
  registrationRecords,
  sessions,
  users,
  MOCK_PASSWORD,
  type EventMemberRecord,
  type EventRecord,
  type FaceConsentRecord,
  type FaceVerificationRecord,
  type GiftReceiptRecord,
  type IdentityVerificationRecord,
  type InvitationRecord,
  type RegistrationRecord,
} from './data';

/**
 * Ban sao CO THE THAY DOI cua du lieu mau.
 * Handler ghi vao day, khong dung vao `data/` — de seed luon la trang thai goc
 * va F5 la ve lai dung diem xuat phat.
 */
export interface MockDb {
  users: User[];
  events: EventRecord[];
  registrations: RegistrationRecord[];
  faceProfiles: FaceProfile[];
  sessions: Session[];
  attendance: AttendanceRecord[];
  attendanceChanges: AttendanceChange[];
  eventMembers: EventMemberRecord[];
  invitations: InvitationRecord[];
  giftReceipts: GiftReceiptRecord[];
  auditLogs: AuditLog[];
  /**
   * Mat khau hien tai cua tung tai khoan, khoa la userId.
   *
   * Phai luu THAT chu khong so sanh voi mot hang so, neu khong man hinh doi mat
   * khau se "thanh cong" ma khong doi gi ca. Doi xong dang nhap bang mat khau cu phai that bai.
   */
  passwords: Map<string, string>;
  /**
   * PHIEN BAN TOKEN cua tung tai khoan — mo phong `token_version`. Tang so nay la moi
   * token DA phat cho tai khoan do mat hieu luc ngay, ke ca refresh token.
   */
  tokenVersions: Map<string, number>;
  /**
   * Thu thach liveness dang mo, khoa la `challengeId` (BR-13).
   *
   * `participantId` cua ung vien CHI nam o day, phia may chu. Phan hoi gui FE chi co
   * ho ten va don vi — FE khong bao gio biet ung vien la ai (CLAUDE.md muc 6).
   */
  challenges: Map<string, ChallengeState>;
  /** BR-23 — ban ghi dong y gui khuon mat. */
  faceConsents: FaceConsentRecord[];
  /** BR-26 — ly do cua tung ho so PENDING_VERIFICATION (tai anh len / trung). Chi Admin thay. */
  faceVerifications: FaceVerificationRecord[];
  /** BR-36 — luot cho doi chieu giay to tai su kien (MH-23). */
  identityVerifications: IdentityVerificationRecord[];
  /**
   * BR-25 — ve "da qua thu thach luc gui khuon mat", khoa la ma ve. Gan voi MOT nguoi, het han
   * sau vai phut, dung mot lan. Khong co ve hop le thi khong gui duoc khuon mat.
   */
  livenessTokens: Map<string, { userId: string; expiresAtMs: number }>;
}

export interface ChallengeState {
  challengeId: string;
  /** Gan voi MOT phien — dung o phien khac la 422. */
  sessionId: string;
  participantId: string;
  type: ChallengeType;
  expiresAtMs: number;
  /** Khac null nghia la da dung (ACCEPTED hoac LIVENESS_FAILED). Dung mot lan. */
  usedAt: number | null;
  /** Huong cua tram da mo thu thach (docs/09). Thieu = VAO. Pha 2 doc o day, khong doc request. */
  direction?: 'IN' | 'OUT';
}

const clone = <T>(v: T): T => structuredClone(v);

export function createDb(): MockDb {
  return {
    users: clone(users),
    events: clone(eventRecords),
    registrations: clone(registrationRecords),
    faceProfiles: clone(faceProfiles),
    sessions: clone(sessions),
    attendance: clone(attendanceRecords),
    attendanceChanges: clone(attendanceChanges),
    eventMembers: clone(eventMemberSeeds),
    invitations: clone(invitationSeeds),
    giftReceipts: clone(giftReceiptSeeds),
    auditLogs: clone(auditLogs),
    passwords: new Map(users.map((u) => [u.id, MOCK_PASSWORD])),
    tokenVersions: new Map(),
    challenges: new Map(),
    faceConsents: [],
    faceVerifications: clone(faceVerificationSeeds),
    identityVerifications: [],
    livenessTokens: new Map(),
  };
}

/**
 * LUU DB VAO sessionStorage — chi o moi truong DEV. F5 giu nguyen, dong tab la sach;
 * moi tab gioi rieng de mo hai tab thu hai vai tro.
 *
 * Khoa co hau to phien ban: doi hinh du lieu hay du lieu mau (v5: ho so cho xac minh; v7: bo yeu cau cho ma, them tai khoan khach; v8: bo ma xac nhan email, tai khoan truong cap) ma doc lai ban
 * luu cu thi app vo ngay khi mo. Tang hau to la bo ban cu.
 *
 * Map khong qua duoc JSON nen phai chuyen thanh mang khi luu va dung lai khi doc.
 */
const KHOA_LUU = 'dau.mock.db.v10';

const CAC_MAP = ['passwords', 'tokenVersions', 'challenges', 'livenessTokens'] as const;

/** Chi luu o DEV. O ban production ca tang mock da bi loai bo, nhung van chan cho chac. */
const duocLuu = () => import.meta.env.DEV;

function docKho(): MockDb | null {
  if (!duocLuu()) return null;
  try {
    const tho = sessionStorage.getItem(KHOA_LUU);
    if (!tho) return null;
    const doc = JSON.parse(tho) as Record<string, unknown>;
    for (const ten of CAC_MAP) {
      doc[ten] = new Map(doc[ten] as [string, unknown][]);
    }
    return doc as unknown as MockDb;
  } catch {
    // Du lieu luu hong hoac doi hinh sau khi sua code -> quay ve seed goc.
    return null;
  }
}

export function luuDb(): void {
  if (!duocLuu()) return;
  try {
    const doc: Record<string, unknown> = { ...db };
    for (const ten of CAC_MAP) doc[ten] = [...db[ten]];
    sessionStorage.setItem(KHOA_LUU, JSON.stringify(doc));
  } catch {
    // Het dung luong hoac che do rieng tu: khong luu duoc thi thoi, app van chay.
  }
}

/** Nut "Khoi phuc du lieu mau" trong bo chuyen kich ban goi ham nay. */
export function khoiPhucSeed(): void {
  Object.assign(db, createDb());
  try {
    sessionStorage.removeItem(KHOA_LUU);
  } catch {
    /* bo qua */
  }
}

export const db: MockDb = docKho() ?? createDb();

/**
 * Dung trong test de moi ca bat dau tu trang thai sach. Xoa ca phien ban token: mot ca
 * reset mat khau lam tang phien ban, khong dat lai thi ca tiep theo bi coi la token cu.
 */
export function resetDb(): void {
  Object.assign(db, createDb());
}

let logCounter = 1000;

/** BR-31 — moi thao tac co nhan 📝 deu phai de lai mot dong trong nhat ky. */
export function appendAuditLog(entry: {
  actorName: string;
  actorRole: AuditLog['actorRole'];
  action: string;
  targetType: string;
  targetId: string;
  targetLabel: string;
  reason: string | null;
}): void {
  logCounter += 1;
  db.auditLogs.unshift({
    id: `log-${logCounter}`,
    ...entry,
    createdAt: new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00'),
  });
}

export const findSession = (id: string) => db.sessions.find((s) => s.id === id);
export const findEvent = (id: string) => db.events.find((e) => e.id === id);

/**
 * Nhan nhat ky cho thao tac TAI MOT SU KIEN — khop backend `audit_service.nhan_tai_su_kien`:
 * ma su kien dung dau, "SK-2026-027 · Ho ten · Don vi", cat ve 255 ky tu.
 */
export function nhanTaiSuKien(sessionId: string, ...phan: string[]): string {
  const ma = findEvent(findSession(sessionId)?.eventId ?? '')?.code ?? '';
  return [ma, ...phan.filter(Boolean)].join(' · ').slice(0, 255);
}
export const findUser = (id: string) => db.users.find((u) => u.id === id);
export const findFaceProfile = (userId: string) => db.faceProfiles.find((p) => p.userId === userId);
export const sessionOfEvent = (eventId: string) => db.sessions.find((s) => s.eventId === eventId);
export const registrationsOf = (eventId: string) => db.registrations.filter((r) => r.eventId === eventId);

/** Mat khau dang co hieu luc cua mot tai khoan. */
export const passwordOf = (userId: string) => db.passwords.get(userId) ?? MOCK_PASSWORD;

export const setPassword = (userId: string, matKhau: string) => {
  db.passwords.set(userId, matKhau);
};

/** Cap nhat lai `stats` cua phien sau moi lan bang ghi thay doi. */
export function recomputeSessionStats(sessionId: string): void {
  const session = findSession(sessionId);
  if (!session) return;
  const rows = db.attendance.filter((r) => r.sessionId === sessionId);
  session.stats = {
    total: rows.length,
    present: rows.filter((r) => r.status === 'PRESENT').length,
    absent: rows.filter((r) => r.status === 'ABSENT').length,
    byFace: rows.filter((r) => r.source === 'FACE').length,
    byManual: rows.filter((r) => r.source === 'MANUAL').length,
    // Ra / vao (docs/09): trong so nguoi Co mat, dang o trong / da ra.
    inside: rows.filter((r) => r.status === 'PRESENT' && r.inside).length,
    checkedOut: rows.filter((r) => r.status === 'PRESENT' && !r.inside).length,
  };
}

/**
 * BR-26 — dat ho so vao PENDING_VERIFICATION kem ly do (chi Admin thay). Moi ho so toi da mot
 * ban ly do: gui lai thi thay ban cu.
 */
export function datChoXacMinh(ban: FaceVerificationRecord): void {
  boChoXacMinh(ban.userId);
  db.faceVerifications.unshift(ban);
  const hs = findFaceProfile(ban.userId);
  if (hs) hs.status = 'PENDING_VERIFICATION';
}

/** Ho so roi khoi "Cho xac minh" (khop, khong khop, tu xoa, vo hieu hoa, gui lai): bo ly do cu. */
export function boChoXacMinh(userId: string): void {
  db.faceVerifications = db.faceVerifications.filter((v) => v.userId !== userId);
}
