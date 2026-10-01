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
import { ROLE } from '@/shared/constants/roles';
import type { AttendanceRecord, Session, User } from '@/shared/schemas';
import { primaryRole } from '@/shared/utils/roles';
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

const audit = (
  user: User,
  action: string,
  targetType: string,
  targetId: string,
  targetLabel: string,
  reason: string | null,
) =>
  appendAuditLog({
    actorName: user.fullName,
    actorRole: primaryRole(user.roles),
    action,
    targetType,
    targetId,
    targetLabel,
    reason,
  });

/** Moc thoi gian hien tai theo dung dinh dang cua hop dong. */
const bayGio = () => new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');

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
    const g = guard(request, [ROLE.ORGANIZER]);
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
    const g = guard(request, [ROLE.ORGANIZER, ROLE.ADMIN]);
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
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;

    const body = await readJson<{ classSectionId?: string }>(request);

    if (!body?.classSectionId) return validationError('Chưa chọn lớp học phần.');

    const scope = guardClassScope(g.user, body.classSectionId);
    if (scope) return scope;

    const alreadyOpen = db.sessions.some(
      (s) => s.classSectionId === body.classSectionId && s.status === SESSION_STATUS.OPEN,
    );
    if (alreadyOpen) {
      return errorResponse(
        API_ERROR_CODE.CONFLICT,
        'Lớp này đang có một buổi điểm danh chưa đóng. Đóng buổi đó trước khi mở buổi mới.',
      );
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
      status: SESSION_STATUS.OPEN,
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
        similarityScore: null,
        livenessPassed: null,
        recordedAt: null,
        hasCorrections: false,
      });
    });

    audit(g.user, 'SESSION_OPEN', 'Session', session.id, `${cls.code} · ${session.id}`, null);
    return HttpResponse.json(session, { status: 201 });
  }),

  http.get('*/api/sessions/:id', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER, ROLE.ADMIN]);
    if (!g.ok) return g.response;
    const scope = guardSessionScope(g.user, String(params.id));
    if (scope) return scope;
    return HttpResponse.json(findSession(String(params.id)));
  }),

  http.get('*/api/sessions/:id/attendance', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER, ROLE.ADMIN]);
    if (!g.ok) return g.response;
    const scope = guardSessionScope(g.user, String(params.id));
    if (scope) return scope;
    return HttpResponse.json(db.attendance.filter((r) => r.sessionId === String(params.id)));
  }),

  /** POST /sessions/:id/attendance/manual — BR-06: bat buoc nguyen nhan + ly do. */
  http.post('*/api/sessions/:id/attendance/manual', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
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
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const scope = guardSessionScope(g.user, String(params.id));
    if (scope) return scope;

    const session = findSession(String(params.id))!;
    if (session.status !== SESSION_STATUS.OPEN) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Buổi này không ở trạng thái đang mở.');
    }
    session.status = SESSION_STATUS.CLOSED;
    session.closedAt = bayGio();

    audit(g.user, 'SESSION_CLOSE', 'Session', session.id, session.classSectionCode, null);
    return HttpResponse.json(session);
  }),

  /** POST /sessions/:id/confirm — UC-16: xac nhan danh sach, chi buoi da dong. */
  http.post('*/api/sessions/:id/confirm', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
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

    session.status = SESSION_STATUS.CONFIRMED;
    session.confirmedAt = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');
    recomputeSessionStats(sessionId);

    audit(g.user, 'SESSION_CONFIRM', 'Session', session.id, session.classSectionCode, null);
    return HttpResponse.json(session);
  }),

  /** PATCH /attendance/:recordId — BR-07: thieu `reason` thi 422. */
  http.patch('*/api/attendance/:recordId', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;

    const record = db.attendance.find((r) => r.id === String(params.recordId));
    if (!record) return notFound('Không tìm thấy bản ghi điểm danh.');

    const scope = guardSessionScope(g.user, record.sessionId);
    if (scope) return scope;

    const body = await readJson<{
      status?: AttendanceRecord['status'];
      manualReason?: string;
      faceCorrectionKind?: string;
      reason?: string;
    }>(request);

    if (!body?.reason || body.reason.trim().length < MIN_REASON) {
      return businessRuleViolation(
        'BR-07: mọi lần sửa kết quả điểm danh đều bắt buộc có lý do, tối thiểu 5 ký tự.',
      );
    }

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
    const g = guard(request, [ROLE.ORGANIZER, ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const record = db.attendance.find((r) => r.id === String(params.recordId));
    if (!record) return notFound('Không tìm thấy bản ghi điểm danh.');
    const scope = guardSessionScope(g.user, record.sessionId);
    if (scope) return scope;

    return HttpResponse.json(db.attendanceChanges.filter((c) => c.recordId === record.id));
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
    const g = guard(request, [ROLE.ORGANIZER]);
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
    const g = guard(request, [ROLE.ORGANIZER]);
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

];
