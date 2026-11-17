import { HttpResponse, http } from 'msw';
import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_STATUS,
  FACE_PROFILE_STATUS,
  type FaceProfileStatus,
} from '@/shared/constants/attendance';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { SESSION_STATUS } from '@/shared/constants/attendance';
import { ROLE, type Role } from '@/shared/constants/roles';
import { EVENT_STATUS } from '@/shared/constants/events';
import type { User } from '@/shared/schemas';
import { emailSinhVien, isStudentCode } from '@/shared/utils/studentCode';
import { eventStatusAt } from '@/shared/utils/events';
import { appendAuditLog, boChoXacMinh, db, findEvent, findFaceProfile, findUser, sessionOfEvent, setPassword } from '../db';
import { suKienRa } from '../suKien';
import type { FaceVerificationRecord } from '../data';
import { bumpTokenVersion, guard } from '../session';
import { hasRole, isValidRoleSet, primaryRole } from '@/shared/utils/roles';
import {
  businessRuleViolation,
  errorResponse,
  mockDelay,
  notFound,
  paginate,
  queryParam,
  readJson,
  readListParams,
  validationError,
} from '../utils';

const MIN_REASON = 5;
/** BR-48 — khop `IMPORT_MAX_ROWS` cua may chu. */
const IMPORT_MAX_ROWS = 200;

const bayGioIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');

/**
 * Mot dong "Cho xac minh" cho Admin (MH-13, UC-22) — CHI XEM. Thong tin tai khoan + ly do; KHONG
 * anh, KHONG dac trung (BR-27). Tai khoan bi trung chi hien ten / email / don vi.
 */
function banChoXacMinhRa(v: FaceVerificationRecord) {
  const u = findUser(v.userId)!;
  const khop = v.matchedUserId ? findUser(v.matchedUserId) : undefined;
  return {
    userId: u.id,
    fullName: u.fullName,
    email: u.email,
    organization: u.organization,
    reason: v.reason,
    method: v.method,
    submittedAt: v.submittedAt,
    similarity: v.similarity,
    matched: khop ? { fullName: khop.fullName, email: khop.email, organization: khop.organization } : null,
  };
}

/**
 * Sinh mat khau tam du 12 ky tu. Bo cac ky tu de doc nham khi chep tay:
 * 0/O, 1/l/I. Mat khau nay hien dung mot lan roi bien mat.
 */
function sinhMatKhauTam(): string {
  const bang = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let ra = '';
  for (let i = 0; i < 12; i += 1) ra += bang[Math.floor(Math.random() * bang.length)];
  return ra;
}

