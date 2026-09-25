import { HttpResponse, http } from 'msw';
import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_STATUS,
  FACE_CORRECTION_KIND,
  FACE_PROFILE_STATUS,
  MANUAL_REASON,
  SESSION_STATUS,
  type FaceCorrectionKind,
  type ManualReason,
} from '@/shared/constants/attendance';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import {
  INTERVAL_CLOSED_BY,
  PRESENCE_EVENT_ORIGIN,
  PRESENCE_EVENT_TYPE,
  type IntervalClosedBy,
  type PresenceEventType,
} from '@/shared/constants/presence';
import { ROLE } from '@/shared/constants/roles';
import {
  updateRoomCameraConfigRequestSchema,
  type AttendanceRecord,
  type PresenceSummary,
  type RoomCameraConfig,
  type Session,
  type SessionPresenceResponse,
} from '@/shared/schemas';
import {
  appendAuditLog,
  db,
  findClassSection,
  findFaceProfile,
  findSession,
  findStudent,
  recomputeSessionStats,
} from '../db';
import {
  ENROLLMENT_SCENARIO,
  getEnrollmentScenario,
  type EnrollmentScenario,
} from '../scenario';
import { ROOMS } from '../data';
import { guard, guardClassScope, guardSessionScope } from '../session';
import {
  businessRuleViolation,
  errorResponse,
  mockDelay,
  notFound,
  readJson,
  validationError,
} from '../utils';

const MIN_REASON = 5;

/**
 * Phu luc A.17 — dung lai cac khoang INSIDE cua MOT SV tu su kien sau khi GV hieu
 * chinh (file 02 muc 3.3). Moc dau giu nguyen moc dau cu (luc bat dau duoc theo doi);
 * EXIT dong khoang, ENTER mo khoang moi; con trong phong luc dong buoi thi dong tai
 * `closedAt` (SESSION_CLOSE), buoi con mo thi de mo.
 *
 * Gioi han co y: SV co khoang dong vi TRACKING_OFF thi KHONG dung lai — cac quang tat
 * theo doi khong suy ra duoc tu su kien, dung lai la bia (A.11). Ghi TODO.
 */
function tinhLaiKhoang(sessionId: string, studentId: string): void {
  const cu = db.presenceIntervals.filter((i) => i.sessionId === sessionId && i.studentId === studentId);
  if (cu.length === 0 || cu.some((i) => i.closedBy === INTERVAL_CLOSED_BY.TRACKING_OFF)) return;
  const session = findSession(sessionId)!;
  const moc = cu.map((i) => i.startedAt).sort()[0]!;
  const suKien = db.presenceEvents
    .filter((e) => e.sessionId === sessionId && e.studentId === studentId && Date.parse(e.occurredAt) >= Date.parse(moc))
    .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));

  const moi: typeof cu = [];
  let batDau: string | null = moc;
  const dong = (den: string, boi: IntervalClosedBy) => {
    moi.push({
      sessionId,
      studentId,
      startedAt: batDau!,
      endedAt: den,
      durationSeconds: Math.max(0, Math.round((Date.parse(den) - Date.parse(batDau!)) / 1000)),
      closedBy: boi,
    });
    batDau = null;
  };
  for (const e of suKien) {
    if (e.eventType === PRESENCE_EVENT_TYPE.EXIT && batDau) dong(e.occurredAt, INTERVAL_CLOSED_BY.EVENT);
    else if (e.eventType === PRESENCE_EVENT_TYPE.ENTER && !batDau) batDau = e.occurredAt;
  }
  if (batDau) {
    if (session.closedAt) dong(session.closedAt, INTERVAL_CLOSED_BY.SESSION_CLOSE);
    else moi.push({ sessionId, studentId, startedAt: batDau, endedAt: null, durationSeconds: null, closedBy: null });
  }
  db.presenceIntervals = [
    ...db.presenceIntervals.filter((i) => !(i.sessionId === sessionId && i.studentId === studentId)),
    ...moi,
  ];
}

/**
 * BR-29 — thoi luong co mat UOC TINH va so su kien da hieu chinh, TINH TU DB cua
 * dung buoi do. Truoc day handler tra mot mang tinh san luc nap seed: GV hieu
 * chinh mot su kien xong thi `correctedEventCount` van dung yen, va buoi nao co
 * su kien cung nhan chung mot bang tong ket.
 * Khoang con mo (buoi chua dong) tinh toi thoi diem hien tai.
 */
function tongKetRaVao(sessionId: string): PresenceSummary[] {
  const khoang = db.presenceIntervals.filter((i) => i.sessionId === sessionId);
  const suKien = db.presenceEvents.filter((e) => e.sessionId === sessionId);
  const ids = new Set<string>([
    ...khoang.map((i) => i.studentId),
    ...suKien.flatMap((e) => (e.studentId ? [e.studentId] : [])),
  ]);
  const bayGio = Date.now();
  return [...ids].map((studentId) => {
    const giay = khoang
      .filter((i) => i.studentId === studentId)
      .reduce(
        (tong, i) => tong + (i.durationSeconds ?? Math.max(0, (bayGio - Date.parse(i.startedAt)) / 1000)),
        0,
      );
    return {
      studentId,
      presenceMinutes: Math.round(giay / 60),
      correctedEventCount: suKien.filter((e) => e.studentId === studentId && e.corrected).length,
      isEstimated: true,
    };
  });
}

const audit = (
  user: { fullName: string; role: 'ADMIN' | 'LECTURER' | 'STUDENT' },
  action: string,
  targetType: string,
  targetId: string,
  targetLabel: string,
  reason: string | null,
) =>
  appendAuditLog({
    actorName: user.fullName,
    actorRole: user.role,
    action,
    targetType,
    targetId,
    targetLabel,
    reason,
  });

