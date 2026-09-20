import {
  INSIDE_SIDE,
  INTERVAL_CLOSED_BY,
  PRESENCE_EVENT_ORIGIN,
  PRESENCE_EVENT_TYPE,
} from '@/shared/constants/presence';
import type {
  PresenceEvent,
  PresenceEventChange,
  PresenceInterval,
  PresenceSummary,
  RoomCameraConfig,
  SessionPresenceResponse,
} from '@/shared/schemas';
import { ROOM_PRESENCE_ID, SESSION_PRESENCE_ID, sessionDefById } from './sessionDefs';
import { students } from './students';
import { addMinutes, minutesBetween } from './time';
import { lecturerUsers } from './users';

const def = sessionDefById.get(SESSION_PRESENCE_ID)!;
const START = def.openedAt;
const CLOSE = def.closedAt!;

/** Sinh vien duoc theo doi. BR-23: chi SV thuoc lop va co ho so ACTIVE (0..59 deu ACTIVE). */
const TRACKED = [0, 1, 2, 3, 4, 5] as const;

const sv = (i: number) => students[i]!;

/**
 * Su kien ra/vao cua buoi ses-06.
 *
 * Kich ban theo rang buoc cua buoc 5:
 *  - st-001: ra roi VAO LAI  -> 2 khoang, khoang dau dong boi EVENT, khoang sau boi SESSION_CLOSE
 *  - st-002: ra KHONG QUAY LAI -> 1 khoang dong boi EVENT, khong mo lai
 *  - st-003: co mot su kien DA BI GV HIEU CHINH (corrected = true, origin = MANUAL)
 *  - 2 su kien AN DANH (studentId = null) — BR-23, khong kem MSSV hay ho ten
 */
export const presenceEvents: PresenceEvent[] = [
  {
    id: 'pev-001',
    sessionId: SESSION_PRESENCE_ID,
    studentId: sv(0).id,
    studentCode: sv(0).studentCode,
    fullName: sv(0).fullName,
    eventType: PRESENCE_EVENT_TYPE.EXIT,
    occurredAt: addMinutes(START, 45),
    confidence: 0.91,
    trackId: 'trk-014',
    origin: PRESENCE_EVENT_ORIGIN.AUTO,
    corrected: false,
  },
  {
    id: 'pev-002',
    sessionId: SESSION_PRESENCE_ID,
    studentId: sv(0).id,
    studentCode: sv(0).studentCode,
    fullName: sv(0).fullName,
    eventType: PRESENCE_EVENT_TYPE.ENTER,
    occurredAt: addMinutes(START, 58),
    confidence: 0.88,
    trackId: 'trk-021',
    origin: PRESENCE_EVENT_ORIGIN.AUTO,
    corrected: false,
  },
  {
    id: 'pev-003',
    sessionId: SESSION_PRESENCE_ID,
    studentId: sv(1).id,
    studentCode: sv(1).studentCode,
    fullName: sv(1).fullName,
    eventType: PRESENCE_EVENT_TYPE.EXIT,
    occurredAt: addMinutes(START, 92),
    confidence: 0.86,
    trackId: 'trk-033',
    origin: PRESENCE_EVENT_ORIGIN.AUTO,
    corrected: false,
  },
  {
    id: 'pev-004',
    sessionId: SESSION_PRESENCE_ID,
    studentId: sv(2).id,
    studentCode: sv(2).studentCode,
    fullName: sv(2).fullName,
    eventType: PRESENCE_EVENT_TYPE.EXIT,
    // Da bi GV hieu chinh: he thong doc nham chieu, thuc te la ra luc 10 phut sau.
    occurredAt: addMinutes(START, 120),
    confidence: 0.61,
    trackId: 'trk-041',
    origin: PRESENCE_EVENT_ORIGIN.MANUAL,
    corrected: true,
  },
  {
    id: 'pev-005',
    sessionId: SESSION_PRESENCE_ID,
    studentId: sv(2).id,
    studentCode: sv(2).studentCode,
    fullName: sv(2).fullName,
    eventType: PRESENCE_EVENT_TYPE.ENTER,
    occurredAt: addMinutes(START, 133),
    confidence: 0.84,
    trackId: 'trk-047',
    origin: PRESENCE_EVENT_ORIGIN.AUTO,
    corrected: false,
  },
  // BR-23 — track khong dinh danh duoc: KHONG luu MSSV, KHONG luu ho ten.
  {
    id: 'pev-006',
    sessionId: SESSION_PRESENCE_ID,
    studentId: null,
    studentCode: null,
    fullName: null,
    eventType: PRESENCE_EVENT_TYPE.ENTER,
    occurredAt: addMinutes(START, 64),
    confidence: 0.42,
    trackId: 'trk-026',
    origin: PRESENCE_EVENT_ORIGIN.AUTO,
    corrected: false,
  },
  {
    id: 'pev-007',
    sessionId: SESSION_PRESENCE_ID,
    studentId: null,
    studentCode: null,
    fullName: null,
    eventType: PRESENCE_EVENT_TYPE.EXIT,
    occurredAt: addMinutes(START, 71),
    confidence: 0.38,
    trackId: 'trk-026',
    origin: PRESENCE_EVENT_ORIGIN.AUTO,
    corrected: false,
  },
];

