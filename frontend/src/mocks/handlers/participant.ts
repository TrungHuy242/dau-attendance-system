import { HttpResponse, http } from 'msw';
import { ATTENDANCE_STATUS, SESSION_STATUS } from '@/shared/constants/attendance';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { EVENT_AUDIENCE, REGISTRATION_STATE } from '@/shared/constants/events';
import { ROLE } from '@/shared/constants/roles';
import { eventStatusAt, registrationState } from '@/shared/utils/events';
import {
  db,
  findEvent,
  findFaceProfile,
  findSession,
  recomputeSessionStats,
  registrationsOf,
  sessionOfEvent,
} from '../db';
import { guard } from '../session';
import { bayGio, suKienRa } from '../suKien';
import { businessRuleViolation, errorResponse, mockDelay, notFound, readJson } from '../utils';
import { EMPTY_PRESENCE } from '@/shared/schemas';
import { luuCauTraLoi } from '../bieuMau';
import type { FormAnswers } from '@/shared/schemas';

/**
 * Endpoint cua NGUOI THAM GIA — chi du lieu CUA CHINH MINH. Khong co tham so id nguoi
 * o bat ky endpoint nao: danh tinh lay tu token (CLAUDE.md muc 6).
 *
 * Nguoi quan ly su kien CUNG la nguoi tham gia (vai tro cong don) nen di qua duoc day.
 */