/** Moc thoi gian hien tai theo dung dinh dang cua hop dong. */
const bayGio = () => new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');

/**
 * Dong MOI khoang con dang mo cua mot buoi, tai `moc`.
 *
 * File 02 muc 3.3: thoi luong co mat = tong cac khoang INSIDE, va khoang con mo
 * phai duoc dong tai thoi diem su kien ket thuc no. De treo toi luc dong buoi
 * thi thoi luong tinh ra bao gom ca quang thoi gian he thong KHONG he quan sat.
 */
function dongCacKhoangDangMo(sessionId: string, moc: string, lyDo: IntervalClosedBy): number {
  const mocMs = new Date(moc).getTime();
  let dem = 0;

  for (const khoang of db.presenceIntervals) {
    if (khoang.sessionId !== sessionId || khoang.endedAt !== null) continue;
    khoang.endedAt = moc;
    khoang.durationSeconds = Math.max(
      0,
      Math.round((mocMs - new Date(khoang.startedAt).getTime()) / 1000),
    );
    khoang.closedBy = lyDo;
    dem += 1;
  }
  return dem;
}

/**
 * Bat theo doi giua buoi: mo khoang MOI cho cac SV DA duoc diem danh, tinh tu
 * chinh thoi diem bat.
 *
 * TUYET DOI khong tinh nguoc ve dau buoi. Truoc thoi diem bat, he thong khong
 * chay module ra/vao, nen no khong biet ai o trong phong luc nao — dien vao
 * quang do la bia du lieu, khong phai uoc tinh (file 02 muc 3.3).
 */
function moKhoangTuThoiDiemBat(sessionId: string, moc: string): number {
  const dangMo = new Set(
    db.presenceIntervals
      .filter((k) => k.sessionId === sessionId && k.endedAt === null)
      .map((k) => k.studentId),
  );

  let dem = 0;
  for (const banGhi of db.attendance) {
    // `source !== null` la "da duoc diem danh", bang khuon mat hay thu cong.
    if (banGhi.sessionId !== sessionId || banGhi.source === null) continue;
    if (dangMo.has(banGhi.studentId)) continue;

    db.presenceIntervals.push({
      sessionId,
      studentId: banGhi.studentId,
      startedAt: moc,
      endedAt: null,
      durationSeconds: null,
      closedBy: null,
    });
    dem += 1;
  }
  return dem;
}

/** UC-14 — duoi nguong nay coi la anh chua dat, khong tao ho so cho xac nhan. */
const NGUONG_CHAT_LUONG = 0.65;

/**
 * RBAC 4.2 — GV chi dang ky cho SV thuoc lop minh DANG phu trach.
 * Tra 403 ca khi SV ton tai o lop khac: khong phan biet "khong co" voi "khong
 * phai cua ban" o day thi GV do duoc SV nao ton tai trong truong.
 */
function guardStudentScope(lecturerId: string, studentId: string): Response | null {
  if (!findFaceProfile(studentId)) return notFound('Không tìm thấy hồ sơ sinh viên.');
  const cuaMinh = db.classSections.some(
    (c) => c.lecturerId === lecturerId && (db.enrollments.get(c.id) ?? []).includes(studentId),
  );
  return cuaMinh
    ? null
    : errorResponse(API_ERROR_CODE.FORBIDDEN, 'Sinh viên này không thuộc lớp bạn phụ trách.');
}

/**
 * BR-20 — canh bao trung. `sameClass` PHAI DUNG SU THAT, khong phai dong xu.
 *
 * Truoc day `sameClass` ngau nhien va doc lap voi SV duoc chon, nen co the tra
 * `sameClass: true` kem ho ten cua mot SV lop KHAC — lo dung thu BR-20 va
 * RBAC 4.2 cam. Gio "cung lop" nghia la mot SV ACTIVE that su hoc chung lop.
 */
function canhBaoTrung(kichBan: EnrollmentScenario, studentId: string) {
  const coTrung =
    kichBan === ENROLLMENT_SCENARIO.DUPLICATE_SAME_CLASS ||
    kichBan === ENROLLMENT_SCENARIO.DUPLICATE_OTHER_CLASS ||
    (kichBan === ENROLLMENT_SCENARIO.RANDOM && Math.random() < 0.25);
  if (!coTrung) return null;

  const muonCungLop =
    kichBan === ENROLLMENT_SCENARIO.DUPLICATE_SAME_CLASS ||
    (kichBan === ENROLLMENT_SCENARIO.RANDOM && Math.random() < 0.5);

  const cacLop = db.classSections.filter((c) => (db.enrollments.get(c.id) ?? []).includes(studentId));
  const banCungLop = new Set(cacLop.flatMap((c) => db.enrollments.get(c.id) ?? []));
  banCungLop.delete(studentId);

  const trung = muonCungLop
    ? db.faceProfiles.find((p) => banCungLop.has(p.studentId) && p.status === FACE_PROFILE_STATUS.ACTIVE)
    : undefined;

  const similarity = Number((0.86 + Math.random() * 0.1).toFixed(3));
  return trung
    ? { similarity, sameClass: true, studentCode: trung.studentCode, fullName: trung.fullName }
    : // Ngoai lop — hoac khong tim duoc ai cung lop: an danh tinh.
      { similarity, sameClass: false, studentCode: null, fullName: null };
}

