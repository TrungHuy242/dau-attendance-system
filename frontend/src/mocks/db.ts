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
  Student,
  User,
} from '@/shared/schemas';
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
  };
}

export const db: MockDb = createDb();

/** Dung trong test de moi ca bat dau tu trang thai sach. */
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
