import { LIVENESS_MODE } from '@/shared/constants/attendance';
import { HttpResponse, http } from 'msw';
import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_STATUS,
  FACE_CORRECTION_KIND,
  MANUAL_REASON,
  MANUAL_REASON_LABEL,
  SESSION_STATUS,
  type FaceCorrectionKind,
  type ManualReason,
} from '@/shared/constants/attendance';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { EVENT_STATUS, EVENT_TEAM } from '@/shared/constants/events';
import { ROLE } from '@/shared/constants/roles';
import { eventFormSchema, type AttendanceRecord, type EventForm, type RegistrationRow, type Session, type User } from '@/shared/schemas';
import { CHECKIN_WINDOW, checkinWindow, eventStatusAt } from '@/shared/utils/events';
import { primaryRole } from '@/shared/utils/roles';
import type { EventRecord } from '../data';
import {
  appendAuditLog,
  db,
  findEvent,
  findFaceProfile,
  findSession,
  findUser,
  nhanTaiSuKien,
  recomputeSessionStats,
  registrationsOf,
  sessionOfEvent,
} from '../db';
import { guard, guardEventScope, guardSessionScope } from '../session';
import { bayGio, suKienRa, tuDongDongPhien } from '../suKien';
import {
  businessRuleViolation,
  errorResponse,
  forbidden,
  lyDoTuyChon,
  mockDelay,
  notFound,
  readJson,
  validationError,
} from '../utils';
import { EMPTY_PRESENCE } from '@/shared/schemas';
import { bieuMauMoi } from '../bieuMau';
import { STANDARD_FIELD_LABEL, STANDARD_FIELD_ORDER } from '@/shared/constants/registrationForm';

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

const nhan = (e: EventRecord) => `${e.code} · ${e.name}`;

