import { HttpResponse, http } from 'msw';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import { EVENT_AUDIENCE, REGISTRATION_STATE } from '@/shared/constants/events';
import { REGISTRATION_OUTCOME } from '@/shared/constants/registration';
import { ROLE } from '@/shared/constants/roles';
import type { GuestRegistrationResult, User } from '@/shared/schemas';
import { eventStatusAt, registrationState } from '@/shared/utils/events';
import { db, findEvent, findUser, registrationsOf } from '../db';
import { issueAccessToken, refreshCookieHeader, rememberRefresh } from '../session';
import { bayGio } from '../suKien';
import { businessRuleViolation, errorResponse, mockDelay, notFound, readJson, validationError } from '../utils';
import { luuCauTraLoi } from '../bieuMau';
import type { FormAnswers } from '@/shared/schemas';

/**
 * Dang ky qua link / QR bang MOT bieu mau chung (docs/05 v0.3) — gia lap dung hop dong backend
 * (`app/services/guest_registration_service.py`). Khong gia lap gioi han theo IP: chi la chong tao tai khoan
 * rac o may chu that, khong doi gi o giao dien.
 */

const TEN_KHONG_KHOP = 'Họ tên không khớp với tài khoản trường của email này.';
const NOI_BO_CHI_TAI_KHOAN_TRUONG =
  'Sự kiện nội bộ trường: chỉ nhận tài khoản trường cấp — điền đúng họ tên và email trường của bạn.';
/** Khop `_chuan_hoa_ten` backend: khong phan biet hoa thuong / khoang trang thua; GIU dau. */
const chuanHoaTen = (s: string) => s.normalize('NFC').toLocaleLowerCase('vi').split(/\s+/).filter(Boolean).join(' ');