export const lecturerHandlers = [
  /** GET /lecturer/class-sections — chi lop duoc phan cong (RBAC 4.1). */
  http.get('*/api/lecturer/class-sections', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER]);
    if (!g.ok) return g.response;
    return HttpResponse.json(db.classSections.filter((c) => c.lecturerId === g.user.id));
  }),

  /**
   * GET /class-sections/:id/sessions — Phu luc A.10.
   * Lich su buoi diem danh cua mot lop, MOI NHAT TRUOC.
   * Pham vi: ADMIN, hoac GV dang phu trach chinh lop do (RBAC 4.3).
   */
  http.get('*/api/class-sections/:id/sessions', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER, ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const classSectionId = String(params.id);
    const scope = guardClassScope(g.user, classSectionId);
    if (scope) return scope;

    const rows = db.sessions
      .filter((s) => s.classSectionId === classSectionId)
      .slice()
      .sort((a, b) => b.openedAt.localeCompare(a.openedAt));

    return HttpResponse.json(rows);
  }),

  /** POST /sessions — BR-01 chi GV phu trach, BR-02 toi da 1 buoi OPEN moi lop. */
  http.post('*/api/sessions', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER]);
    if (!g.ok) return g.response;

    const body = await readJson<{
      classSectionId?: string;
      periods?: number;
      presenceTrackingEnabled?: boolean;
      roomId?: string | null;
    }>(request);

    if (!body?.classSectionId) return validationError('Chưa chọn lớp học phần.');

    const scope = guardClassScope(g.user, body.classSectionId);
    if (scope) return scope;

    const periods = body.periods ?? 0;
    if (!Number.isInteger(periods) || periods < 3 || periods > 5) {
      return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', {
        periods: 'Số tiết một buổi từ 3 đến 5',
      });
    }

    const alreadyOpen = db.sessions.some(
      (s) => s.classSectionId === body.classSectionId && s.status === SESSION_STATUS.OPEN,
    );
    if (alreadyOpen) {
      return errorResponse(
        API_ERROR_CODE.CONFLICT,
        'Lớp này đang có một buổi điểm danh chưa đóng. Đóng buổi đó trước khi mở buổi mới.',
      );
    }

    /**
     * BR-25 + UC-20 — bat theo doi ra/vao thi PHAI co phong, va phong do phai da
     * duoc cau hinh vach ao. Khong co cau hinh thi module ra/vao khong co gi de
     * chay: man hinh S-27 se mo ra mot timeline rong ma khong ai hieu tai sao.
     * Chan tai day, luc mo buoi, thay vi de GV phat hien sau khi buoi da chay.
     */
    const presenceOn = body.presenceTrackingEnabled === true;
    if (presenceOn) {
      const roomId = body.roomId?.trim();
      if (!roomId) {
        return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', {
          roomId: 'Chọn phòng học khi bật theo dõi ra/vào',
        });
      }
      if (!db.roomCameraConfigs.some((c) => c.roomId === roomId)) {
        return errorResponse(
          API_ERROR_CODE.BUSINESS_RULE_VIOLATION,
          `Phòng ${roomId} chưa được cấu hình vạch ảo. Cấu hình camera cho phòng trước, hoặc mở buổi không kèm theo dõi ra/vào.`,
        );
      }
    }

    const cls = findClassSection(body.classSectionId)!;
    const roster = db.enrollments.get(cls.id) ?? [];
    const now = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');

    const session: Session = {
      id: `ses-${String(db.sessions.length + 1).padStart(2, '0')}`,
      classSectionId: cls.id,
      classSectionCode: cls.code,
      classSectionName: cls.name,
      // Chup lai nguoi mo buoi, khong doc qua cls.lecturerId luc hien thi.
      lecturerId: g.user.id,
      lecturerName: g.user.fullName,
      periods,
      status: SESSION_STATUS.OPEN,
      presenceTrackingEnabled: presenceOn,
      roomId: presenceOn ? body.roomId!.trim() : null,
      openedAt: now,
      closedAt: null,
      confirmedAt: null,
      stats: { total: roster.length, present: 0, absent: roster.length, byFace: 0, byManual: 0 },
    };
    db.sessions.push(session);

    // Moi sinh vien mot ban ghi rong, cho duoc diem danh (BR-05: toi da 1 ban ghi/buoi).
    roster.forEach((sid, i) => {
      const s = findStudent(sid)!;
      db.attendance.push({
        id: `${session.id}-${String(i + 1).padStart(3, '0')}`,
        sessionId: session.id,
        studentId: s.id,
        studentCode: s.studentCode,
        fullName: s.fullName,
        status: ATTENDANCE_STATUS.ABSENT,
        source: null,
        manualReason: null,
        reasonNote: null,
        absentPeriods: 0,
        excused: false,
        similarityScore: null,
        livenessPassed: null,
        recordedAt: null,
        hasCorrections: false,
        presenceMinutes: null,
      });
    });

    audit(g.user, 'SESSION_OPEN', 'Session', session.id, `${cls.code} · ${session.id}`, null);
    return HttpResponse.json(session, { status: 201 });
  }),

  http.get('*/api/sessions/:id', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER, ROLE.ADMIN]);
    if (!g.ok) return g.response;
    const scope = guardSessionScope(g.user, String(params.id));
    if (scope) return scope;
    return HttpResponse.json(findSession(String(params.id)));
  }),

  http.get('*/api/sessions/:id/attendance', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER, ROLE.ADMIN]);
    if (!g.ok) return g.response;
    const scope = guardSessionScope(g.user, String(params.id));
    if (scope) return scope;
    return HttpResponse.json(db.attendance.filter((r) => r.sessionId === String(params.id)));
  }),

  /** POST /sessions/:id/attendance/manual — BR-06: bat buoc nguyen nhan + ly do. */
  http.post('*/api/sessions/:id/attendance/manual', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER]);
    if (!g.ok) return g.response;

    const sessionId = String(params.id);
    const scope = guardSessionScope(g.user, sessionId);
    if (scope) return scope;

    const session = findSession(sessionId)!;
    if (session.status === SESSION_STATUS.CONFIRMED) {
      return errorResponse(
        API_ERROR_CODE.SESSION_CLOSED,
        'Buổi đã xác nhận. Dùng chức năng sửa kết quả kèm lý do.',
      );
    }

    const body = await readJson<{
      studentId?: string;
      manualReason?: ManualReason;
      reasonNote?: string;
    }>(request);

    const details: Record<string, string> = {};
    if (!body?.studentId) details.studentId = 'Chưa chọn sinh viên';
    if (!body?.manualReason || !(body.manualReason in MANUAL_REASON)) {
      details.manualReason = 'Chọn một nguyên nhân';
    }
    if (!body?.reasonNote || body.reasonNote.trim().length < MIN_REASON) {
      details.reasonNote = `Nhập lý do, tối thiểu ${MIN_REASON} ký tự`;
    }
    if (Object.keys(details).length > 0) {
      return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', details);
    }

    const record = db.attendance.find(
      (r) => r.sessionId === sessionId && r.studentId === body!.studentId,
    );
    if (!record) return notFound('Sinh viên không thuộc danh sách lớp của buổi này.');

    record.status = ATTENDANCE_STATUS.PRESENT;
    record.source = ATTENDANCE_SOURCE.MANUAL;
    record.manualReason = body!.manualReason!;
    record.reasonNote = body!.reasonNote!.trim();
    // BR-06: diem tuong dong phai null khi diem danh thu cong.
    record.similarityScore = null;
    record.livenessPassed = null;
    record.recordedAt = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');
    recomputeSessionStats(sessionId);

    audit(
      g.user,
      'ATTENDANCE_MANUAL',
      'AttendanceRecord',
      record.id,
      `${record.studentCode} · ${record.fullName}`,
      record.reasonNote,
    );
    return HttpResponse.json(record);
  }),

  http.post('*/api/sessions/:id/close', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER]);
    if (!g.ok) return g.response;
    const scope = guardSessionScope(g.user, String(params.id));
    if (scope) return scope;

    const session = findSession(String(params.id))!;
    if (session.status !== SESSION_STATUS.OPEN) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Buổi này không ở trạng thái đang mở.');
    }
    session.status = SESSION_STATUS.CLOSED;
    session.closedAt = bayGio();

    // File 02 muc 3.3 — dong buoi thi moi khoang con mo ket thuc tai day.
    dongCacKhoangDangMo(session.id, session.closedAt, INTERVAL_CLOSED_BY.SESSION_CLOSE);

    audit(g.user, 'SESSION_CLOSE', 'Session', session.id, session.classSectionCode, null);
    return HttpResponse.json(session);
  }),

  /** POST /sessions/:id/confirm — BR-08: GV nhap so tiet vang, 0..periods. */
  http.post('*/api/sessions/:id/confirm', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER]);
    if (!g.ok) return g.response;

    const sessionId = String(params.id);
    const scope = guardSessionScope(g.user, sessionId);
    if (scope) return scope;

    const session = findSession(sessionId)!;
    if (session.status !== SESSION_STATUS.CLOSED) {
      return errorResponse(
        API_ERROR_CODE.CONFLICT,
        'Chỉ xác nhận được buổi đã đóng và chưa xác nhận.',
      );
    }

    const body = await readJson<{
      records?: Array<{ studentId: string; absentPeriods: number; excused: boolean }>;
    }>(request);

    if (!body?.records?.length) return validationError('Chưa có dữ liệu để xác nhận.');

    /**
     * Phai DU CA DANH SACH cua buoi — moi SV dung mot dong, khong thieu, khong la.
     *
     * Truoc day SV nao khong co trong danh sach gui len thi bi BO QUA, giu nguyen
     * absentPeriods = 0: mot SV vang ca buoi ma GV quen nhap van duoc xac nhan "vang
     * 0 tiet", va khong ai duoc bao. UC-11 la xac nhan CA buoi, nen thieu la loi.
     */
    const cuaBuoi = new Set(db.attendance.filter((r) => r.sessionId === sessionId).map((r) => r.studentId));
    const guiLen = body.records.map((r) => r.studentId);
    const thieu = [...cuaBuoi].filter((id) => !guiLen.includes(id)).length;
    const la = guiLen.filter((id) => !cuaBuoi.has(id)).length;
    const trung = guiLen.length - new Set(guiLen).size;
    if (thieu > 0 || la > 0 || trung > 0) {
      return validationError(
        `Danh sách xác nhận phải đủ mỗi sinh viên của buổi đúng một dòng (thiếu ${thieu}, không thuộc buổi ${la}, trùng ${trung}).`,
      );
    }

    for (const row of body.records) {
      if (!Number.isInteger(row.absentPeriods)) {
        return businessRuleViolation('BR-08: số tiết vắng phải là số nguyên, không có nửa tiết.');
      }
      if (row.absentPeriods < 0 || row.absentPeriods > session.periods) {
        return businessRuleViolation(
          `BR-08: số tiết vắng phải từ 0 đến ${session.periods} (số tiết của buổi).`,
        );
      }
    }

    for (const row of body.records) {
      const record = db.attendance.find(
        (r) => r.sessionId === sessionId && r.studentId === row.studentId,
      )!;
      record.absentPeriods = row.absentPeriods;
      record.excused = row.excused;
    }

    session.status = SESSION_STATUS.CONFIRMED;
    session.confirmedAt = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');
    recomputeSessionStats(sessionId);

    audit(g.user, 'SESSION_CONFIRM', 'Session', session.id, session.classSectionCode, null);
    return HttpResponse.json(session);
  }),

  /** PATCH /attendance/:recordId — BR-07: thieu `reason` thi 422. */
  http.patch('*/api/attendance/:recordId', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER]);
    if (!g.ok) return g.response;

    const record = db.attendance.find((r) => r.id === String(params.recordId));
    if (!record) return notFound('Không tìm thấy bản ghi điểm danh.');

    const scope = guardSessionScope(g.user, record.sessionId);
    if (scope) return scope;

    const body = await readJson<{
      status?: AttendanceRecord['status'];
      absentPeriods?: number;
      excused?: boolean;
      manualReason?: string;
      faceCorrectionKind?: string;
      reason?: string;
    }>(request);

    if (!body?.reason || body.reason.trim().length < MIN_REASON) {
      return businessRuleViolation(
        'BR-07: mọi lần sửa kết quả điểm danh đều bắt buộc có lý do, tối thiểu 5 ký tự.',
      );
    }

    const session = findSession(record.sessionId)!;
    const changes: Array<{
      field: string;
      oldValue: string | null;
      newValue: string;
      faceCorrectionKind?: FaceCorrectionKind;
    }> = [];

    // Kiem HET truoc khi ghi bat cu truong nao: bi tu choi thi ban ghi phai nguyen ven.
    if (
      body.status !== undefined &&
      body.status !== ATTENDANCE_STATUS.PRESENT &&
      body.status !== ATTENDANCE_STATUS.ABSENT
    ) {
      return validationError('Trạng thái không hợp lệ.', { status: 'Chỉ Có mặt hoặc Vắng' });
    }
    if (
      body.absentPeriods !== undefined &&
      (!Number.isInteger(body.absentPeriods) || body.absentPeriods < 0 || body.absentPeriods > session.periods)
    ) {
      return businessRuleViolation(`BR-08: số tiết vắng phải là số nguyên từ 0 đến ${session.periods}.`);
    }

    /**
     * Phu luc A.14 — hai ca can them mot lua chon co cau truc, ngoai chu ly do.
     * Moi truong CHI hop le dung ca cua no; gui o ca khac la 400, khong lang le bo
     * qua — khong de mot con so FA bi bia cho ban ghi khong phai khuon mat.
     */
    const doiTrangThai = body.status !== undefined && body.status !== record.status;
    const thanhThuCong = doiTrangThai && body.status === ATTENDANCE_STATUS.PRESENT && record.source === null;
    const suaKhuonMat =
      doiTrangThai && body.status === ATTENDANCE_STATUS.ABSENT && record.source === ATTENDANCE_SOURCE.FACE;

    const laNguyenNhan = (v: unknown): v is ManualReason =>
      Object.values(MANUAL_REASON).includes(v as ManualReason);
    const laLoaiSuaMat = (v: unknown): v is FaceCorrectionKind =>
      Object.values(FACE_CORRECTION_KIND).includes(v as FaceCorrectionKind);

    if (thanhThuCong && !laNguyenNhan(body.manualReason)) {
      return validationError('Chuyển sang Có mặt phải chọn nguyên nhân điểm danh thủ công.', {
        manualReason: 'Chọn một trong 6 nguyên nhân',
      });
    }
    if (!thanhThuCong && body.manualReason !== undefined) {
      return validationError('Nguyên nhân thủ công chỉ dùng khi chuyển bản ghi chưa có nguồn sang Có mặt.', {
        manualReason: 'Không áp dụng cho lần sửa này',
      });
    }
    if (suaKhuonMat && !laLoaiSuaMat(body.faceCorrectionKind)) {
      return validationError('Sửa bản ghi khuôn mặt sang Vắng phải chọn vì sao sửa.', {
        faceCorrectionKind: 'Chọn một trong 3 lựa chọn',
      });
    }
    if (!suaKhuonMat && body.faceCorrectionKind !== undefined) {
      return validationError('"Vì sao sửa" chỉ dùng khi chuyển bản ghi khuôn mặt từ Có mặt sang Vắng.', {
        faceCorrectionKind: 'Không áp dụng cho lần sửa này',
      });
    }

    if (doiTrangThai) {
      changes.push({
        field: 'status',
        oldValue: record.status,
        newValue: body.status!,
        // Chi dong `status` mang loai sua — dem FA theo dong nay, khong dem trung.
        ...(suaKhuonMat ? { faceCorrectionKind: body.faceCorrectionKind as FaceCorrectionKind } : {}),
      });
      record.status = body.status!;
      /**
       * Vang -> Co mat ma chua co nguon: thanh THU CONG voi DUNG nguyen nhan GV chon.
       * Co mat -> Vang thi GIU nguon cu: dau vet "he thong da ghi nhan roi GV sua lai".
       */
      if (thanhThuCong && laNguyenNhan(body.manualReason)) {
        changes.push({ field: 'source', oldValue: null, newValue: ATTENDANCE_SOURCE.MANUAL });
        changes.push({ field: 'manualReason', oldValue: null, newValue: body.manualReason });
        record.source = ATTENDANCE_SOURCE.MANUAL;
        record.manualReason = body.manualReason;
        record.reasonNote = body.reason!.trim();
        record.similarityScore = null;
        record.livenessPassed = null;
        record.recordedAt = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');
      }
    }
    if (body.absentPeriods !== undefined && body.absentPeriods !== record.absentPeriods) {
      changes.push({
        field: 'absentPeriods',
        oldValue: String(record.absentPeriods),
        newValue: String(body.absentPeriods),
      });
      record.absentPeriods = body.absentPeriods;
    }
    if (body.excused !== undefined && body.excused !== record.excused) {
      changes.push({
        field: 'excused',
        oldValue: String(record.excused),
        newValue: String(body.excused),
      });
      record.excused = body.excused;
    }

    if (changes.length === 0) return validationError('Chưa thay đổi trường nào.');

    // MOT moc thoi gian cho ca lan sua — de lich su gom dung cac dong cua cung mot lan.
    const luc = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');
    for (const c of changes) {
      db.attendanceChanges.push({
        id: `chg-${db.attendanceChanges.length + 1}`,
        recordId: record.id,
        field: c.field,
        oldValue: c.oldValue,
        newValue: c.newValue,
        reason: body.reason!.trim(),
        faceCorrectionKind: c.faceCorrectionKind ?? null,
        changedByName: g.user.fullName,
        changedAt: luc,
      });
    }
    record.hasCorrections = true;
    recomputeSessionStats(record.sessionId);

    audit(
      g.user,
      'ATTENDANCE_UPDATE',
      'AttendanceRecord',
      record.id,
      `${record.studentCode} · ${record.fullName}`,
      body.reason!.trim(),
    );
    return HttpResponse.json(record);
  }),

  http.get('*/api/attendance/:recordId/changes', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER, ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const record = db.attendance.find((r) => r.id === String(params.recordId));
    if (!record) return notFound('Không tìm thấy bản ghi điểm danh.');
    const scope = guardSessionScope(g.user, record.sessionId);
    if (scope) return scope;

    return HttpResponse.json(db.attendanceChanges.filter((c) => c.recordId === record.id));
  }),

  /** PATCH /sessions/:id/presence-tracking — UC-21 (Phu luc A.3 muc 12). */
  http.patch('*/api/sessions/:id/presence-tracking', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER]);
    if (!g.ok) return g.response;
    const scope = guardSessionScope(g.user, String(params.id));
    if (scope) return scope;

    const session = findSession(String(params.id))!;
    if (session.status !== SESSION_STATUS.OPEN) {
      return errorResponse(
        API_ERROR_CODE.CONFLICT,
        'Chỉ bật/tắt theo dõi ra vào cho buổi đang mở.',
      );
    }

    const body = await readJson<{ enabled?: boolean; roomId?: string | null }>(request);
    if (typeof body?.enabled !== 'boolean') return validationError('Thiếu giá trị bật/tắt.');

    const moc = bayGio();

    if (body.enabled) {
      /**
       * Bat giua buoi van phai giu dung bat bien cua A.11: theo doi ra/vao bat
       * thi phong PHAI da cau hinh vach ao. Cho gui kem `roomId` o day, vi buoi
       * co the da duoc mo ma khong chon phong — khong cho thi UC-21 ("bat/tat
       * cho buoi dang mo") tro thanh khong dung duoc.
       */
      const roomId = (body.roomId ?? session.roomId)?.trim() || null;
      if (!roomId) {
        return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', {
          roomId: 'Chọn phòng học khi bật theo dõi ra/vào',
        });
      }
      if (!db.roomCameraConfigs.some((c) => c.roomId === roomId)) {
        return errorResponse(
          API_ERROR_CODE.BUSINESS_RULE_VIOLATION,
          `Phòng ${roomId} chưa được cấu hình vạch ảo. Cấu hình camera cho phòng trước, hoặc mở buổi không kèm theo dõi ra/vào.`,
        );
      }
      session.roomId = roomId;
      session.presenceTrackingEnabled = true;
      moKhoangTuThoiDiemBat(session.id, moc);
    } else {
      session.presenceTrackingEnabled = false;
      // Khong xoa `roomId`: cac khoang da ghi thuoc ve phong do, xoa di la mat
      // dau vet cua chinh du lieu vua thu duoc.
      dongCacKhoangDangMo(session.id, moc, INTERVAL_CLOSED_BY.TRACKING_OFF);
    }

    audit(
      g.user,
      body.enabled ? 'PRESENCE_TRACKING_ENABLE' : 'PRESENCE_TRACKING_DISABLE',
      'Session',
      session.id,
      session.classSectionCode,
      null,
    );
    return HttpResponse.json(session);
  }),

  http.get('*/api/sessions/:id/presence', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER, ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const sessionId = String(params.id);
    const scope = guardSessionScope(g.user, sessionId);
    if (scope) return scope;

    const body: SessionPresenceResponse = {
      events: db.presenceEvents.filter((e) => e.sessionId === sessionId),
      intervals: db.presenceIntervals.filter((i) => i.sessionId === sessionId),
      summary: tongKetRaVao(sessionId),
      unidentifiedTrackCount: db.presenceEvents.some((e) => e.sessionId === sessionId)
        ? db.unidentifiedTrackCount
        : 0,
    };
    return HttpResponse.json(body);
  }),

  /** PATCH /presence-events/:id — UC-23, BR-28: bat buoc ly do. */
  http.patch('*/api/presence-events/:id', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER]);
    if (!g.ok) return g.response;

    const event = db.presenceEvents.find((e) => e.id === String(params.id));
    if (!event) return notFound('Không tìm thấy sự kiện ra/vào.');
    const scope = guardSessionScope(g.user, event.sessionId);
    if (scope) return scope;

    const body = await readJson<{
      eventType?: string;
      occurredAt?: string;
      studentId?: unknown;
      reason?: string;
    }>(request);
    // Gan lai danh tinh cho su kien chua ho tro (A.17): tu choi, khong lang le bo qua.
    if (body && 'studentId' in body) {
      return validationError('Chưa hỗ trợ gán lại sinh viên cho sự kiện.', { studentId: 'Không áp dụng' });
    }

    if (!body?.reason || body.reason.trim().length < MIN_REASON) {
      return businessRuleViolation('BR-28: hiệu chỉnh sự kiện ra/vào bắt buộc có lý do.');
    }

    /**
     * Phu luc A.17 — kiem HET roi moi ghi. Loai su kien phai la ENTER/EXIT; moc gio
     * phai nam TRONG buoi (tu luc mo toi luc dong, hoac toi hien tai neu buoi con mo):
     * mot su kien ngoai buoi la mot su kien bia.
     */
    const session = findSession(event.sessionId)!;
    const loai = body.eventType;
    if (loai !== undefined && loai !== PRESENCE_EVENT_TYPE.ENTER && loai !== PRESENCE_EVENT_TYPE.EXIT) {
      return validationError('Loại sự kiện không hợp lệ.', { eventType: 'Chỉ Vào hoặc Ra' });
    }
    if (body.occurredAt !== undefined) {
      const luc = Date.parse(body.occurredAt);
      const cuoi = session.closedAt ? Date.parse(session.closedAt) : Date.now();
      if (Number.isNaN(luc) || luc < Date.parse(session.openedAt) || luc > cuoi) {
        return validationError('Thời điểm phải nằm trong buổi học.', { occurredAt: 'Ngoài thời gian buổi' });
      }
    }
    const doiLoai = loai !== undefined && loai !== event.eventType;
    const doiGio = body.occurredAt !== undefined && Date.parse(body.occurredAt) !== Date.parse(event.occurredAt);
    if (!doiLoai && !doiGio) return validationError('Chưa thay đổi trường nào.');

    // Moi truong doi MOT dong lich su, cung mot moc gio (BR-28).
    const bayGioSua = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');
    const ghi = (field: string, oldValue: string, newValue: string) =>
      db.presenceEventChanges.push({
        id: `pch-${db.presenceEventChanges.length + 1}`,
        eventId: event.id,
        field,
        oldValue,
        newValue,
        reason: body.reason!.trim(),
        changedByName: g.user.fullName,
        changedAt: bayGioSua,
      });
    if (doiLoai) {
      ghi('eventType', event.eventType, loai!);
      event.eventType = loai as PresenceEventType;
    }
    if (doiGio) {
      const moi = new Date(Date.parse(body.occurredAt!)).toISOString().replace(/\.\d{3}Z$/, '+00:00');
      ghi('occurredAt', event.occurredAt, moi);
      event.occurredAt = moi;
    }
    event.corrected = true;
    event.origin = PRESENCE_EVENT_ORIGIN.MANUAL;
    // Timeline va thoi luong phai di theo su kien vua sua (Phu luc A.17).
    if (event.studentId) tinhLaiKhoang(event.sessionId, event.studentId);

    audit(g.user, 'PRESENCE_EVENT_UPDATE', 'PresenceEvent', event.id, event.id, body.reason.trim());
    return HttpResponse.json(event);
  }),

  http.get('*/api/presence-events/:id/changes', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER, ROLE.ADMIN]);
    if (!g.ok) return g.response;
    return HttpResponse.json(
      db.presenceEventChanges.filter((c) => c.eventId === String(params.id)),
    );
  }),

  // --- Dang ky khuon mat (UC-14, UC-18) ---

  /**
   * POST /enrollment/capture — UC-14 buoc 4-5, BR-18: anh chi tu webcam.
   *
   * Thu tu kiem la thu tu cua UC-14: pham vi (tien dieu kien) -> dong y (buoc 2
   * "SV chua dong y -> chan") -> trang thai ho so -> moi xu ly anh. SV chua dong y
   * thi TUYET DOI khong nhan anh: o he thong that, nhan anh la da tao embedding.
   */
  http.post('*/api/enrollment/capture', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER]);
    if (!g.ok) return g.response;

    const body = await readJson<{ studentId?: string; imageBase64?: string }>(request);
    if (!body?.studentId || !body.imageBase64) {
      return validationError('Thiếu sinh viên hoặc khung hình.');
    }

    const phamVi = guardStudentScope(g.user.id, body.studentId);
    if (phamVi) return phamVi;

    const profile = findFaceProfile(body.studentId)!;

    if (!profile.hasConsent) {
      return businessRuleViolation(
        'BR-11: sinh viên chưa có bản ghi đồng ý tham gia. Không chụp ảnh, không tạo hồ sơ.',
      );
    }
    /**
     * Ho so bi quan tri vien VO HIEU HOA vi su co (BR-13). GV dang ky lai o day
     * la vuot qua quyet dinh do. Duong dung: quan tri vien xoa ho so (ve
     * NOT_ENROLLED) roi GV moi dang ky lai.
     */
    if (profile.status === FACE_PROFILE_STATUS.DISABLED) {
      return businessRuleViolation(
        'Hồ sơ đang bị quản trị viên vô hiệu hóa. Liên hệ quản trị viên trước khi đăng ký lại.',
      );
    }

    const kichBan = getEnrollmentScenario();
    const quality =
      kichBan === ENROLLMENT_SCENARIO.LOW_QUALITY
        ? 0.52
        : kichBan === ENROLLMENT_SCENARIO.RANDOM
          ? Number((0.55 + Math.random() * 0.42).toFixed(2))
          : 0.91;
    const dat = quality >= NGUONG_CHAT_LUONG;

    if (!dat) {
      /**
       * Anh truot thi XOA ca anh dat truoc do (neu co). Xac nhan phai gan voi
       * lan chup GAN NHAT — nguoi dang dung truoc camera bay gio co the khong con
       * la nguoi cua lan chup cu.
       */
      db.pendingCaptures.delete(profile.studentId);
      return HttpResponse.json({
        quality,
        message: 'Ảnh chưa đạt: thiếu sáng hoặc mặt nghiêng. Mời sinh viên nhìn thẳng rồi chụp lại.',
        duplicateWarning: null,
      });
    }

    const moc = bayGio();
    db.pendingCaptures.set(profile.studentId, {
      quality,
      capturedAt: moc,
      capturedById: g.user.id,
    });
    /**
     * Lan dau (hoac ho so cu da bi thay): chuyen PENDING. Dang ACTIVE thi GIU
     * NGUYEN — UC-18: ho so cu chi doi trang thai khi ho so moi duoc xac nhan.
     */
    if (profile.status !== FACE_PROFILE_STATUS.ACTIVE) {
      profile.status = FACE_PROFILE_STATUS.PENDING;
      profile.updatedAt = moc;
    }

    return HttpResponse.json({
      quality,
      message: 'Ảnh đạt yêu cầu. Đối chiếu thẻ sinh viên rồi bấm xác nhận.',
      duplicateWarning: canhBaoTrung(kichBan, profile.studentId),
    });
  }),

  /** POST /enrollment/confirm — UC-14 buoc 6. BR-11 dong y, BR-14 doi chieu the + chup truc tiep. */
  http.post('*/api/enrollment/confirm', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER]);
    if (!g.ok) return g.response;

    const body = await readJson<{ studentId?: string; identityVerified?: boolean }>(request);
    if (!body?.studentId) return validationError('Chưa chọn sinh viên.');

    const phamVi = guardStudentScope(g.user.id, body.studentId);
    if (phamVi) return phamVi;

    if (body.identityVerified !== true) {
      return businessRuleViolation(
        'BR-14: phải xác nhận đã đối chiếu thẻ sinh viên trước khi kích hoạt hồ sơ.',
      );
    }

    const profile = findFaceProfile(body.studentId)!;

    if (!profile.hasConsent) {
      return businessRuleViolation(
        'BR-11: sinh viên chưa có bản ghi đồng ý tham gia, không kích hoạt được hồ sơ.',
      );
    }

    /**
     * BR-14 — chi ACTIVE sau khi GV xac nhan mot lan chup TRUC TIEP dat yeu cau.
     *
     * Ho so PENDING co san trong seed KHONG du: chup cach day nhieu ngay, nguoi
     * dung truoc mat GV hom nay chua chac la nguoi do. Phai chup lai.
     */
    if (!db.pendingCaptures.has(profile.studentId)) {
      return businessRuleViolation(
        'BR-14: chưa có ảnh đạt yêu cầu được chụp trực tiếp. Chụp ảnh sinh viên rồi mới xác nhận.',
      );
    }

    profile.status = FACE_PROFILE_STATUS.ACTIVE;
    profile.version += 1;
    profile.verifiedByName = g.user.fullName;
    profile.updatedAt = bayGio();
    db.pendingCaptures.delete(profile.studentId);

    audit(
      g.user,
      'FACE_PROFILE_CONFIRM',
      'FaceProfile',
      profile.studentId,
      `${profile.studentCode} · ${profile.fullName}`,
      null,
    );
    return HttpResponse.json(profile);
  }),

  // --- Cau hinh camera phong hoc (UC-20) ---

  /** GET /rooms — Phu luc A.15. Thay o go ma phong o S-22 va S-30 bang o chon. */
  http.get('*/api/rooms', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER, ROLE.ADMIN]);
    if (!g.ok) return g.response;
    return HttpResponse.json(
      ROOMS.map((r) => ({ ...r, hasCameraConfig: db.roomCameraConfigs.some((c) => c.roomId === r.roomId) })),
    );
  }),

  http.get('*/api/rooms/:roomId/camera-config', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER, ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const config = db.roomCameraConfigs.find((c) => c.roomId === String(params.roomId));
    return config ? HttpResponse.json(config) : notFound('Phòng này chưa có cấu hình camera.');
  }),

  /**
   * PUT /rooms/:roomId/camera-config — UC-20. Kiem bang CHINH schema ma form dung
   * (Phu luc A.15): vach qua ngan / qua doc, tham so ngoai khoang, truong la -> 400.
   * Ban ghi dung TUONG MINH tu du lieu da kiem — truoc day `...body` trai sau cung
   * nen body ghi de duoc `createdBy` va ca `roomId`.
   */
  http.put('*/api/rooms/:roomId/camera-config', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.LECTURER]);
    if (!g.ok) return g.response;

    const roomId = String(params.roomId).trim();
    if (!ROOMS.some((r) => r.roomId === roomId)) return notFound('Không có phòng này.');

    /**
     * Phu luc A.15 — dang co buoi BAT theo doi o phong nay thi khong cho doi vach:
     * su kien truoc va sau luc doi se khong cung mot chuan, thoi luong tinh ra vo nghia.
     */
    const dangTheoDoi = db.sessions.find(
      (s) => s.status === SESSION_STATUS.OPEN && s.presenceTrackingEnabled && s.roomId === roomId,
    );
    if (dangTheoDoi) {
      return errorResponse(
        API_ERROR_CODE.CONFLICT,
        `Phòng đang được theo dõi ra/vào trong buổi ${dangTheoDoi.classSectionCode}. Tắt theo dõi hoặc đóng buổi rồi mới sửa cấu hình.`,
      );
    }

    const parsed = updateRoomCameraConfigRequestSchema.safeParse(await readJson<unknown>(request));
    if (!parsed.success) {
      const details: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'body');
        details[key] ??= issue.message;
      }
      return validationError('Cấu hình camera không hợp lệ.', details);
    }

    const next: RoomCameraConfig = { roomId, ...parsed.data, createdBy: g.user.fullName };
    const index = db.roomCameraConfigs.findIndex((c) => c.roomId === roomId);
    if (index >= 0) db.roomCameraConfigs[index] = next;
    else db.roomCameraConfigs.push(next);

    audit(g.user, 'CAMERA_CONFIG_UPDATE', 'RoomCameraConfig', roomId, roomId, null);
    return HttpResponse.json(next);
  }),
];