const auditAs = (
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

export const adminHandlers = [
  // --- Tai khoan (UC-19) ---

  http.get('*/api/users', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const role = queryParam(request, 'role') as Role | null;
    // Vai tro cong don: loc theo "co chua" vai tro do.
    let rows = role ? db.users.filter((u) => u.roles.includes(role)) : db.users;

    /**
     * Loc "chua doi mat khau lan dau" — de Admin thay ai chua kich hoat tai
     * khoan. Tai khoan Admin tao ho hoac vua cap lai mat khau ma chua doi la mot
     * cua so rui ro con mo (SEC-03).
     */
    if (queryParam(request, 'mustChangePassword') === 'true') {
      rows = rows.filter((u) => u.mustChangePassword);
    }

    return HttpResponse.json(
      paginate(rows, readListParams(request), {
        searchable: (u) => [u.fullName, u.email, u.studentCode ?? ''],
        sortValue: (u, f) => (f === 'fullName' ? u.fullName : f === 'email' ? u.email : u.createdAt),
      }),
    );
  }),

  http.post('*/api/users', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const body = await readJson<{
      fullName?: string;
      email?: string;
      organization?: string;
      roles?: Role[];
      reason?: string;
      studentCode?: string;
    }>(request);
    // Ma tran phan quyen danh 📝 cho "Tao / khoa / reset mat khau tai khoan".
    if (!body?.reason || body.reason.trim().length < MIN_REASON) {
      return validationError('Thao tác này bắt buộc nhập lý do.', {
        reason: `Nhập lý do, tối thiểu ${MIN_REASON} ký tự`,
      });
    }
    const details: Record<string, string> = {};
    if (!body?.fullName?.trim()) details.fullName = 'Nhập họ tên';
    if (!body?.organization?.trim()) details.organization = 'Nhập đơn vị';
    if (!body?.roles || !isValidRoleSet(body.roles)) details.roles = 'Chọn vai trò';
    // BR-35 — khop may chu that: tao ho chi {PARTICIPANT} hoac {ADMIN}; nguoi quan ly cap quyen sau khi tao.
    else if (body.roles.includes(ROLE.ORGANIZER)) {
      details.roles = 'Tài khoản mới chỉ là Người tham gia hoặc Quản trị viên. Cấp quyền quản lý sau khi tạo.';
    }
    const nhapMssv = body?.studentCode?.trim() || null;
    if (nhapMssv && !isStudentCode(nhapMssv)) details.studentCode = 'MSSV gồm 10 chữ số';
    if (!nhapMssv && !body?.email?.includes('@')) details.email = 'Nhập email';
    if (Object.keys(details).length) {
      return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', details);
    }

    // BR-45 / BR-46 — khop may chu that: MSSV CHI tu o MSSV; co MSSV thi mat khau ban dau la MSSV va email tu sinh;
    // moi MSSV mot tai khoan.
    const mssv = nhapMssv;
    if (mssv && body!.roles!.includes(ROLE.ADMIN)) {
      return validationError('Tài khoản quản trị không gắn MSSV.', { studentCode: 'Bỏ trống MSSV cho quản trị viên' });
    }
    if (mssv && db.users.some((u) => u.studentCode === mssv)) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'MSSV này đã có tài khoản khác.', { studentCode: 'MSSV đã có tài khoản' });
    }
    const emailTao = mssv ? emailSinhVien(body!.fullName!, mssv) : body!.email!.trim();
    if (db.users.some((u) => u.email.toLowerCase() === emailTao.toLowerCase())) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Email này đã được dùng cho tài khoản khác.', {
        email: 'Email đã tồn tại',
      });
    }

    const user: User = {
      id: `u-new-${db.users.length + 1}`,
      fullName: body!.fullName!.trim(),
      email: emailTao,
      roles: [...body!.roles!],
      organization: body!.organization!.trim(),
      studentCode: mssv,
      // Admin tao ho (BR-35): email do Admin nhap, coi la da xac nhan.
      emailVerified: true,
      isActive: true,
      // BR-35 — mat khau tam: bat doi lan dau, dung lai co che cu.
      mustChangePassword: true,
      hasPassword: true,
      isGuest: false,
      createdAt: new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00'),
    };
    db.users.push(user);
    // Khop may chu that: mat khau tam tra DUNG MOT LAN, nam phang cung cac truong User.
    const matKhauTam = mssv ?? sinhMatKhauTam();
    setPassword(user.id, matKhauTam);

    auditAs(g.user, 'USER_CREATE', 'User', user.id, user.email, body!.reason!.trim());
    return HttpResponse.json({ ...user, temporaryPassword: matKhauTam }, { status: 201 });
  }),

  /**
   * POST /users/import — nhap danh sach sinh vien (BR-48). Khop `user_admin_service.import_users`: tat ca
   * hoac khong, loi theo SO DONG CSV (dong 1 la tieu de); email da co -> bo qua; MSSV cua nguoi khac -> loi.
   */
  http.post('*/api/users/import', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;
    const body = await readJson<{
      rows?: { fullName?: string; organization?: string; studentCode?: string | null }[];
      reason?: string;
    }>(request);
    const rows = body?.rows ?? [];
    if (!rows.length) return validationError('Dữ liệu nhập chưa hợp lệ.', { rows: 'File không có dòng dữ liệu nào' });
    if (rows.length > IMPORT_MAX_ROWS) {
      return validationError('Dữ liệu nhập chưa hợp lệ.', { rows: `Tối đa ${IMPORT_MAX_ROWS} dòng một lần — chia file nhỏ hơn` });
    }
    if (!body?.reason || body.reason.trim().length < MIN_REASON) {
      return validationError('Dữ liệu nhập chưa hợp lệ.', { reason: `Nhập lý do, tối thiểu ${MIN_REASON} ký tự` });
    }

    const loi: Record<string, string> = {};
    const hopLe: { dong: number; fullName: string; organization: string; mssv: string }[] = [];
    const mssvDaGap = new Map<string, number>();
    rows.forEach((r, i) => {
      const dong = i + 2;
      const fullName = (r.fullName ?? '').trim();
      const organization = (r.organization ?? '').trim();
      const nhap = (r.studentCode ?? '').trim();
      const cacLoi: string[] = [];
      if (!fullName) cacLoi.push('Thiếu họ tên');
      if (!organization) cacLoi.push('Thiếu đơn vị');
      let mssv: string | null = null;
      if (!nhap) cacLoi.push('Thiếu MSSV');
      else if (!isStudentCode(nhap)) cacLoi.push('MSSV gồm 10 chữ số');
      else mssv = nhap;
      const trungMssv = mssv ? mssvDaGap.get(mssv) : undefined;
      if (trungMssv) cacLoi.push(`Trùng MSSV với dòng ${trungMssv}`);
      if (mssv && !trungMssv) mssvDaGap.set(mssv, dong);
      if (cacLoi.length) loi[String(dong)] = cacLoi.join('; ');
      else if (mssv) hopLe.push({ dong, fullName, organization, mssv });
    });

    const skipped: { row: number; studentCode: string }[] = [];
    const canTao = hopLe.filter((h) => {
      if (db.users.some((u) => u.studentCode === h.mssv)) {
        skipped.push({ row: h.dong, studentCode: h.mssv });
        return false;
      }
      return true;
    });
    if (Object.keys(loi).length) {
      return validationError(
        'File có dòng chưa hợp lệ — chưa tạo tài khoản nào. Sửa các dòng dưới đây rồi tải lên lại.',
        Object.fromEntries(Object.entries(loi).sort(([a], [b]) => Number(a) - Number(b))),
      );
    }

    for (const h of canTao) {
      const user: User = {
        id: `u-nhap-${db.users.length + 1}`,
        fullName: h.fullName,
        email: emailSinhVien(h.fullName, h.mssv),
        roles: [ROLE.PARTICIPANT],
        organization: h.organization,
        studentCode: h.mssv,
        phone: null,
        emailVerified: true,
        isActive: true,
        mustChangePassword: true,
        hasPassword: true,
        isGuest: false,
        createdAt: bayGioIso(),
      };
      db.users.push(user);
      setPassword(user.id, h.mssv);
      auditAs(g.user, 'USER_CREATE', 'User', user.id, user.email, body.reason.trim());
    }
    return HttpResponse.json({ created: canTao.length, skipped }, { status: 201 });
  }),

  http.patch('*/api/users/:id', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const user = findUser(String(params.id));
    if (!user) return notFound('Không tìm thấy tài khoản.');

    const body = await readJson<Partial<Pick<User, 'fullName' | 'email' | 'roles'>>>(request);

    /**
     * Tu ha vai tro cua chinh minh la tu khoa minh ra khoi khu quan tri, va
     * khong the tu sua lai duoc nua. Doi ten hay email cua minh thi khong sao.
     */
    const doiVaiTro =
      body?.roles !== undefined &&
      (body.roles.length !== user.roles.length || body.roles.some((r) => !user.roles.includes(r)));
    if (user.id === g.user.id && doiVaiTro) {
      return businessRuleViolation('Không tự đổi vai trò của chính mình.');
    }
    if (body?.roles !== undefined && !isValidRoleSet(body.roles)) {
      return validationError('Tập vai trò không hợp lệ.', { roles: 'Chọn vai trò' });
    }

    if (body?.fullName) user.fullName = body.fullName.trim();
    if (body?.email) user.email = body.email.trim();
    if (body?.roles) user.roles = [...body.roles];

    auditAs(g.user, 'USER_UPDATE', 'User', user.id, user.email, null);
    return HttpResponse.json(user);
  }),

  /**
   * POST /users/:id/organizer — MH-11, UC-19, BR-01: cap / thu quyen Nguoi quan ly su kien,
   * BAT BUOC ly do. Admin khong kiem vai tro (BR-02). Thu quyen khi nguoi do con quan ly su kien
   * chua ket thuc -> 409: doi nguoi quan ly cac su kien do truoc (MH-12).
   */
  http.post('*/api/users/:id/organizer', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;
    const user = findUser(String(params.id));
    if (!user) return notFound('Không tìm thấy tài khoản.');
    const body = await readJson<{ grant?: boolean; reason?: string }>(request);
    if (!body?.reason || body.reason.trim().length < MIN_REASON) {
      return validationError('Thao tác này bắt buộc nhập lý do.', { reason: `Nhập lý do, tối thiểu ${MIN_REASON} ký tự` });
    }
    if (typeof body.grant !== 'boolean') return validationError('Thiếu thao tác cấp hay thu quyền.', { grant: 'Bắt buộc' });
    if (!hasRole(user, ROLE.PARTICIPANT)) {
      return errorResponse(API_ERROR_CODE.BUSINESS_RULE_VIOLATION, 'Tài khoản quản trị viên không kiêm vai trò khác.');
    }
    const dangCo = hasRole(user, ROLE.ORGANIZER);
    if (body.grant === dangCo) {
      return errorResponse(API_ERROR_CODE.CONFLICT, dangCo ? 'Tài khoản đã là người quản lý sự kiện.' : 'Tài khoản chưa có quyền người quản lý.');
    }
    if (!body.grant) {
      const conQuanLy = db.events.filter((e) => e.organizerId === user.id && eventStatusAt(e, Date.now()) !== EVENT_STATUS.ENDED);
      if (conQuanLy.length > 0) {
        return errorResponse(
          API_ERROR_CODE.CONFLICT,
          `Người này còn quản lý ${conQuanLy.length} sự kiện chưa kết thúc. Đổi người quản lý các sự kiện đó trước.`,
        );
      }
      // docs/08 muc 6, khop user_admin_service: con la thanh vien ban to chuc su kien chua ket thuc -> 422.
      const conLaThanhVien = db.eventMembers.some((m) => {
        if (m.userId !== user.id) return false;
        const ev = findEvent(m.eventId);
        return ev !== undefined && eventStatusAt(ev, Date.now()) !== EVENT_STATUS.ENDED;
      });
      if (conLaThanhVien) {
        return errorResponse(
          API_ERROR_CODE.BUSINESS_RULE_VIOLATION,
          'Người này đang là thành viên ban tổ chức sự kiện chưa kết thúc. Rút khỏi ban tổ chức trước khi thu quyền.',
        );
      }
    }
    user.roles = body.grant ? [ROLE.PARTICIPANT, ROLE.ORGANIZER] : [ROLE.PARTICIPANT];
    auditAs(g.user, body.grant ? 'USER_GRANT_ORGANIZER' : 'USER_REVOKE_ORGANIZER', 'User', user.id, user.email, body.reason.trim());
    return HttpResponse.json(user);
  }),

  /** Khoa tai khoan mang nhan 📝: bat buoc ly do + nhat ky (BR-31). */
  http.post('*/api/users/:id/lock', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const user = findUser(String(params.id));
    if (!user) return notFound('Không tìm thấy tài khoản.');

    /**
     * Admin tu khoa chinh minh la tu dang xuat vinh vien: khong con ai co quyen
     * mo khoa lai tru khi con Admin khac. Chan o server, khong chi lam mo nut.
     */
    if (user.id === g.user.id) {
      return businessRuleViolation('Không khóa tài khoản của chính mình.');
    }

    const body = await readJson<{ isActive?: boolean; reason?: string }>(request);
    if (!body?.reason || body.reason.trim().length < MIN_REASON) {
      return validationError('Thao tác này bắt buộc nhập lý do.', {
        reason: `Nhập lý do, tối thiểu ${MIN_REASON} ký tự`,
      });
    }

    user.isActive = body.isActive ?? !user.isActive;
    auditAs(
      g.user,
      user.isActive ? 'USER_UNLOCK' : 'USER_LOCK',
      'User',
      user.id,
      user.email,
      body.reason.trim(),
    );
    return HttpResponse.json(user);
  }),

  http.post('*/api/users/:id/reset-password', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const user = findUser(String(params.id));
    if (!user) return notFound('Không tìm thấy tài khoản.');

    /**
     * Admin KHONG dung chuc nang nay cho chinh minh. Tu doi thi qua man doi mat khau MH-04, o do
     * co buoc xac minh mat khau hien tai. Cho phep tu reset la mo mot duong
     * doi mat khau ma khong can biet mat khau cu.
     */
    if (user.id === g.user.id) {
      return businessRuleViolation(
        'Không dùng chức năng cấp lại mật khẩu cho chính mình. Hãy đổi mật khẩu ở màn hình Đổi mật khẩu.',
      );
    }

    const body = await readJson<{ reason?: string }>(request);
    if (!body?.reason || body.reason.trim().length < MIN_REASON) {
      return validationError('Thao tác này bắt buộc nhập lý do.', {
        reason: `Nhập lý do, tối thiểu ${MIN_REASON} ký tự`,
      });
    }

    const matKhauTam = user.studentCode ?? sinhMatKhauTam();
    setPassword(user.id, matKhauTam);
    user.mustChangePassword = true;

    /**
     * Vo hieu MOI phien cu cua nguoi bi reset (token_version).
     * Kich ban that: nguoi quan ly dang dang nhap o may van phong khoa, Admin cap
     * lai mat khau. Neu khong tang phien ban, phien tren may do van chay binh
     * thuong — dung thu ma thao tac reset sinh ra de ngan.
     */
    bumpTokenVersion(user.id);

    auditAs(g.user, 'USER_RESET_PASSWORD', 'User', user.id, user.email, body.reason.trim());

    /**
     * Mat khau tam tra ve DUNG MOT LAN trong phan hoi nay. Khong luu lai o dau
     * de xem lai, va khong bao gio xuat hien trong GET /users.
     */
    return HttpResponse.json({ temporaryPassword: matKhauTam });
  }),

  // --- Tat ca su kien (MH-12) — Admin CHI XEM, cong mot thao tac doi nguoi quan ly ---

  /** GET /admin/events — moi su kien, ca ban nhap (docs/04 muc 4), moi nhat truoc. */
  http.get('*/api/admin/events', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;
    const rows = db.events.slice().sort((a, b) => b.startsAt.localeCompare(a.startsAt)).map((e) => suKienRa(e, g.user));
    return HttpResponse.json(
      paginate(rows, readListParams(request), {
        searchable: (e) => [e.code, e.name, e.organizerName, e.venueName],
        sortValue: (e, f) => (f === 'name' ? e.name : e.startsAt),
      }),
    );
  }),

  /**
   * PUT /events/:id/organizer — doi nguoi quan ly, bat buoc ly do (BR-05). Admin khong sua
   * noi dung su kien: viec nghiep vu la cua nguoi quan ly.
   * BR-09: phien dang MO thi khong doi (409) — doi giua chung la keo ghe khoi nguoi dang ngoi.
   */
  http.put('*/api/events/:id/organizer', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const e = findEvent(String(params.id));
    if (!e) return notFound('Không tìm thấy sự kiện.');
    const body = await readJson<{ organizerId?: string; reason?: string }>(request);
    if (!body?.reason || body.reason.trim().length < MIN_REASON) {
      return validationError('Thao tác này bắt buộc nhập lý do.', {
        reason: `Nhập lý do, tối thiểu ${MIN_REASON} ký tự`,
      });
    }
    if (eventStatusAt(e, Date.now()) === EVENT_STATUS.ENDED) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Sự kiện đã kết thúc, không đổi người quản lý nữa.');
    }
    if (sessionOfEvent(e.id)?.status === SESSION_STATUS.OPEN) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Phiên check-in đang mở. Đóng phiên trước khi đổi người quản lý.');
    }
    const moi = body.organizerId ? findUser(body.organizerId) : undefined;
    if (!moi || !hasRole(moi, ROLE.ORGANIZER) || !moi.isActive) {
      return validationError('Người quản lý không hợp lệ.', { organizerId: 'Chọn một người quản lý sự kiện' });
    }
    e.organizerId = moi.id;
    e.organizerName = moi.fullName;
    // docs/08 muc 6, khop event_service: nguoi duoc chon dang la thanh vien thi bo dong thanh vien (Truong ban khong
    // co dong trong event_members) — giu lai thi mot nguoi vua LEAD vua thanh vien.
    db.eventMembers = db.eventMembers.filter((m) => !(m.eventId === e.id && m.userId === moi.id));
    auditAs(g.user, 'EVENT_ORGANIZER_CHANGE', 'Event', e.id, `${e.code} · ${e.name}`, body.reason.trim());
    return HttpResponse.json(suKienRa(e));
  }),

  // --- Ho so "Cho xac minh" (UC-22, BR-26) — CHI XEM. KHONG anh, KHONG dac trung (BR-27) ---
  // Khong co duyet / tu choi o Admin: xac minh thuoc ve nguoi quan ly TAI SU KIEN (BR-36), noi
  // nhin duoc nguoi that va giay to that. Admin chi vo hieu hoa (POST /face-profiles/:id/disable).

  http.get('*/api/admin/face-verifications', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;
    const rows = db.faceVerifications
      .filter((v) => findFaceProfile(v.userId)?.status === FACE_PROFILE_STATUS.PENDING_VERIFICATION)
      .map(banChoXacMinhRa);
    return HttpResponse.json(rows);
  }),

  // --- Ho so khuon mat (UC-21) ---

  http.get('*/api/face-profiles', async ({ request }) => {
    await mockDelay();
    // Nguoi quan ly xem trang thai ho so qua danh sach dang ky su kien cua minh (MH-22).
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const status = queryParam(request, 'status') as FaceProfileStatus | null;
    let rows = db.faceProfiles;
    if (status) rows = rows.filter((p) => p.status === status);

    return HttpResponse.json(
      paginate(rows, readListParams(request), {
        searchable: (p) => [p.fullName, p.email, p.organization],
        sortValue: (p, f) => (f === 'organization' ? p.organization : p.fullName),
      }),
    );
  }),

  /** BR-27 — chi ADMIN vo hieu hoa, bat buoc ly do + nhat ky. */
  http.post('*/api/face-profiles/:userId/disable', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const profile = findFaceProfile(String(params.userId));
    if (!profile) return notFound('Không tìm thấy hồ sơ khuôn mặt.');

    const body = await readJson<{ reason?: string }>(request);
    if (!body?.reason || body.reason.trim().length < MIN_REASON) {
      return validationError('Thao tác này bắt buộc nhập lý do.', {
        reason: `Nhập lý do, tối thiểu ${MIN_REASON} ký tự`,
      });
    }

    profile.status = FACE_PROFILE_STATUS.DISABLED;
    boChoXacMinh(profile.userId);
    profile.updatedAt = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');

    auditAs(
      g.user,
      'FACE_PROFILE_DISABLE',
      'FaceProfile',
      profile.userId,
      `${profile.fullName} · ${profile.email}`,
      body.reason.trim(),
    );
    return HttpResponse.json(profile);
  }),

  /** BR-23, BR-27 — xoa dac trung, trang thai ve NOT_ENROLLED. Dong nhat ky van nam lai. */
  http.delete('*/api/face-profiles/:userId', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const profile = findFaceProfile(String(params.userId));
    if (!profile) return notFound('Không tìm thấy hồ sơ khuôn mặt.');

    const body = await readJson<{ reason?: string }>(request);
    if (!body?.reason || body.reason.trim().length < MIN_REASON) {
      return validationError('Thao tác này bắt buộc nhập lý do.', {
        reason: `Nhập lý do, tối thiểu ${MIN_REASON} ký tự`,
      });
    }

    profile.status = FACE_PROFILE_STATUS.NOT_ENROLLED;
    boChoXacMinh(profile.userId);
    profile.version = 0;
    profile.hasConsent = false;
    profile.updatedAt = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');

    auditAs(
      g.user,
      'FACE_PROFILE_DELETE',
      'FaceProfile',
      profile.userId,
      `${profile.fullName} · ${profile.email}`,
      body.reason.trim(),
    );
    return HttpResponse.json(profile);
  }),

  // --- Nhat ky (UC-23) — chi ADMIN, chi doc ---

  http.get('*/api/audit-logs', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const actorRole = queryParam(request, 'actorRole') as Role | null;
    const action = queryParam(request, 'action');
    const from = queryParam(request, 'from');
    const to = queryParam(request, 'to');

    let rows = db.auditLogs;
    if (actorRole) rows = rows.filter((l) => l.actorRole === actorRole);
    if (action) rows = rows.filter((l) => l.action === action);
    const targetType = queryParam(request, 'targetType');
    if (targetType) rows = rows.filter((l) => l.targetType === targetType);
    // So theo THOI DIEM, khong so chuoi: dong mau ghi "+07:00", dong moi ghi "Z" — so chuoi sai thu tu.
    if (from) rows = rows.filter((l) => Date.parse(l.createdAt) >= Date.parse(from));
    if (to) rows = rows.filter((l) => Date.parse(l.createdAt) <= Date.parse(to));

    return HttpResponse.json(
      paginate(rows, readListParams(request), {
        searchable: (l) => [l.actorName, l.action, l.targetLabel, l.reason ?? ''],
        sortValue: (l) => Date.parse(l.createdAt),
      }),
    );
  }),

  /**
   * GET /admin/overview — THEM VAO HOP DONG 22/09/2026 (MH-10).
   *
   * May chu tinh san. Khong de trinh duyet goi sau endpoint roi tu cong: sau
   * lan goi la sau co hoi lech nhau, va cong o FE nghia la cong thuc NFR-01
   * ton tai o hai noi roi mot ngay chung khac nhau.
   */
  http.get('*/api/admin/overview', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const bayGioMs = Date.now();
    const congBo = db.events.filter((e) => e.publishedAt);
    const nguoiThamGia = db.users.filter((u) => hasRole(u, ROLE.PARTICIPANT));
    const soActive = db.faceProfiles.filter((p) => p.status === FACE_PROFILE_STATUS.ACTIVE).length;

    /** BR-21 — cung cong thuc voi reports.ts, don vi la cap (nguoi, su kien), phien da xac nhan. */
    const daXacNhan = new Set(db.sessions.filter((s) => s.status === SESSION_STATUS.CONFIRMED).map((s) => s.id));
    const thamGia = db.attendance.filter((r) => daXacNhan.has(r.sessionId) && r.status === ATTENDANCE_STATUS.PRESENT);
    const thuCong = thamGia.filter((r) => r.source === ATTENDANCE_SOURCE.MANUAL);

    return HttpResponse.json({
      eventCount: congBo.length,
      upcomingEventCount: congBo.filter((e) => eventStatusAt(e, bayGioMs) === EVENT_STATUS.PUBLISHED).length,
      participantCount: nguoiThamGia.length,
      faceProfileActiveCount: soActive,
      faceProfileActivePercent: nguoiThamGia.length ? Number(((soActive / nguoiThamGia.length) * 100).toFixed(1)) : 0,
      faceProfilePendingVerificationCount: db.faceProfiles.filter((p) => p.status === FACE_PROFILE_STATUS.PENDING_VERIFICATION).length,
      openSessionCount: db.sessions.filter((s) => s.status === SESSION_STATUS.OPEN).length,
      manualRatePercent: thamGia.length ? Number(((thuCong.length / thamGia.length) * 100).toFixed(2)) : 0,
      totalParticipations: thamGia.length,
      manualParticipations: thuCong.length,
      generatedAt: new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00'),
    });
  }),
];
