import { HttpResponse, http } from 'msw';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import { EVENT_AUDIENCE, INTERNAL_EMAIL_DOMAIN, REGISTRATION_STATE } from '@/shared/constants/events';
import { REGISTRATION_OUTCOME } from '@/shared/constants/registration';
import { ROLE } from '@/shared/constants/roles';
import { VERIFY_CODE_LENGTH, type RegistrationRequestResult, type User } from '@/shared/schemas';
import { eventStatusAt, isInternalEmail, registrationState } from '@/shared/utils/events';
import { db, findEvent, findUser, registrationsOf } from '../db';
import { issueAccessToken, refreshCookieHeader, rememberRefresh } from '../session';
import { bayGio } from '../suKien';
import { businessRuleViolation, errorResponse, mockDelay, notFound, readJson, validationError } from '../utils';

/**
 * Dang ky su kien qua link / QR (docs/05, BR-37..BR-42) — gia lap dung hop dong backend
 * (`app/services/registration_request_service.py`). Khong gia lap gioi han theo IP: chi la chong spam
 * thu o may chu that, khong doi gi o giao dien.
 */

const CHO_GUI_LAI_GIAY = 60;
const HAN_MA_PHUT = 15;
const SO_LAN_SAI_TOI_DA = 5;
const SAI_MA = 'Mã xác nhận không đúng hoặc đã hết hạn.';

const sinhMa = () => String(Math.floor(Math.random() * 10 ** VERIFY_CODE_LENGTH)).padStart(VERIFY_CODE_LENGTH, '0');
const cheEmail = (email: string) => `${email.slice(0, 1)}•••@${email.split('@')[1] ?? ''}`;
const mssvTuEmail = (email: string) => /^sv\.(\d{10})@dau\.edu\.vn$/i.exec(email)?.[1] ?? null;

/** Cung ham FE dung de hien nhan "Dang nhan dang ky / Het han / Da du cho" — khong lech nhau. */
function tinhTrangSuKien(eventId: string) {
  const e = findEvent(eventId);
  if (!e || !e.publishedAt) return { e: null, tt: null } as const;
  const tt = registrationState(
    {
      status: eventStatusAt(e, Date.now()),
      capacity: e.capacity,
      registeredCount: registrationsOf(e.id).length,
      registrationDeadline: e.registrationDeadline,
    },
    Date.now(),
  );
  return { e, tt } as const;
}

