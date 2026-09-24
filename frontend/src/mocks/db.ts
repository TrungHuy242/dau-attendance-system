import type {
  AttendanceChange,
  AttendanceRecord,
  AuditLog,
  ClassSection,
  FaceProfile,
  PresenceEvent,
  PresenceEventChange,
  PresenceInterval,
  RoomCameraConfig,
  Session,
  ImportPreviewRow,
  Student,
  User,
} from '@/shared/schemas';
import type { ChallengeType } from '@/shared/constants/recognition';
import {
  attendanceChanges,
  attendanceRecords,
  auditLogs,
  classSections,
  enrollments,
  faceProfiles,
  presenceEventChanges,
  presenceEvents,
  presenceIntervals,
  roomCameraConfigs,
  sessions,
  students,
  users,
  MOCK_PASSWORD,
  studentIdOfUser,
} from './data';

/**
 * Ban sao CO THE THAY DOI cua du lieu mau.
 * Handler ghi vao day, khong dung vao `data/` — de seed luon la trang thai goc
 * va F5 la ve lai dung diem xuat phat.
 */
export interface MockDb {
  users: User[];
  students: Student[];
  classSections: ClassSection[];
  enrollments: Map<string, string[]>;
  faceProfiles: FaceProfile[];
  sessions: Session[];
  attendance: AttendanceRecord[];
  attendanceChanges: AttendanceChange[];
  presenceEvents: PresenceEvent[];
  presenceIntervals: PresenceInterval[];
  presenceEventChanges: PresenceEventChange[];
  roomCameraConfigs: RoomCameraConfig[];
  auditLogs: AuditLog[];
  unidentifiedTrackCount: number;
  /**
   * Mat khau hien tai cua tung tai khoan, khoa la userId.
   *
   * Phai luu THAT chu khong so sanh voi mot hang so, neu khong man hinh doi mat
   * khau se "thanh cong" ma khong doi gi ca — dung loai gia lap lam nguoi dung
   * tuong tinh nang chay roi. Doi xong dang nhap bang mat khau cu phai that bai.
   */
  passwords: Map<string, string>;
  /**
   * PHIEN BAN TOKEN cua tung tai khoan — mo phong `token_version` o file 01 muc 5.
   * Tang so nay la moi token DA phat cho tai khoan do mat hieu luc ngay, ke ca
   * refresh token. Nam trong `db` vi day la trang thai thay doi duoc, va de
   * `resetDb()` don sach no giua cac ca test.
   */
  tokenVersions: Map<string, number>;
  /**
   * Ban xem truoc import dang cho xac nhan, khoa la `previewToken`.
   *
   * De o may chu chu khong gui nguoc du lieu len: nguoi dung chi gui lai ma,
   * nen khong the sua noi dung giua buoc xem truoc va buoc xac nhan.
   * `usedAt` khac null nghia la da dung — bam xac nhan lan hai khong nhan doi.
   */
  importPreviews: Map<string, ImportPreviewState>;
  /**
   * userId -> studentId. Import tao tai khoan moi nen anh xa nay PHAI thay doi
   * duoc va PHAI duoc `resetDb()` don sach. De o `data/users.ts` thi no la Map
   * cap module: ghi vao do la lam ban chinh seed, va "Khoi phuc du lieu mau"
   * khong don duoc. Dung loai loi da sua o buoc 6 (tra studentId theo vi tri).
   */
  studentIdOfUser: Map<string, string>;
  /**
   * Anh DAT YEU CAU vua chup, dang cho GV xac nhan. Khoa la `studentId`.
   *
   * BR-14: ho so chi ACTIVE sau khi GV xac nhan mot lan chup TRUC TIEP. Khong co
   * muc nao o day thi `confirm` tu choi — truoc day `confirm` kich hoat duoc ca
   * khi chua he chup, tuc la kich hoat mot ho so khong co khuon mat nao.
   *
   * Tach rieng khoi `faceProfile.status` vi UC-18: dang ky LAI cho SV dang ACTIVE
   * thi ho so cu phai giu nguyen ACTIVE cho toi khi ho so moi duoc xac nhan,
   * "khong ghi de im lang". Chi mot truong status thi khong bieu dien duoc ca hai.
   *
   * KHONG luu anh. Chi luu diem chat luong va ai chup, luc nao (BR-13).
   */
  pendingCaptures: Map<string, PendingCapture>;
  /**
   * Thu thach liveness dang mo, khoa la `challengeId` (Phu luc A.13).
   *
   * `studentId` cua ung vien CHI nam o day, phia may chu. Phan hoi gui FE chi co
   * ho ten va MSSV da che — FE khong bao gio biet ung vien la ai (CLAUDE.md muc 6).
   */
  challenges: Map<string, ChallengeState>;
}