export const guestRegistrationHandlers = [
  http.post('*/api/public/events/:id/guest-registrations', async ({ request, params }) => {
    await mockDelay();
    const e = findEvent(String(params.id));
    if (!e || !e.publishedAt) return notFound('Không tìm thấy sự kiện.');
    const tt = registrationState(
      { status: eventStatusAt(e, Date.now()), capacity: e.capacity, registeredCount: registrationsOf(e.id).length, registrationDeadline: e.registrationDeadline },
      Date.now(),
    );
    if (tt === null) return businessRuleViolation('Sự kiện không còn nhận đăng ký.');
    if (tt === REGISTRATION_STATE.DEADLINE_PASSED) return businessRuleViolation('Đã quá hạn đăng ký.');

    const body = await readJson<{
      fullName?: string;
      email?: string;
      organization?: string;
      phone?: string | null;
      contactConsent?: boolean;
      formAnswers?: FormAnswers;
    }>(request);
    const email = body?.email?.trim().toLowerCase() ?? '';
    const details: Record<string, string> = {};
    if (!body?.fullName?.trim()) details.fullName = 'Nhập họ tên';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) details.email = 'Email không hợp lệ';
    if (!body?.organization?.trim()) details.organization = 'Nhập đơn vị (khoa, trường hoặc cơ quan)';
    if (body?.phone && !/^[0-9+ ]{8,15}$/.test(body.phone.trim())) details.phone = 'Số điện thoại chỉ gồm chữ số, 8–15 ký tự';
    if (Object.keys(details).length) return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', details);
    // BR-83: kiem cau tra loi bieu mau cua su kien (docs/09 muc 4).
    const kiemTraLoi = luuCauTraLoi(e.registrationForm, body?.formAnswers);
    if (!kiemTraLoi.ok) return kiemTraLoi.response;
    const traLoiKhach = kiemTraLoi.value;

    let user: User | undefined = db.users.find((u) => u.email.toLowerCase() === email);
    // Nguyen tac 1 (v0.3): email trung tai khoan truong + ho ten khop -> ghi vao tai khoan do, KHONG cap phien.
    if (user && !user.isGuest) {
      const tk = user;
      if (tk.roles.includes(ROLE.ADMIN)) return businessRuleViolation('Tài khoản quản trị viên không tham gia sự kiện.');
      if (!tk.isActive) return businessRuleViolation('Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.');
      if (chuanHoaTen(body!.fullName!) !== chuanHoaTen(tk.fullName)) {
        return businessRuleViolation(TEN_KHONG_KHOP, { fullName: TEN_KHONG_KHOP });
      }
      const cu = registrationsOf(e.id).find((r) => r.participantId === tk.id);
      if (!cu) {
        // BR-06 nhu dang ky khi da dang nhap; BR-07 het cho.
        if (e.audience === EVENT_AUDIENCE.INTERNAL && (tk.isGuest || !tk.emailVerified)) {
          return businessRuleViolation('Sự kiện nội bộ trường: chỉ tài khoản trường cấp đăng ký được.');
        }
        if (tt === REGISTRATION_STATE.FULL) return errorResponse(API_ERROR_CODE.CONFLICT, 'Sự kiện đã đủ chỗ.');
      }
      const luc = cu?.registeredAt ?? bayGio();
      if (!cu) {
        db.registrations.push({
          id: `reg-${e.id.slice(3)}-${Date.now().toString(36)}`,
          eventId: e.id,
          participantId: tk.id,
          registeredAt: luc,
          contactConsent: Boolean(body?.contactConsent),
          contactConsentedAt: body?.contactConsent ? bayGio() : null,
          formAnswers: traLoiKhach,
        });
      }
      const kq: GuestRegistrationResult = {
        outcome: cu ? REGISTRATION_OUTCOME.ALREADY_REGISTERED : REGISTRATION_OUTCOME.REGISTERED,
        eventId: e.id,
        registeredAt: luc,
        accountCreated: false,
        signedIn: false,
        schoolAccount: true,
        accessToken: null,
        user: null,
      };
      return HttpResponse.json(kq, { status: 201 });
    }
    // Su kien noi bo: chi tai khoan truong — khong tao tai khoan khach, khach cu cung khong vao duoc.
    if (e.audience === EVENT_AUDIENCE.INTERNAL) {
      return businessRuleViolation(NOI_BO_CHI_TAI_KHOAN_TRUONG, { email: NOI_BO_CHI_TAI_KHOAN_TRUONG });
    }
    if (user && !user.isActive) return businessRuleViolation('Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.');

    const daCo = user ? registrationsOf(e.id).find((r) => r.participantId === user!.id) : undefined;
    if (!daCo && tt === REGISTRATION_STATE.FULL) return errorResponse(API_ERROR_CODE.CONFLICT, 'Sự kiện đã đủ chỗ.');

    const taoMoi = !user;
    if (!user) {
      user = {
        id: `u-khach-${String(db.users.length + 1).padStart(3, '0')}`,
        fullName: body!.fullName!.trim(),
        email,
        roles: [ROLE.PARTICIPANT],
        organization: body!.organization!.trim(),
        studentCode: null, // Khach khong co MSSV.
        phone: body?.phone?.trim() || null,
        emailVerified: false,
        isActive: true,
        mustChangePassword: false,
        hasPassword: false,
        isGuest: true,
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
    }

    const registeredAt = daCo?.registeredAt ?? bayGio();
    if (!daCo) {
      const consent = Boolean(body?.contactConsent);
      db.registrations.push({
        id: `reg-${e.id.slice(3)}-${Date.now().toString(36)}`,
        eventId: e.id,
        participantId: user.id,
        registeredAt,
        contactConsent: consent,
        contactConsentedAt: consent ? bayGio() : null,
        formAnswers: traLoiKhach,
      });
    }

    // Nguyen tac 2: chi tai khoan vua tao moi duoc cap phien.
    const ketQua: GuestRegistrationResult = {
      outcome: daCo ? REGISTRATION_OUTCOME.ALREADY_REGISTERED : REGISTRATION_OUTCOME.REGISTERED,
      eventId: e.id,
      registeredAt,
      accountCreated: taoMoi,
      signedIn: taoMoi,
      schoolAccount: false,
      accessToken: taoMoi ? issueAccessToken(user.id) : null,
      user: taoMoi ? findUser(user.id)! : null,
    };
    if (!taoMoi) return HttpResponse.json(ketQua, { status: 201 });
    rememberRefresh(user.id);
    return HttpResponse.json(ketQua, { status: 201, headers: { 'Set-Cookie': refreshCookieHeader(user.id) } });
  }),
];