/** Loi kiem form -> 400 kem chi tiet theo truong, dung CHINH schema ma form dung. */
function docForm(body: unknown): { ok: true; values: EventForm } | { ok: false; res: Response } {
  // Khop may chu: payload cu khong co hai truong moi (docs/09) -> coi la null, khong tu choi.
  const coMacDinh = body && typeof body === 'object' ? { minPresencePercent: null, registrationForm: null, ...body } : body;
  const parsed = eventFormSchema.safeParse(coMacDinh);
  if (parsed.success) return { ok: true, values: parsed.data };
  const details: Record<string, string> = {};
  for (const issue of parsed.error.issues) details[String(issue.path[0] ?? 'body')] ??= issue.message;
  return { ok: false, res: validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', details) };
}

const moc = (iso: string) => new Date(Date.parse(iso)).toISOString().replace(/\.\d{3}Z$/, '+00:00');

export const organizerHandlers = [
  /** GET /organizer/events — MH-20: su kien CUA MINH, ca ban nhap; moi nhat truoc. */
  http.get('*/api/organizer/events', async ({ request }) => {
    await mockDelay();
    // Mo cho moi tai khoan (docs/09 muc 6): khong thuoc ban nao thi danh sach rong.
    const g = guard(request);
    if (!g.ok) return g.response;
    const memberEventIds = new Set(
      db.eventMembers.filter((m) => m.userId === g.user.id).map((m) => m.eventId),
    );
    const rows = db.events
      .filter((e) => e.organizerId === g.user.id || memberEventIds.has(e.id))
      .slice()
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
      .map((e) => suKienRa(e, g.user));
    return HttpResponse.json(rows);
  }),

  /** POST /events — MH-21: tao BAN NHAP. Chi ORGANIZER (BR-05); Admin khong tao. */
  http.post('*/api/events', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER], { chiQuanLy: true });
    if (!g.ok) return g.response;
    const f = docForm(await readJson<unknown>(request));
    if (!f.ok) return f.res;

    const so = db.events.length + 1;
    const e: EventRecord = {
      id: `ev-${String(so).padStart(2, '0')}-${Date.now().toString(36)}`,
      code: `SK-2026-${String(so).padStart(3, '0')}`,
      ...f.values,
      startsAt: moc(f.values.startsAt),
      endsAt: moc(f.values.endsAt),
      registrationDeadline: moc(f.values.registrationDeadline),
      publishedAt: null,
      organizerId: g.user.id,
      organizerName: g.user.fullName,
      createdAt: bayGio(),
      hasGifts: f.values.hasGifts ?? false,
      giftQuantity: f.values.hasGifts ? (f.values.giftQuantity ?? null) : null,
      registrationForm: bieuMauMoi(null, f.values.registrationForm),
    };
    db.events.push(e);
    audit(g.user, 'EVENT_CREATE', 'Event', e.id, nhan(e), null);
    return HttpResponse.json(suKienRa(e, g.user), { status: 201 });
  }),

  http.get('*/api/events/:id', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER, ROLE.ADMIN]);
    if (!g.ok) return g.response;
    const scope = guardEventScope(g.user, String(params.id), [EVENT_TEAM.OPERATIONS, EVENT_TEAM.GUESTS]);
    if (scope) return scope;
    return HttpResponse.json(suKienRa(findEvent(String(params.id))!, g.user));
  }),

  /**
   * PATCH /events/:id — BR-33. Sau khi CONG BO van sua duoc, nhung doi THOI GIAN hoac
   * DIA DIEM bat buoc ly do va ghi nhat ky; khong ha so cho thap hon so da dang ky.
   */
  http.patch('*/api/events/:id', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const scope = guardEventScope(g.user, String(params.id));
    if (scope) return scope;

    const e = findEvent(String(params.id))!;
    if (eventStatusAt(e, Date.now()) === EVENT_STATUS.ENDED) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Sự kiện đã kết thúc, không sửa được nữa.');
    }
    const body = await readJson<{ values?: unknown; reason?: string }>(request);
    const f = docForm(body?.values);
    if (!f.ok) return f.res;
    const v = f.values;

    const soDangKy = registrationsOf(e.id).length;
    if (v.capacity !== null && v.capacity < soDangKy) {
      return errorResponse(API_ERROR_CODE.CONFLICT, `Đã có ${soDangKy} người đăng ký, không hạ số chỗ thấp hơn.`, {
        capacity: `Tối thiểu ${soDangKy}`,
      });
    }

    const daPhat = (db.giftReceipts ?? []).filter((r) => r.eventId === e.id).length;
    if (e.hasGifts && !v.hasGifts && daPhat > 0) {
      return businessRuleViolation('Đã phát quà, không tắt được.');
    }
    if (v.giftQuantity !== null && v.giftQuantity !== undefined && v.giftQuantity < daPhat) {
      return businessRuleViolation(
        `Số lượng quà mới (${v.giftQuantity}) không được nhỏ hơn số quà đã phát (${daPhat}).`,
      );
    }

    // Khop backend (B10): da mo phien thi gio bat dau khoa, gio ket thuc chi duoc keo dai.
    if (sessionOfEvent(e.id)) {
      if (Date.parse(v.startsAt) !== Date.parse(e.startsAt)) {
        return validationError('Đã mở phiên check-in — không đổi được giờ bắt đầu.', { startsAt: 'Đã mở phiên check-in — không đổi được giờ bắt đầu.' });
      }
      if (Date.parse(v.endsAt) < Date.parse(e.endsAt)) {
        return validationError('Đã mở phiên check-in — chỉ được kéo dài giờ kết thúc, không sửa sớm hơn.', {
          endsAt: 'Đã mở phiên check-in — chỉ được kéo dài giờ kết thúc, không sửa sớm hơn.',
        });
      }
    }

    const doiGioHoacNoi =
      Date.parse(v.startsAt) !== Date.parse(e.startsAt) ||
      Date.parse(v.endsAt) !== Date.parse(e.endsAt) ||
      v.venueName.trim() !== e.venueName;
    const lyDo = body?.reason?.trim() ?? '';
    if (e.publishedAt && doiGioHoacNoi && lyDo.length < MIN_REASON) {
      return validationError('Đổi thời gian hoặc địa điểm sau khi công bố bắt buộc nhập lý do.', {
        reason: `Nhập lý do, tối thiểu ${MIN_REASON} ký tự`,
      });
    }

    Object.assign(e, {
      ...v,
      startsAt: moc(v.startsAt),
      endsAt: moc(v.endsAt),
      registrationDeadline: moc(v.registrationDeadline),
      hasGifts: v.hasGifts,
      giftQuantity: v.hasGifts ? (v.giftQuantity ?? null) : null,
      registrationForm: bieuMauMoi(e.registrationForm, v.registrationForm),
    });
    audit(g.user, 'EVENT_UPDATE', 'Event', e.id, nhan(e), e.publishedAt && doiGioHoacNoi ? lyDo : null);
    return HttpResponse.json(suKienRa(e, g.user));
  }),

  /** DELETE /events/:id — CHI ban nhap, CHI chu su kien (docs/04 muc 5.1). */
  http.delete('*/api/events/:id', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const scope = guardEventScope(g.user, String(params.id));
    if (scope) return scope;
    const e = findEvent(String(params.id))!;
    if (e.publishedAt) {
      return businessRuleViolation('Chỉ xóa được bản nháp. Sự kiện đã công bố không xóa được — hãy sửa thông tin nếu cần.');
    }
    audit(g.user, 'EVENT_DELETE', 'Event', e.id, nhan(e), null);
    db.events = db.events.filter((x) => x.id !== e.id);
    return new HttpResponse(null, { status: 204 });
  }),

  /** POST /events/:id/publish — DRAFT -> Mo dang ky. Chi ban nhap, gio bat dau o tuong lai. */
  http.post('*/api/events/:id/publish', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const scope = guardEventScope(g.user, String(params.id));
    if (scope) return scope;

    const e = findEvent(String(params.id))!;
    if (e.publishedAt) return errorResponse(API_ERROR_CODE.CONFLICT, 'Sự kiện đã được công bố.');
    if (Date.parse(e.startsAt) <= Date.now()) {
      return businessRuleViolation('Giờ bắt đầu đã qua. Sửa thời gian trước khi công bố.');
    }
    e.publishedAt = bayGio();
    audit(g.user, 'EVENT_PUBLISH', 'Event', e.id, nhan(e), null);
    return HttpResponse.json(suKienRa(e, g.user));
  }),

  /**
   * GET /events/:id/registrations — MH-22. Ho so khuon mat CHI co TRANG THAI (BR-27).
   * Nguoi quan ly thay MSSV day du o day (man hinh rieng, khong quay ve dam dong).
   */
  http.get('*/api/events/:id/registrations', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER, ROLE.ADMIN]);
    if (!g.ok) return g.response;
    const scope = guardEventScope(g.user, String(params.id), [EVENT_TEAM.OPERATIONS, EVENT_TEAM.GUESTS]);
    if (scope) return scope;

    const isOps = db.eventMembers.some(
      (m) => m.eventId === String(params.id) && m.userId === g.user.id && m.team === EVENT_TEAM.OPERATIONS,
    );

    const rows: RegistrationRow[] = registrationsOf(String(params.id)).map((r) => {
      const u = findUser(r.participantId)!;
      return {
        id: r.id,
        eventId: r.eventId,
        participantId: u.id,
        fullName: u.fullName,
        email: isOps ? null : u.email,
        organization: u.organization,
        studentCode: u.studentCode,
        registeredAt: r.registeredAt,
        faceProfileStatus: findFaceProfile(u.id)?.status ?? 'NOT_ENROLLED',
        contactConsent: r.contactConsent ?? false,
        // BR-84: Nhom Check-in khong thay cau tra loi (nhu khong thay email).
        formAnswers: isOps ? null : (r.formAnswers ?? null),
      };
    });
    return HttpResponse.json(rows);
  }),

  /** GET /events/:id/registrations/export — CSV dang ky kem cau tra loi (Truong ban + Nhom Moi khach, BR-85). */
  http.get('*/api/events/:id/registrations/export', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const scope = guardEventScope(g.user, String(params.id), [EVENT_TEAM.GUESTS]);
    if (scope) return scope;
    const e = findEvent(String(params.id))!;
    const cfg = e.registrationForm ?? null;
    const cot = cfg
      ? [
          ...STANDARD_FIELD_ORDER.filter((k) => (cfg.fields[k] ?? 'OFF') !== 'OFF').map((k) => ({ k: `field.${k}`, t: STANDARD_FIELD_LABEL[k] })),
          ...cfg.questions.map((q) => ({ k: `question.${q.id}`, t: q.label })),
        ]
      : [];
    const dong = [['Họ tên', 'Email', 'Đơn vị', 'Số điện thoại', 'MSSV', 'Đăng ký lúc', 'Đồng ý nhận email', ...cot.map((c) => c.t)].join(',')];
    for (const r of registrationsOf(e.id)) {
      const u = findUser(r.participantId)!;
      const gt = (k: string) => {
        const [loai, ten] = k.split('.') as [string, string];
        const v = loai === 'field' ? r.formAnswers?.fields[ten] : r.formAnswers?.answers[ten];
        return Array.isArray(v) ? v.join('; ') : (v ?? '');
      };
      dong.push([u.fullName, u.email, u.organization, '', u.studentCode ?? '', r.registeredAt, r.contactConsent ? 'Có' : 'Không', ...cot.map((c) => gt(c.k))].join(','));
    }
    return new HttpResponse('\ufeff' + dong.join('\r\n'), {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="dang-ky-' + e.code + '.csv"' },
    });
  }),

  /**
   * DELETE /events/:id/registrations/:registrationId/contact-consent — Go dong y nhan email (chi Truong ban va GUESTS).
   */
  http.delete('*/api/events/:id/registrations/:registrationId/contact-consent', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const scope = guardEventScope(g.user, String(params.id), [EVENT_TEAM.GUESTS]);
    if (scope) return scope;

    const e = findEvent(String(params.id))!;
    const body = await readJson<{ reason?: string }>(request);
    const reason = body?.reason?.trim() ?? '';
    // Backend: ContactConsentWithdrawRequest.reason max_length = MAX_TEXT_LENGTH (255) va toi thieu 5 ky tu -> 400.
    if (reason.length > 255) {
      return validationError('Lý do tối đa 255 ký tự.', { reason: 'Tối đa 255 ký tự' });
    }
    if (reason.length < MIN_REASON) {
      return validationError('Lý do gỡ đồng ý tối thiểu 5 ký tự.', {
        reason: `Nhập lý do, tối thiểu ${MIN_REASON} ký tự`,
      });
    }

    const reg = db.registrations.find(
      (r) => r.id === String(params.registrationId) && r.eventId === e.id,
    );
    if (!reg) {
      return notFound('Không tìm thấy bản ghi đăng ký.');
    }
    if (!reg.contactConsent) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Người này chưa đồng ý nhận email.');
    }

    reg.contactConsent = false;
    reg.contactConsentedAt = null;

    const u = findUser(reg.participantId);
    const tenNguoi = u?.fullName ?? 'Người tham gia';
    appendAuditLog({
      actorName: g.user.fullName,
      actorRole: primaryRole(g.user.roles),
      action: 'CONTACT_CONSENT_WITHDRAW',
      targetType: 'Event',
      targetId: e.id,
      targetLabel: `${e.code} · ${e.name}`,
      reason: `${tenNguoi}: ${reason}`,
    });

    return new HttpResponse(null, { status: 204 });
  }),

  /**
   * POST /events/:id/session — mo phien check-in. Moi su kien MOT phien (BR-10).
   * BR-11: chi trong khung [bat dau - 30 phut, ket thuc]; som hon -> 422 kem gio mo.
   * docs/04 muc 5.3: su kien DA KET THUC ma chua co phien -> lap phien o trang thai
   * DA DONG, de nguoi quan ly check-in thu cong va xac nhan (hong thiet bi ca su kien).
   */
  http.post('*/api/events/:id/session', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const scope = guardEventScope(g.user, String(params.id), [EVENT_TEAM.OPERATIONS]);
    if (scope) return scope;

    const e = findEvent(String(params.id))!;
    if (!e.publishedAt) return businessRuleViolation('Sự kiện còn là bản nháp. Công bố trước khi mở phiên.');
    if (sessionOfEvent(e.id)) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Sự kiện này đã có phiên check-in. Mỗi sự kiện chỉ một phiên.');
    }
    const khung = checkinWindow(e, Date.now());
    if (khung.state === CHECKIN_WINDOW.TOO_EARLY) {
      const gio = new Date(khung.opensAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
      return businessRuleViolation(`Chưa tới giờ mở check-in. Mở được từ ${gio} (30 phút trước giờ bắt đầu).`);
    }

    const sauKetThuc = khung.state === CHECKIN_WINDOW.ENDED;
    const dangKy = registrationsOf(e.id);
    const luc = bayGio();
    const session: Session = {
      id: `ses-${String(db.sessions.length + 1).padStart(2, '0')}-${Date.now().toString(36)}`,
      eventId: e.id,
      eventCode: e.code,
      eventName: e.name,
      // Chup lai nguoi mo phien (BR-09): doi nguoi quan ly ve sau khong sua nguoc.
      organizerId: g.user.id,
      organizerName: g.user.fullName,
      status: sauKetThuc ? SESSION_STATUS.CLOSED : SESSION_STATUS.OPEN,
      openedAt: luc,
      closedAt: sauKetThuc ? luc : null,
      confirmedAt: null,
      stats: { total: dangKy.length, present: 0, absent: dangKy.length, byFace: 0, byManual: 0, inside: 0, checkedOut: 0 },
      livenessModeIn: LIVENESS_MODE.ACTION,
      livenessModeOut: LIVENESS_MODE.ACTION,
      checkoutEnabled: false, // BR-79: phien moi chi check-in
    };
    db.sessions.push(session);

    // Moi nguoi dang ky mot ban ghi rong, cho check-in (BR-14: toi da 1 ban ghi/su kien).
    dangKy.forEach((r, i) => {
      const u = findUser(r.participantId)!;
      db.attendance.push({
        id: `${session.id}-${String(i + 1).padStart(3, '0')}`,
        sessionId: session.id,
        participantId: u.id,
        fullName: u.fullName,
        organization: u.organization,
        studentCode: u.studentCode,
        status: ATTENDANCE_STATUS.ABSENT,
        source: null,
        manualReason: null,
        reasonNote: null,
        similarityScore: null,
        livenessPassed: null,
        recordedAt: null,
        hasCorrections: false,
        identityVerified: false,
        ...EMPTY_PRESENCE,
      });
    });

    audit(g.user, 'SESSION_OPEN', 'Session', session.id, nhan(e), null);
    return HttpResponse.json(session, { status: 201 });
  }),

  http.get('*/api/sessions/:id', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER, ROLE.ADMIN]);
    if (!g.ok) return g.response;
    const scope = guardSessionScope(g.user, String(params.id), [EVENT_TEAM.OPERATIONS, EVENT_TEAM.GUESTS]);
    if (scope) return scope;
    tuDongDongPhien(String(params.id));
    return HttpResponse.json(findSession(String(params.id)));
  }),

  http.get('*/api/sessions/:id/attendance', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER, ROLE.ADMIN]);
    if (!g.ok) return g.response;
    const scope = guardSessionScope(g.user, String(params.id), [EVENT_TEAM.OPERATIONS, EVENT_TEAM.GUESTS]);
    if (scope) return scope;
    return HttpResponse.json(db.attendance.filter((r) => r.sessionId === String(params.id)));
  }),

  /** POST /sessions/:id/attendance/manual — BR-17: bat buoc nguyen nhan + ly do; BR-18: khong cho chinh minh. */
  http.post('*/api/sessions/:id/attendance/manual', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;

    const sessionId = String(params.id);
    const scope = guardSessionScope(g.user, sessionId, [EVENT_TEAM.OPERATIONS]);
    if (scope) return scope;

    tuDongDongPhien(sessionId);
    const session = findSession(sessionId)!;
    if (session.status === SESSION_STATUS.CONFIRMED) {
      return errorResponse(
        API_ERROR_CODE.SESSION_CLOSED,
        'Phiên đã xác nhận. Dùng chức năng sửa kết quả kèm lý do.',
      );
    }

    const body = await readJson<{
      participantId?: string;
      manualReason?: ManualReason;
      reasonNote?: string;
    }>(request);

    const details: Record<string, string> = {};
    if (!body?.participantId) details.participantId = 'Chưa chọn người tham gia';
    if (!body?.manualReason || !(body.manualReason in MANUAL_REASON)) {
      details.manualReason = 'Chọn một nguyên nhân';
    }
    // N12: ly do chu tuy chon — nguyen nhan da du.
    const ghiChu = lyDoTuyChon(body?.reasonNote);
    if (ghiChu.loi) details.reasonNote = ghiChu.loi;
    if (Object.keys(details).length > 0) {
      return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', details);
    }

    /**
     * BR-18 — nguoi quan ly KHONG check-in thu cong cho CHINH MINH (xung dot loi ich).
     * Chan o may chu: FE an lua chon chi la giao dien (CLAUDE.md muc 6).
     */
    if (body!.participantId === g.user.id) {
      return forbidden('Không tự check-in thủ công cho chính mình ở sự kiện mình quản lý.');
    }

    const record = db.attendance.find(
      (r) => r.sessionId === sessionId && r.participantId === body!.participantId,
    );
    if (!record) return notFound('Người này không có trong danh sách đăng ký của sự kiện.');

    record.status = ATTENDANCE_STATUS.PRESENT;
    record.source = ATTENDANCE_SOURCE.MANUAL;
    record.manualReason = body!.manualReason!;
    record.reasonNote = ghiChu.giaTri;
    // BR-17: diem tuong dong phai null khi check-in thu cong.
    record.similarityScore = null;
    record.livenessPassed = null;
    record.recordedAt = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');
    record.inside = true;
    recomputeSessionStats(sessionId);

    audit(
      g.user,
      'ATTENDANCE_MANUAL',
      'AttendanceRecord',
      record.id,
      nhanTaiSuKien(sessionId, record.fullName, record.organization),
      record.reasonNote ?? MANUAL_REASON_LABEL[record.manualReason!],
    );
    return HttpResponse.json(record);
  }),

  http.post('*/api/sessions/:id/close', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const scope = guardSessionScope(g.user, String(params.id), [EVENT_TEAM.OPERATIONS]);
    if (scope) return scope;

    const session = findSession(String(params.id))!;
    if (session.status !== SESSION_STATUS.OPEN) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Phiên này không ở trạng thái đang mở.');
    }
    session.status = SESSION_STATUS.CLOSED;
    session.closedAt = bayGio();

    audit(g.user, 'SESSION_CLOSE', 'Session', session.id, `${session.eventCode} · ${session.eventName}`, null);
    return HttpResponse.json(session);
  }),

  /** POST /sessions/:id/confirm — UC-16: xac nhan danh sach, chi phien da dong. */
  http.post('*/api/sessions/:id/confirm', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;

    const sessionId = String(params.id);
    const scope = guardSessionScope(g.user, sessionId);
    if (scope) return scope;

    tuDongDongPhien(sessionId);
    const session = findSession(sessionId)!;
    if (session.status !== SESSION_STATUS.CLOSED) {
      return errorResponse(
        API_ERROR_CODE.CONFLICT,
        'Chỉ xác nhận được phiên đã đóng và chưa xác nhận.',
      );
    }

    session.status = SESSION_STATUS.CONFIRMED;
    session.confirmedAt = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');
    recomputeSessionStats(sessionId);

    audit(g.user, 'SESSION_CONFIRM', 'Session', session.id, `${session.eventCode} · ${session.eventName}`, null);
    return HttpResponse.json(session);
  }),

  /** PATCH /attendance/:recordId — BR-19: thieu `reason` thi 422; BR-18: khong sua ban ghi cua chinh minh. */
  http.patch('*/api/attendance/:recordId', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;

    const record = db.attendance.find((r) => r.id === String(params.recordId));
    if (!record) return notFound('Không tìm thấy kết quả check-in.');

    const scope = guardSessionScope(g.user, record.sessionId);
    if (scope) return scope;

    // BR-18 — cung loai xung dot loi ich voi check-in thu cong: khong sua ket qua cua chinh minh.
    if (record.participantId === g.user.id) {
      return forbidden('Không tự sửa kết quả của chính mình ở sự kiện mình quản lý.');
    }

    const body = await readJson<{
      status?: AttendanceRecord['status'];
      manualReason?: string;
      faceCorrectionKind?: string;
      reason?: string;
    }>(request);

    if (!body?.reason || body.reason.trim().length < MIN_REASON) {
      return businessRuleViolation(
        'BR-19: mọi lần sửa kết quả đều bắt buộc có lý do, tối thiểu 5 ký tự.',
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
     * BR-19 — hai ca can them mot lua chon co cau truc, ngoai chu ly do.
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
      return validationError('Chuyển sang Có mặt phải chọn nguyên nhân check-in thủ công.', {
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
       * Vang -> Co mat ma chua co nguon: thanh THU CONG voi DUNG nguyen nhan nguoi quan ly chon.
       * Co mat -> Vang thi GIU nguon cu: dau vet "he thong da ghi nhan roi nguoi quan ly sua lai".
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
        record.inside = true;
      }
      // Khop may chu: nguoi bi sua thanh Vang khong con "o trong" (tom tat ra / vao rong).
      if (record.status !== ATTENDANCE_STATUS.PRESENT) record.inside = false;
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
      nhanTaiSuKien(record.sessionId, record.fullName, record.organization),
      body.reason!.trim(),
    );
    return HttpResponse.json(record);
  }),

  http.get('*/api/attendance/:recordId/changes', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER, ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const record = db.attendance.find((r) => r.id === String(params.recordId));
    if (!record) return notFound('Không tìm thấy kết quả check-in.');
    const scope = guardSessionScope(g.user, record.sessionId, [EVENT_TEAM.OPERATIONS, EVENT_TEAM.GUESTS]);
    if (scope) return scope;

    return HttpResponse.json(db.attendanceChanges.filter((c) => c.recordId === record.id));
  }),

];