export interface ChallengeState {
  challengeId: string;
  /** Gan voi MOT buoi — dung o buoi khac la 422. */
  sessionId: string;
  studentId: string;
  type: ChallengeType;
  expiresAtMs: number;
  /** Khac null nghia la da dung (ACCEPTED hoac LIVENESS_FAILED). Dung mot lan. */
  usedAt: number | null;
}

export interface PendingCapture {
  quality: number;
  capturedAt: string;
  capturedById: string;
}

export interface ImportPreviewState {
  token: string;
  classSectionId: string;
  fileName: string;
  expiresAt: number;
  usedAt: number | null;
  rows: ImportPreviewRow[];
}

const clone = <T>(v: T): T => structuredClone(v);

export function createDb(): MockDb {
  return {
    users: clone(users),
    students: clone(students),
    classSections: clone(classSections),
    enrollments: new Map([...enrollments].map(([k, v]) => [k, [...v]])),
    faceProfiles: clone(faceProfiles),
    sessions: clone(sessions),
    attendance: clone(attendanceRecords),
    attendanceChanges: clone(attendanceChanges),
    presenceEvents: clone(presenceEvents),
    presenceIntervals: clone(presenceIntervals),
    presenceEventChanges: clone(presenceEventChanges),
    roomCameraConfigs: clone(roomCameraConfigs),
    auditLogs: clone(auditLogs),
    unidentifiedTrackCount: 3,
    passwords: new Map(users.map((u) => [u.id, MOCK_PASSWORD])),
    tokenVersions: new Map(),
    importPreviews: new Map(),
    studentIdOfUser: new Map(studentIdOfUser),
    pendingCaptures: new Map(),
    challenges: new Map(),
  };
}

/**
 * LUU DB VAO sessionStorage — chi o moi truong DEV.
 *
 * Truoc day F5 la mat sach moi thay doi: doi mat khau xong, tai lai trang la
 * mat khau tam bien mat; import sinh vien xong, F5 la lop rong tro lai. Gio
 * du lieu song trong pham vi MOT TAB: F5 giu nguyen, dong tab la sach.
 *
 * Chon `sessionStorage` chu khong `localStorage`: mo hai tab de thu hai vai tro
 * thi moi tab phai co the gioi rieng, va khong ai muon du lieu thu nghiem cua
 * hom qua con nam do sang hom nay.
 *
 * Map khong qua duoc JSON nen phai chuyen thanh mang khi luu va dung lai khi doc.
 */
const KHOA_LUU = 'dau.mock.db';

const CAC_MAP = [
  'enrollments',
  'passwords',
  'tokenVersions',
  'importPreviews',
  'studentIdOfUser',
  'pendingCaptures',
  'challenges',
] as const;

/** Chi luu o DEV. O ban production ca lop mock da bi loai bo, nhung van chan cho chac. */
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
 * Dung trong test de moi ca bat dau tu trang thai sach.
 * Xoa ca phien ban token: mot ca reset mat khau lam tang phien ban, khong dat
 * lai thi ca tiep theo dang nhap xong van bi coi la token cu.
 */
export function resetDb(): void {
  Object.assign(db, createDb());
}

let logCounter = 1000;

/** BR-15 — moi thao tac co nhan 📝 deu phai de lai mot dong trong Audit Log. */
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
export const findClassSection = (id: string) => db.classSections.find((c) => c.id === id);
export const findStudent = (id: string) => db.students.find((s) => s.id === id);
export const findUser = (id: string) => db.users.find((u) => u.id === id);

/** Mat khau dang co hieu luc cua mot tai khoan. */
export const passwordOf = (userId: string) => db.passwords.get(userId) ?? MOCK_PASSWORD;

export const setPassword = (userId: string, matKhau: string) => {
  db.passwords.set(userId, matKhau);
};
export const findFaceProfile = (studentId: string) =>
  db.faceProfiles.find((p) => p.studentId === studentId);

/** Cap nhat lai `stats` cua buoi sau moi lan bang ghi diem danh thay doi. */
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
  };
}