export const registrationRequestHandlers = [
  /** POST /public/events/:id/registration-requests — nhan bieu mau, phat ma. Moi email cung mot cau tra loi (BR-42). */
  http.post('*/api/public/events/:id/registration-requests', async ({ request, params }) => {
    await mockDelay();
    const { e, tt } = tinhTrangSuKien(String(params.id));
    if (!e) return notFound('Không tìm thấy sự kiện.');
    if (tt === null) return businessRuleViolation('Sự kiện không còn nhận đăng ký.');
    if (tt === REGISTRATION_STATE.DEADLINE_PASSED) return businessRuleViolation('Đã quá hạn đăng ký.');

    const body = await readJson<{ fullName?: string; email?: string; organization?: string; phone?: string | null }>(request);
    const email = body?.email?.trim().toLowerCase() ?? '';
    const details: Record<string, string> = {};
    if (!body?.fullName?.trim()) details.fullName = 'Nhập họ tên';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) details.email = 'Email không hợp lệ';
    if (!body?.organization?.trim()) details.organization = 'Nhập đơn vị (khoa, trường hoặc cơ quan)';
    if (body?.phone && !/^[0-9+ ]{8,15}$/.test(body.phone.trim())) details.phone = 'Số điện thoại chỉ gồm chữ số, 8–15 ký tự';
    if (Object.keys(details).length) return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', details);

    if (e.audience === EVENT_AUDIENCE.INTERNAL && !isInternalEmail(email, INTERNAL_EMAIL_DOMAIN)) {
      return businessRuleViolation(`Sự kiện nội bộ trường: chỉ email @${INTERNAL_EMAIL_DOMAIN} đăng ký được.`, {
        email: `Dùng email @${INTERNAL_EMAIL_DOMAIN}`,
      });
    }
    if (tt === REGISTRATION_STATE.FULL) return errorResponse(API_ERROR_CODE.CONFLICT, 'Sự kiện đã đủ chỗ.');

    const ganNhat = [...db.registrationRequests.values()]
      .filter((r) => r.email === email)
      .sort((a, b) => b.lastSentAtMs - a.lastSentAtMs)[0];
    if (ganNhat && Date.now() - ganNhat.lastSentAtMs < CHO_GUI_LAI_GIAY * 1000) {
      const conLai = CHO_GUI_LAI_GIAY - Math.floor((Date.now() - ganNhat.lastSentAtMs) / 1000);
      return businessRuleViolation(`Vui lòng đợi ${conLai} giây trước khi yêu cầu mã mới.`);
    }

    const requestId = `dk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const code = sinhMa();
    db.registrationRequests.set(requestId, {
      eventId: e.id,
      email,
      fullName: body!.fullName!.trim(),
      organization: body!.organization!.trim(),
      phone: body?.phone?.trim() || null,
      code,
      expiresAtMs: Date.now() + HAN_MA_PHUT * 60_000,
      failedAttempts: 0,
      lastSentAtMs: Date.now(),
      completed: false,
    });
    // Mock: "thu" la cong cu dev hien ma (giong MH-03).
    db.lastVerifyCode = { email, code };
    return HttpResponse.json({ requestId, emailMasked: cheEmail(email), resendAfterSeconds: CHO_GUI_LAI_GIAY }, { status: 201 });
  }),

  /** POST /public/registration-requests/:id/resend — gui lai ma, cach nhau >= 60 giay. */
  http.post('*/api/public/registration-requests/:id/resend', async ({ params }) => {
    await mockDelay();
    const r = db.registrationRequests.get(String(params.id));
    if (!r || r.completed) return notFound('Không tìm thấy yêu cầu đăng ký. Vui lòng điền lại biểu mẫu.');
    if (Date.now() - r.lastSentAtMs < CHO_GUI_LAI_GIAY * 1000) {
      const conLai = CHO_GUI_LAI_GIAY - Math.floor((Date.now() - r.lastSentAtMs) / 1000);
      return businessRuleViolation(`Vui lòng đợi ${conLai} giây trước khi yêu cầu mã mới.`);
    }
    r.code = sinhMa();
    r.expiresAtMs = Date.now() + HAN_MA_PHUT * 60_000;
    r.failedAttempts = 0;
    r.lastSentAtMs = Date.now();
    db.lastVerifyCode = { email: r.email, code: r.code };
    return new HttpResponse(null, { status: 204 });
  }),

  /** POST /public/registration-requests/:id/verify — dung ma thi tao tai khoan (neu moi) va ghi dang ky. */
  http.post('*/api/public/registration-requests/:id/verify', async ({ request, params }) => {
    await mockDelay();
    const r = db.registrationRequests.get(String(params.id));
    if (!r || r.completed) return notFound('Không tìm thấy yêu cầu đăng ký. Vui lòng điền lại biểu mẫu.');
    const body = await readJson<{ code?: string }>(request);
    const loiMa = () => businessRuleViolation(SAI_MA, { code: 'Mã không đúng — kiểm tra lại hoặc gửi lại mã' });
    if (r.failedAttempts >= SO_LAN_SAI_TOI_DA || Date.now() > r.expiresAtMs) return loiMa();
    if (body?.code?.trim() !== r.code) {
      r.failedAttempts += 1;
      return loiMa();
    }

    let user: User | undefined = db.users.find((u) => u.email.toLowerCase() === r.email);
    const taoMoi = !user;
    if (user && user.roles.includes(ROLE.ADMIN)) return businessRuleViolation('Tài khoản quản trị viên không tham gia sự kiện.');
    if (user && !user.isActive) return businessRuleViolation('Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.');

    const { e, tt } = tinhTrangSuKien(r.eventId);
    if (!e) return notFound('Không tìm thấy sự kiện.');
    const daCo = user ? registrationsOf(e.id).find((x) => x.participantId === user!.id) : undefined;
    if (!daCo) {
      if (tt === null) return businessRuleViolation('Sự kiện không còn nhận đăng ký.');
      if (tt === REGISTRATION_STATE.DEADLINE_PASSED) return businessRuleViolation('Đã quá hạn đăng ký.');
      if (tt === REGISTRATION_STATE.FULL) return errorResponse(API_ERROR_CODE.CONFLICT, 'Sự kiện đã đủ chỗ.');
    }

    if (!user) {
      // BR-39: tai khoan nguoi tham gia, email da xac nhan, CHUA co mat khau.
      user = {
        id: `u-link-${String(db.users.length + 1).padStart(3, '0')}`,
        fullName: r.fullName,
        email: r.email,
        roles: [ROLE.PARTICIPANT],
        organization: r.organization,
        studentCode: mssvTuEmail(r.email),
        phone: r.phone,
        emailVerified: true,
        isActive: true,
        mustChangePassword: false,
        hasPassword: false,
        createdAt: bayGio(),
      };
      db.users.push(user);
      db.faceProfiles.push({
        userId: user.id,
        fullName: user.fullName,
        email: user.email,
        organization: user.organization,
        status: FACE_PROFILE_STATUS.NOT_ENROLLED,
        version: 0,
        updatedAt: null,
        hasConsent: false,
      });
    } else {
      // Ho ten / don vi trong form KHONG ghi de ho so co san (BR-41).
      user.emailVerified = true;
    }

    r.completed = true;
    const registeredAt = daCo?.registeredAt ?? bayGio();
    if (!daCo) {
      db.registrations.push({ id: `reg-${e.id.slice(3)}-${Date.now().toString(36)}`, eventId: e.id, participantId: user.id, registeredAt });
    }

    // BR-41: chi tai khoan CHUA co mat khau moi duoc vao bang ma email.
    const dangNhap = !user.hasPassword;
    const ketQua: RegistrationRequestResult = {
      outcome: daCo ? REGISTRATION_OUTCOME.ALREADY_REGISTERED : REGISTRATION_OUTCOME.REGISTERED,
      eventId: e.id,
      registeredAt,
      accountCreated: taoMoi,
      signedIn: dangNhap,
      accessToken: dangNhap ? issueAccessToken(user.id) : null,
      user: dangNhap ? findUser(user.id)! : null,
    };
    if (!dangNhap) return HttpResponse.json(ketQua);
    rememberRefresh(user.id);
    return HttpResponse.json(ketQua, { headers: { 'Set-Cookie': refreshCookieHeader(user.id) } });
  }),
];