/**
 * Khoang co mat. May trang thai o file 02 muc 3.3:
 * SV bat dau INSIDE tu luc duoc diem danh; EXIT dong khoang; ENTER mo khoang moi;
 * dong buoi thi moi khoang con mo ket thuc tai thoi diem GV dong buoi.
 */
export const presenceIntervals: PresenceInterval[] = [
  // st-001: ra roi vao lai -> 2 khoang
  {
    sessionId: SESSION_PRESENCE_ID,
    studentId: sv(0).id,
    startedAt: START,
    endedAt: addMinutes(START, 45),
    durationSeconds: 45 * 60,
    closedBy: INTERVAL_CLOSED_BY.EVENT,
  },
  {
    sessionId: SESSION_PRESENCE_ID,
    studentId: sv(0).id,
    startedAt: addMinutes(START, 58),
    endedAt: CLOSE,
    durationSeconds: minutesBetween(addMinutes(START, 58), CLOSE) * 60,
    closedBy: INTERVAL_CLOSED_BY.SESSION_CLOSE,
  },
  // st-002: ra khong quay lai -> chi 1 khoang, dong boi chinh su kien EXIT
  {
    sessionId: SESSION_PRESENCE_ID,
    studentId: sv(1).id,
    startedAt: START,
    endedAt: addMinutes(START, 92),
    durationSeconds: 92 * 60,
    closedBy: INTERVAL_CLOSED_BY.EVENT,
  },
  // st-003: co su kien bi hieu chinh, van ra roi vao lai
  {
    sessionId: SESSION_PRESENCE_ID,
    studentId: sv(2).id,
    startedAt: START,
    endedAt: addMinutes(START, 120),
    durationSeconds: 120 * 60,
    closedBy: INTERVAL_CLOSED_BY.EVENT,
  },
  {
    sessionId: SESSION_PRESENCE_ID,
    studentId: sv(2).id,
    startedAt: addMinutes(START, 133),
    endedAt: CLOSE,
    durationSeconds: minutesBetween(addMinutes(START, 133), CLOSE) * 60,
    closedBy: INTERVAL_CLOSED_BY.SESSION_CLOSE,
  },
  // st-004, st-005, st-006: khong roi phong -> khoang keo dai toi luc dong buoi
  ...[3, 4, 5].map((i) => ({
    sessionId: SESSION_PRESENCE_ID,
    studentId: sv(i).id,
    startedAt: START,
    endedAt: CLOSE,
    durationSeconds: minutesBetween(START, CLOSE) * 60,
    closedBy: INTERVAL_CLOSED_BY.SESSION_CLOSE,
  })),
];

/** BR-29 — thoi luong co mat kem so su kien da duoc GV hieu chinh, va luon la UOC TINH. */
export const presenceSummary: PresenceSummary[] = TRACKED.map((i) => {
  const studentId = sv(i).id;
  const minutes = presenceIntervals
    .filter((iv) => iv.studentId === studentId)
    .reduce((sum, iv) => sum + (iv.durationSeconds ?? 0) / 60, 0);

  return {
    studentId,
    presenceMinutes: Math.round(minutes),
    correctedEventCount: presenceEvents.filter(
      (e) => e.studentId === studentId && e.corrected,
    ).length,
    isEstimated: true,
  };
});

/** BR-28 — lich su hieu chinh su kien ra/vao. */
export const presenceEventChanges: PresenceEventChange[] = [
  {
    id: 'pch-001',
    eventId: 'pev-004',
    field: 'occurredAt',
    oldValue: addMinutes(START, 110),
    newValue: addMinutes(START, 120),
    reason: 'Hệ thống ghi sớm 10 phút do nhiều người đi ngang cửa cùng lúc, đã đối chiếu camera',
    changedByName: lecturerUsers[0]!.fullName,
    changedAt: '2026-09-13T10:25:00+07:00',
  },
];

export const presenceEventChangesOfEvent = (eventId: string) =>
  presenceEventChanges.filter((c) => c.eventId === eventId);

/**
 * BR-23 — bo dem an danh. KHONG kem bat ky dinh danh nao, chi la con so
 * phuc vu do chat luong model (file 02 muc 7: ty le track khong dinh danh duoc).
 */
export const UNIDENTIFIED_TRACK_COUNT = 3;

export const sessionPresence: SessionPresenceResponse = {
  events: presenceEvents,
  intervals: presenceIntervals,
  summary: presenceSummary,
  unidentifiedTrackCount: UNIDENTIFIED_TRACK_COUNT,
};

/** UC-20 — cau hinh vach ao cho phong hoc. Toa do chuan hoa 0..1 theo khung hinh. */
export const roomCameraConfigs: RoomCameraConfig[] = [
  {
    roomId: ROOM_PRESENCE_ID,
    cameraSource: 'rtsp://192.168.1.50:8554/door',
    linePoints: [
      { x: 0.12, y: 0.58 },
      { x: 0.88, y: 0.54 },
    ],
    insideSide: INSIDE_SIDE.BELOW,
    /** UC-25 (Should) — canh bao khi SV roi phong qua 15 phut. */
    awayAlertMinutes: 15,
    createdBy: lecturerUsers[0]!.fullName,
  },
];

export const roomCameraConfigByRoomId = new Map(roomCameraConfigs.map((c) => [c.roomId, c]));
