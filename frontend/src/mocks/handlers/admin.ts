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
import type { ClassSection, User } from '@/shared/schemas';
import { appendAuditLog, db, findClassSection, findFaceProfile, findUser, setPassword } from '../db';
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

/**
 * Kiem du lieu lop hoc phan cho ca POST va PATCH.
 * `boQuaId` la lop dang sua — ma lop trung voi CHINH NO thi khong tinh la trung.
 */
function kiemLopHocPhan(
  body: Record<string, unknown> | null,
  boQuaId: string | null,
): Response | null {
  const details: Record<string, string> = {};

  const code = String(body?.code ?? '').trim();
  const name = String(body?.name ?? '').trim();
  const credits = Number(body?.credits);

  if (!code) details.code = 'Nhập mã lớp học phần';
  if (!name) details.name = 'Nhập tên học phần';
  if (!Number.isInteger(credits) || credits <= 0) details.credits = 'Số tín chỉ phải là số nguyên dương';

  if (Object.keys(details).length > 0) {
    return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', details);
  }

  // Ma lop la dinh danh nguoi dung nhin thay, khong duoc trung.
  const trung = db.classSections.find(
    (c) => c.code.toLowerCase() === code.toLowerCase() && c.id !== boQuaId,
  );
  if (trung) {
    return errorResponse(API_ERROR_CODE.CONFLICT, `Mã lớp "${code}" đã tồn tại.`, {
      code: 'Mã lớp đã tồn tại',
    });
  }

  return null;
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
  // --- Tai khoan (UC-02) ---

  http.get('*/api/users', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const role = queryParam(request, 'role') as Role | null;
    // Vai tro cong don: loc theo "co chua" vai tro do.
    let rows = role ? db.users.filter((u) => u.roles.includes(role)) : db.users;

    /**
     * Loc "chua doi mat khau lan dau" — de Admin thay ai chua kich hoat tai
     * khoan. Quan trong sau moi dot import: mat khau ban dau bang MSSV nen
     * moi tai khoan chua doi la mot cua so rui ro con mo (SEC-02).
     */
    if (queryParam(request, 'mustChangePassword') === 'true') {
      rows = rows.filter((u) => u.mustChangePassword);
    }

    return HttpResponse.json(
      paginate(rows, readListParams(request), {
        searchable: (u) => [u.fullName, u.email],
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
      roles?: Role[];
      reason?: string;
    }>(request);
    // RBAC 4.1 danh 📝 cho "Tao / khoa / reset mat khau tai khoan".
    if (!body?.reason || body.reason.trim().length < MIN_REASON) {
      return validationError('Thao tác này bắt buộc nhập lý do.', {
        reason: `Nhập lý do, tối thiểu ${MIN_REASON} ký tự`,
      });
    }
    const details: Record<string, string> = {};
    if (!body?.fullName?.trim()) details.fullName = 'Nhập họ tên';
    if (!body?.email?.includes('@')) details.email = 'Email không hợp lệ';
    if (!body?.roles || !isValidRoleSet(body.roles)) details.roles = 'Chọn vai trò';
    if (Object.keys(details).length) {
      return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', details);
    }

    if (db.users.some((u) => u.email.toLowerCase() === body!.email!.toLowerCase())) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Email này đã được dùng cho tài khoản khác.', {
        email: 'Email đã tồn tại',
      });
    }

    const user: User = {
      id: `u-new-${db.users.length + 1}`,
      fullName: body!.fullName!.trim(),
      email: body!.email!.trim(),
      roles: [...body!.roles!],
      isActive: true,
      mustChangePassword: false,
      createdAt: new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00'),
    };
    db.users.push(user);

    auditAs(g.user, 'USER_CREATE', 'User', user.id, user.email, body!.reason!.trim());
    return HttpResponse.json(user, { status: 201 });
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

  /** RBAC 4.1 — khoa tai khoan mang nhan 📝: bat buoc ly do + Audit Log. */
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
     * Admin KHONG dung chuc nang nay cho chinh minh. Tu doi thi qua S-02, o do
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

    const matKhauTam = sinhMatKhauTam();
    setPassword(user.id, matKhauTam);
    user.mustChangePassword = true;

    /**
     * Vo hieu MOI phien cu cua nguoi bi reset (file 01 muc 5 — token_version).
     * Kich ban that: giang vien dang dang nhap o may van phong khoa, Admin cap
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

  // --- Lop hoc phan (UC-03, UC-05) ---

  http.get('*/api/class-sections', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    return HttpResponse.json(
      paginate(db.classSections, readListParams(request), {
        searchable: (c) => [c.code, c.name, c.lecturerName ?? ''],
        sortValue: (c, f) =>
          f === 'code' ? c.code : f === 'studentCount' ? c.studentCount : c.name,
      }),
    );
  }),

  /**
   * POST /class-sections — STEP5 muc 4 co quy dinh nhung dot 3 chi lam GET.
   * Bo sung o buoc 7 khi S-12 can toi.
   */
  http.post('*/api/class-sections', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const body = await readJson<Record<string, unknown>>(request);
    const loi = kiemLopHocPhan(body, null);
    if (loi) return loi;

    const cls: ClassSection = {
      id: `cls-${String(db.classSections.length + 1).padStart(2, '0')}-${Date.now().toString(36)}`,
      code: String(body!.code).trim(),
      name: String(body!.name).trim(),
      credits: Number(body!.credits),
      lecturerId: null,
      lecturerName: null,
      studentCount: 0,
    };

    db.classSections.push(cls);
    db.enrollments.set(cls.id, []);
    auditAs(g.user, 'CLASS_SECTION_CREATE', 'ClassSection', cls.id, cls.code, null);

    return HttpResponse.json(cls, { status: 201 });
  }),

  /** PATCH /class-sections/:id — sua thong tin lop. CHI ADMIN, da chan boi `guard` o tren. */
  http.patch('*/api/class-sections/:id', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const cls = findClassSection(String(params.id));
    if (!cls) return notFound('Không tìm thấy lớp học phần.');

    const body = await readJson<Record<string, unknown>>(request);
    const loi = kiemLopHocPhan(body, cls.id);
    if (loi) return loi;

    cls.code = String(body!.code).trim();
    cls.name = String(body!.name).trim();
    cls.credits = Number(body!.credits);

    auditAs(g.user, 'CLASS_SECTION_UPDATE', 'ClassSection', cls.id, cls.code, null);
    return HttpResponse.json(cls);
  }),

  http.get('*/api/class-sections/:id/students', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN, ROLE.ORGANIZER]);
    if (!g.ok) return g.response;

    const cls = findClassSection(String(params.id));
    if (!cls) return notFound('Không tìm thấy lớp học phần.');

    // RBAC 4.1 — GV chi xem duoc danh sach SV cua lop minh phu trach.
    if (!hasRole(g.user, ROLE.ADMIN) && cls.lecturerId !== g.user.id) {
      return errorResponse(API_ERROR_CODE.FORBIDDEN, 'Bạn không phụ trách lớp học phần này.');
    }

    const ids = new Set(db.enrollments.get(cls.id) ?? []);
    const rows = db.students.filter((s) => ids.has(s.id));

    return HttpResponse.json(
      paginate(rows, readListParams(request), {
        searchable: (s) => [s.studentCode, s.fullName, s.email],
        sortValue: (s, f) => (f === 'fullName' ? s.fullName : s.studentCode),
      }),
    );
  }),

  // --- Ho so khuon mat (UC-06) ---

  http.get('*/api/face-profiles', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN, ROLE.ORGANIZER]);
    if (!g.ok) return g.response;

    const classSectionId = queryParam(request, 'classSectionId');
    const status = queryParam(request, 'status') as FaceProfileStatus | null;

    // BR-16 — GV chi xem trang thai ho so cua SV lop minh phu trach.
    if (!hasRole(g.user, ROLE.ADMIN)) {
      if (!classSectionId) {
        return validationError('Giảng viên phải chọn một lớp học phần.', {
          classSectionId: 'Bắt buộc',
        });
      }
      const cls = findClassSection(classSectionId);
      if (!cls) return notFound('Không tìm thấy lớp học phần.');
      if (cls.lecturerId !== g.user.id) {
        return errorResponse(API_ERROR_CODE.FORBIDDEN, 'Bạn không phụ trách lớp học phần này.');
      }
    }

    let rows = db.faceProfiles;
    if (classSectionId) {
      const ids = new Set(db.enrollments.get(classSectionId) ?? []);
      rows = rows.filter((p) => ids.has(p.studentId));
    }
    if (status) rows = rows.filter((p) => p.status === status);

    return HttpResponse.json(
      paginate(rows, readListParams(request), {
        searchable: (p) => [p.studentCode, p.fullName],
        sortValue: (p, f) => (f === 'fullName' ? p.fullName : p.studentCode),
      }),
    );
  }),

  /** BR-13 — chi ADMIN vo hieu hoa, bat buoc ly do + Audit Log. */
  http.post('*/api/face-profiles/:studentId/disable', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const profile = findFaceProfile(String(params.studentId));
    if (!profile) return notFound('Không tìm thấy hồ sơ khuôn mặt.');

    const body = await readJson<{ reason?: string }>(request);
    if (!body?.reason || body.reason.trim().length < MIN_REASON) {
      return validationError('Thao tác này bắt buộc nhập lý do.', {
        reason: `Nhập lý do, tối thiểu ${MIN_REASON} ký tự`,
      });
    }

    profile.status = FACE_PROFILE_STATUS.DISABLED;
    profile.updatedAt = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');

    auditAs(
      g.user,
      'FACE_PROFILE_DISABLE',
      'FaceProfile',
      profile.studentId,
      `${profile.studentCode} · ${profile.fullName}`,
      body.reason.trim(),
    );
    return HttpResponse.json(profile);
  }),

  /** BR-11 — xoa embedding, trang thai ve NOT_ENROLLED. Ban ghi hanh dong van nam lai trong log. */
  http.delete('*/api/face-profiles/:studentId', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const profile = findFaceProfile(String(params.studentId));
    if (!profile) return notFound('Không tìm thấy hồ sơ khuôn mặt.');

    const body = await readJson<{ reason?: string }>(request);
    if (!body?.reason || body.reason.trim().length < MIN_REASON) {
      return validationError('Thao tác này bắt buộc nhập lý do.', {
        reason: `Nhập lý do, tối thiểu ${MIN_REASON} ký tự`,
      });
    }

    profile.status = FACE_PROFILE_STATUS.NOT_ENROLLED;
    profile.version = 0;
    profile.verifiedByName = null;
    profile.hasConsent = false;
    profile.updatedAt = new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');

    auditAs(
      g.user,
      'FACE_PROFILE_DELETE',
      'FaceProfile',
      profile.studentId,
      `${profile.studentCode} · ${profile.fullName}`,
      body.reason.trim(),
    );
    return HttpResponse.json(profile);
  }),

  // --- Audit Log (UC-07) — chi ADMIN, chi doc ---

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
    if (from) rows = rows.filter((l) => l.createdAt >= from);
    if (to) rows = rows.filter((l) => l.createdAt <= to);

    return HttpResponse.json(
      paginate(rows, readListParams(request), {
        searchable: (l) => [l.actorName, l.action, l.targetLabel, l.reason ?? ''],
        sortValue: (l) => l.createdAt,
      }),
    );
  }),

  /**
   * GET /admin/overview — THEM VAO HOP DONG 22/09/2026 (Phu luc A.7).
   *
   * May chu tinh san. Khong de trinh duyet goi sau endpoint roi tu cong: sau
   * lan goi la sau co hoi lech nhau, va cong o FE nghia la cong thuc NFR-01
   * ton tai o hai noi roi mot ngay chung khac nhau.
   */
  http.get('*/api/admin/overview', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const soHoSoActive = db.faceProfiles.filter(
      (p) => p.status === FACE_PROFILE_STATUS.ACTIVE,
    ).length;

    const buoiDaXacNhan = db.sessions.filter((s) => s.status === SESSION_STATUS.CONFIRMED);
    const idDaXacNhan = new Set(buoiDaXacNhan.map((s) => s.id));

    /** NFR-01 — cung cong thuc voi reports.ts, don vi la cap (sinh vien, buoi). */
    const thamGia = db.attendance.filter(
      (r) => idDaXacNhan.has(r.sessionId) && r.status === ATTENDANCE_STATUS.PRESENT,
    );
    const thuCong = thamGia.filter((r) => r.source === ATTENDANCE_SOURCE.MANUAL);

    return HttpResponse.json({
      classSectionCount: db.classSections.length,
      studentCount: db.students.length,
      faceProfileActiveCount: soHoSoActive,
      faceProfileActivePercent: db.students.length
        ? Number(((soHoSoActive / db.students.length) * 100).toFixed(1))
        : 0,
      openSessionCount: db.sessions.filter((s) => s.status === SESSION_STATUS.OPEN).length,
      manualRatePercent: thamGia.length
        ? Number(((thuCong.length / thamGia.length) * 100).toFixed(2))
        : 0,
      totalStudentSessions: thamGia.length,
      manualStudentSessions: thuCong.length,
      generatedAt: new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00'),
    });
  }),
];