export const participantHandlers = [
  /** GET /me/attendance — ket qua cua minh o cac su kien da DONG / DA XAC NHAN phien. */
  http.get('*/api/me/attendance', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.PARTICIPANT]);
    if (!g.ok) return g.response;

    // Khong thay phien dang mo: ket qua con chay thi chua phai ket qua.
    const phienDaDong = new Set(db.sessions.filter((s) => s.status !== SESSION_STATUS.OPEN).map((s) => s.id));
    const rows = db.attendance
      .filter((r) => r.participantId === g.user.id && phienDaDong.has(r.sessionId))
      .map((r) => {
        const s = findSession(r.sessionId)!;
        return {
          record: r,
          session: {
            id: s.id,
            eventId: s.eventId,
            eventCode: s.eventCode,
            eventName: s.eventName,
            openedAt: s.openedAt,
            status: s.status,
          },
        };
      })
      .sort((a, b) => b.session.openedAt.localeCompare(a.session.openedAt));
    return HttpResponse.json(rows);
  }),

  http.get('*/api/me/sessions/:id', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.PARTICIPANT]);
    if (!g.ok) return g.response;

    const sessionId = String(params.id);
    const record = db.attendance.find((r) => r.sessionId === sessionId && r.participantId === g.user.id);
    // 404 chu khong phai 403: khong lo cho nguoi dung biet phien do co ton tai hay khong.
    if (!record) return notFound('Không tìm thấy kết quả của bạn ở sự kiện này.');
    return HttpResponse.json({ session: findSession(sessionId)!, record });
  }),

  /** GET /me/face-profile — CHI trang thai ho so cua chinh minh (BR-27). */
  http.get('*/api/me/face-profile', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.PARTICIPANT]);
    if (!g.ok) return g.response;
    const profile = findFaceProfile(g.user.id);
    return profile ? HttpResponse.json(profile) : notFound('Chưa có hồ sơ khuôn mặt.');
  }),

  /** GET /me/registrations — su kien minh da dang ky (MH-30 dung o dot sau). */
  http.get('*/api/me/registrations', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.PARTICIPANT]);
    if (!g.ok) return g.response;
    const rows = db.registrations
      .filter((r) => r.participantId === g.user.id)
      .map((r) => ({ registrationId: r.id, registeredAt: r.registeredAt, event: suKienRa(findEvent(r.eventId)!) }));
    return HttpResponse.json(rows);
  }),

  /**
   * POST /events/:id/registrations — danh tinh tu TOKEN, body rong (CLAUDE.md muc 6).
   *  - BR-07: su kien Da cong bo hoac Dang dien ra, chua qua han, con cho; moi nguoi mot lan.
   *  - BR-06: su kien NOI BO chi cho email thuoc ten mien noi bo DA XAC NHAN.
   *    Su kien CONG KHAI khong bat dieu kien email.
   */
  http.post('*/api/events/:id/registrations', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.PARTICIPANT]);
    if (!g.ok) return g.response;

    const e = findEvent(String(params.id));
    if (!e || !e.publishedAt) return notFound('Không tìm thấy sự kiện.');

    // Cung ham FE dung de hien nhan "Dang nhan dang ky / Het han / Da du cho" — khong lech nhau.
    const dangKy = registrationsOf(e.id);
    const tinhTrang = registrationState(
      { status: eventStatusAt(e, Date.now()), capacity: e.capacity, registeredCount: dangKy.length, registrationDeadline: e.registrationDeadline },
      Date.now(),
    );
    if (tinhTrang === null) return businessRuleViolation('Sự kiện không còn nhận đăng ký.');
    if (tinhTrang === REGISTRATION_STATE.DEADLINE_PASSED) return businessRuleViolation('Đã quá hạn đăng ký.');
    if (e.audience === EVENT_AUDIENCE.INTERNAL) {
      if (g.user.isGuest) {
        return businessRuleViolation('Sự kiện nội bộ trường: chỉ tài khoản trường cấp đăng ký được.');
      }
      if (!g.user.emailVerified) {
        return businessRuleViolation('Sự kiện nội bộ trường: xác nhận email trước khi đăng ký.');
      }
    }
    if (dangKy.some((r) => r.participantId === g.user.id)) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Bạn đã đăng ký sự kiện này.');
    }
    if (tinhTrang === REGISTRATION_STATE.FULL) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Sự kiện đã đủ chỗ.');
    }
    // BR-83: kiem cau tra loi bieu mau (body khong bat buoc — su kien khong co bieu mau thi dang ky mot cham).
    const than = await readJson<{ formAnswers?: FormAnswers }>(request);
    const traLoi = luuCauTraLoi(e.registrationForm, than?.formAnswers);
    if (!traLoi.ok) return traLoi.response;

    const reg = {
      id: `reg-${e.id.slice(3)}-${Date.now().toString(36)}`,
      eventId: e.id,
      participantId: g.user.id,
      registeredAt: bayGio(),
      contactConsent: false,
      contactConsentedAt: null,
      formAnswers: traLoi.value,
    };
    db.registrations.push(reg);

    // Khop backend register_event: da co phien va phien CHUA xac nhan thi tao kem ban ghi ABSENT.
    const phien = sessionOfEvent(e.id);
    if (phien && phien.status !== SESSION_STATUS.CONFIRMED) {
      db.attendance.push({
        id: `att-${phien.id.slice(4)}-${Date.now().toString(36)}`,
        sessionId: phien.id,
        participantId: g.user.id,
        fullName: g.user.fullName,
        organization: g.user.organization,
        studentCode: g.user.studentCode,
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
      recomputeSessionStats(phien.id);
    }

    return HttpResponse.json({ registrationId: reg.id, registeredAt: reg.registeredAt, event: suKienRa(e, g.user) }, { status: 201 });
  }),

  /**
   * DELETE /events/:id/registrations/me — BR-34: huy TRUOC han dang ky, cho tra lai ngay.
   * Ly do: su kien gioi han cho ma khong cho huy thi bao day trong khi thuc te con trong.
   */
  http.delete('*/api/events/:id/registrations/me', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.PARTICIPANT]);
    if (!g.ok) return g.response;

    const e = findEvent(String(params.id));
    if (!e) return notFound('Không tìm thấy sự kiện.');
    const i = db.registrations.findIndex((r) => r.eventId === e.id && r.participantId === g.user.id);
    if (i < 0) return notFound('Bạn chưa đăng ký sự kiện này.');
    if (Date.now() > Date.parse(e.registrationDeadline)) {
      return businessRuleViolation('Đã quá hạn đăng ký, không hủy được nữa.');
    }
    // Khop backend (sua 31/10/2026): da check-in hoac dang cho xac minh -> 409; ban ghi chua co nguon thi xoa theo.
    const phien = sessionOfEvent(e.id);
    if (phien) {
      const banGhi = db.attendance.find((a) => a.sessionId === phien.id && a.participantId === g.user.id);
      const dangCho = db.identityVerifications.some((v) => v.sessionId === phien.id && v.participantId === g.user.id && v.status === 'PENDING');
      if ((banGhi && banGhi.source !== null) || dangCho) {
        return errorResponse(API_ERROR_CODE.CONFLICT, 'Bạn đã check-in sự kiện này, không hủy đăng ký được.');
      }
      // Khop backend (B11): ket qua da xac nhan chi doi qua sua ket qua co ly do
      if (banGhi && phien.status === SESSION_STATUS.CONFIRMED) {
        return errorResponse(API_ERROR_CODE.CONFLICT, 'Phiên check-in đã xác nhận, không hủy đăng ký được.');
      }
      if (banGhi) db.attendance = db.attendance.filter((a) => a !== banGhi);
    }
    db.registrations.splice(i, 1);
    return new HttpResponse(null, { status: 204 });
  }),
];
