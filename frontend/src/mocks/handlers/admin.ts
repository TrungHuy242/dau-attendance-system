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
import {
  IMPORT_ACCEPT,
  IMPORT_MAX_BYTES,
  IMPORT_PREVIEW_TTL_MINUTES,
  IMPORT_ROW_KIND,
  type ImportRowKind,
} from '@/shared/constants/imports';
import type { ClassSection, ImportPreviewRow, User } from '@/shared/schemas';
import { appendAuditLog, db, findClassSection, findFaceProfile, findUser, setPassword } from '../db';
import { bumpTokenVersion, guard } from '../session';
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
 * Ban xem truoc DUNG SAN cho lop mock. Backend that se dung tu file Excel.
 * Co du ca ba loai dong, va mot dong DA CO co ho ten lech de thu canh bao.
 */
function dungBanXemTruoc(): ImportPreviewRow[] {
  const daCo = db.students.slice(0, 3);
  const dong = (r: Partial<ImportPreviewRow> & { row: number; kind: ImportRowKind }) => ({
    studentCode: null,
    fullName: null,
    email: null,
    existingFullName: null,
    errors: [],
    ...r,
  });

  return [
    dong({
      row: 1,
      kind: IMPORT_ROW_KIND.NEW,
      studentCode: '2100000901',
      fullName: 'Nguyễn Thị Hạ Vy',
      email: 'sv.2100000901@dau.edu.vn',
    }),
    dong({
      row: 2,
      kind: IMPORT_ROW_KIND.NEW,
      studentCode: '2100000902',
      fullName: 'Trương Đắc Lộc',
      email: 'sv.2100000902@dau.edu.vn',
    }),
    dong({
      row: 3,
      kind: IMPORT_ROW_KIND.EXISTING,
      studentCode: daCo[0]!.studentCode,
      fullName: daCo[0]!.fullName,
      email: daCo[0]!.email,
    }),
    // Ho ten trong file KHAC ho ten dang luu — canh bao, van cho nhap.
    dong({
      row: 4,
      kind: IMPORT_ROW_KIND.EXISTING,
      studentCode: daCo[1]!.studentCode,
      fullName: `${daCo[1]!.fullName} (viết sai)`,
      email: daCo[1]!.email,
      existingFullName: daCo[1]!.fullName,
    }),
    dong({
      row: 5,
      kind: IMPORT_ROW_KIND.ERROR,
      studentCode: null,
      fullName: 'Phạm Quốc Bảo',
      email: 'sv.2100000903@dau.edu.vn',
      errors: [{ row: 5, column: 'MSSV', message: 'Thiếu mã số sinh viên' }],
    }),
    dong({
      row: 6,
      kind: IMPORT_ROW_KIND.ERROR,
      studentCode: '2100000901',
      fullName: 'Lê Hoàng Bảo Trân',
      email: 'sv.2100000904@dau.edu.vn',
      errors: [{ row: 6, column: 'MSSV', message: 'Mã số sinh viên bị trùng với dòng 1' }],
    }),
    dong({
      row: 7,
      kind: IMPORT_ROW_KIND.ERROR,
      studentCode: '2100000905',
      fullName: 'Đỗ Minh Khuê',
      email: 'sv.2100000905@dau',
      errors: [{ row: 7, column: 'Email', message: 'Email không đúng định dạng' }],
    }),
  ];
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
  const totalPeriods = Number(body?.totalPeriods);
  const nguong = Number(body?.absenceThresholdPercent);

  if (!code) details.code = 'Nhập mã lớp học phần';
  if (!name) details.name = 'Nhập tên học phần';
  if (!Number.isInteger(credits) || credits <= 0) details.credits = 'Số tín chỉ phải là số nguyên dương';
  if (!Number.isInteger(totalPeriods) || totalPeriods <= 0)
    details.totalPeriods = 'Tổng số tiết phải là số nguyên dương';
  if (!Number.isFinite(nguong) || nguong < 0 || nguong > 100)
    details.absenceThresholdPercent = 'Ngưỡng vắng nằm trong khoảng 0–100';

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
    actorRole: user.role,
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
    let rows = role ? db.users.filter((u) => u.role === role) : db.users;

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
      role?: Role;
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
    if (!body?.role || !(body.role in ROLE)) details.role = 'Chọn vai trò';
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
      role: body!.role!,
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

    const body = await readJson<Partial<Pick<User, 'fullName' | 'email' | 'role'>>>(request);

    /**
     * Tu ha vai tro cua chinh minh la tu khoa minh ra khoi khu quan tri, va
     * khong the tu sua lai duoc nua. Doi ten hay email cua minh thi khong sao.
     */
    if (user.id === g.user.id && body?.role && body.role !== user.role) {
      return businessRuleViolation('Không tự đổi vai trò của chính mình.');
    }

    if (body?.fullName) user.fullName = body.fullName.trim();
    if (body?.email) user.email = body.email.trim();
    if (body?.role) user.role = body.role;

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
      totalPeriods: Number(body!.totalPeriods),
      absenceThresholdPercent: Number(body!.absenceThresholdPercent),
    };

    db.classSections.push(cls);
    db.enrollments.set(cls.id, []);
    auditAs(g.user, 'CLASS_SECTION_CREATE', 'ClassSection', cls.id, cls.code, null);

    return HttpResponse.json(cls, { status: 201 });
  }),

  /**
   * PATCH /class-sections/:id — sua thong tin lop, trong do co
   * `absenceThresholdPercent` (BR-09). CHI ADMIN, da chan boi `guard` o tren.
   */
  http.patch('*/api/class-sections/:id', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const cls = findClassSection(String(params.id));
    if (!cls) return notFound('Không tìm thấy lớp học phần.');

    const body = await readJson<Record<string, unknown>>(request);
    const loi = kiemLopHocPhan(body, cls.id);
    if (loi) return loi;

    const nguongCu = cls.absenceThresholdPercent;
    const nguongMoi = Number(body!.absenceThresholdPercent);

    /**
     * BR-09 — DOI NGUONG VANG BAT BUOC LY DO.
     *
     * Nguong khong chi ap cho tuong lai: no tinh tren tong tiet vang da tich
     * luy, nen ha nguong giua hoc ky lam mot loat sinh vien dang "an toan" bong
     * thanh "vuot nguong" cho tat ca cac buoi DA qua. Mot thao tac dao nguoc
     * canh bao cua ca hoc ky phai giai trinh duoc.
     * File 01 muc 4.1 da them dong tuong ung.
     */
    if (nguongCu !== nguongMoi) {
      const reason = String(body?.reason ?? '').trim();
      if (reason.length < MIN_REASON) {
        return validationError('Đổi ngưỡng vắng bắt buộc nhập lý do.', {
          reason: `Nhập lý do, tối thiểu ${MIN_REASON} ký tự`,
        });
      }
    }

    cls.code = String(body!.code).trim();
    cls.name = String(body!.name).trim();
    cls.credits = Number(body!.credits);
    cls.totalPeriods = Number(body!.totalPeriods);
    cls.absenceThresholdPercent = Number(body!.absenceThresholdPercent);

    /**
     * Ghi Audit Log khi nguong vang doi. BR-09 la tham so quyet dinh ai bi canh
     * bao vuot nguong, doi no lang le thi sau nay khong ai truy duoc vi sao con
     * so hom nay khac hom qua. Khong bat nhap ly do (RBAC khong danh 📝 cho
     * thao tac nay), nhung phai co dau vet.
     */
    if (nguongCu !== cls.absenceThresholdPercent) {
      auditAs(
        g.user,
        'ABSENCE_THRESHOLD_UPDATE',
        'ClassSection',
        cls.id,
        `${cls.code}: ${nguongCu}% -> ${cls.absenceThresholdPercent}%`,
        String(body?.reason ?? '').trim(),
      );
    } else {
      auditAs(g.user, 'CLASS_SECTION_UPDATE', 'ClassSection', cls.id, cls.code, null);
    }

    return HttpResponse.json(cls);
  }),

  http.get('*/api/class-sections/:id/students', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN, ROLE.LECTURER]);
    if (!g.ok) return g.response;

    const cls = findClassSection(String(params.id));
    if (!cls) return notFound('Không tìm thấy lớp học phần.');

    // RBAC 4.1 — GV chi xem duoc danh sach SV cua lop minh phu trach.
    if (g.user.role === ROLE.LECTURER && cls.lecturerId !== g.user.id) {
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

  http.put('*/api/class-sections/:id/lecturer', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const cls = findClassSection(String(params.id));
    if (!cls) return notFound('Không tìm thấy lớp học phần.');

    const body = await readJson<{ lecturerId?: string | null; reason?: string }>(request);
    if (!body?.reason || body.reason.trim().length < MIN_REASON) {
      return validationError('Thao tác này bắt buộc nhập lý do.', {
        reason: `Nhập lý do, tối thiểu ${MIN_REASON} ký tự`,
      });
    }

    /**
     * BR-02: moi lop toi da mot buoi OPEN. Doi hay go giang vien trong luc buoi
     * do dang chay la keo ghe khoi nguoi dang ngoi: giang vien cu mat quyen goi
     * /sessions/:id/recognize giua chung, con giang vien moi thua ke mot buoi
     * minh khong mo. Bat dong buoi truoc.
     */
    const dangCoBuoiMo = db.sessions.some(
      (s) => s.classSectionId === cls.id && s.status === SESSION_STATUS.OPEN,
    );
    if (dangCoBuoiMo) {
      return errorResponse(
        API_ERROR_CODE.CONFLICT,
        'Lớp đang có buổi điểm danh mở. Giảng viên cần đóng buổi trước khi đổi phân công.',
      );
    }

    const lecturer = body.lecturerId ? findUser(body.lecturerId) : null;
    if (body.lecturerId && (!lecturer || lecturer.role !== ROLE.LECTURER)) {
      return validationError('Giảng viên không hợp lệ.', { lecturerId: 'Chọn một giảng viên' });
    }

    cls.lecturerId = lecturer?.id ?? null;
    cls.lecturerName = lecturer?.fullName ?? null;

    auditAs(g.user, 'LECTURER_ASSIGN', 'ClassSection', cls.id, cls.code, body.reason.trim());
    return HttpResponse.json(cls);
  }),

  // --- Ho so khuon mat (UC-06) ---

  http.get('*/api/face-profiles', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN, ROLE.LECTURER]);
    if (!g.ok) return g.response;

    const classSectionId = queryParam(request, 'classSectionId');
    const status = queryParam(request, 'status') as FaceProfileStatus | null;

    // BR-16 — GV chi xem trang thai ho so cua SV lop minh phu trach.
    if (g.user.role === ROLE.LECTURER) {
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

  // --- Import sinh vien (UC-04) ---

  /**
   * POST /imports/students/preview
   *
   * DOC FILE EXCEL LA VIEC CUA BACKEND (STEP6 muc 2). Lop mock khong doc file —
   * no chi kiem phan kiem duoc (duoi file, dung luong) roi tra ve mot ban xem
   * truoc DUNG SAN, co du ca ba loai dong va ca ca ho ten lech, de man hinh
   * S-13 co du thu ma hien.
   */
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

    /**
     * BR-09 — dem sinh vien vuot nguong, tinh tren TONG tiet cua hoc phan.
     * Phep so sanh dung `>` (nghiem ngat), thong nhat voi reports.ts. Xem TODO.md.
     */
    let overThresholdCount = 0;
    for (const cls of db.classSections) {
      if (!cls.totalPeriods) continue;
      for (const studentId of db.enrollments.get(cls.id) ?? []) {
        const tietVang = db.attendance
          .filter((r) => r.studentId === studentId && idDaXacNhan.has(r.sessionId))
          .reduce((tong, r) => tong + r.absentPeriods, 0);
        if ((tietVang / cls.totalPeriods) * 100 > cls.absenceThresholdPercent) {
          overThresholdCount += 1;
        }
      }
    }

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
      overThresholdCount,
      manualRatePercent: thamGia.length
        ? Number(((thuCong.length / thamGia.length) * 100).toFixed(2))
        : 0,
      totalStudentSessions: thamGia.length,
      manualStudentSessions: thuCong.length,
      generatedAt: new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00'),
    });
  }),

  http.post('*/api/imports/students/preview', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const form = await request.formData().catch(() => null);
    const classSectionId = String(form?.get('classSectionId') ?? '');
    const file = form?.get('file');

    const cls = findClassSection(classSectionId);
    if (!cls) return validationError('Chưa chọn lớp học phần.', { classSectionId: 'Bắt buộc' });

    if (!(file instanceof File)) {
      return validationError('Chưa chọn file.', { file: 'Bắt buộc' });
    }
    if (!file.name.toLowerCase().endsWith(IMPORT_ACCEPT)) {
      return validationError('Chỉ nhận file Excel (.xlsx).', {
        file: `Chỉ nhận file ${IMPORT_ACCEPT}`,
      });
    }
    if (file.size > IMPORT_MAX_BYTES) {
      return validationError('File vượt quá dung lượng cho phép.', {
        file: `File tối đa ${Math.round(IMPORT_MAX_BYTES / 1024 / 1024)} MB`,
      });
    }

    const rows = dungBanXemTruoc();
    const token = `preview-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const expiresAt = Date.now() + IMPORT_PREVIEW_TTL_MINUTES * 60_000;

    db.importPreviews.set(token, {
      token,
      classSectionId: cls.id,
      fileName: file.name,
      expiresAt,
      usedAt: null,
      rows,
    });

    const dem = (k: ImportRowKind) => rows.filter((r) => r.kind === k).length;

    return HttpResponse.json({
      previewToken: token,
      expiresAt: new Date(expiresAt).toISOString().replace(/\.\d{3}Z$/, '+00:00'),
      classSectionId: cls.id,
      classSectionCode: cls.code,
      fileName: file.name,
      totalRows: rows.length,
      newCount: dem(IMPORT_ROW_KIND.NEW),
      existingCount: dem(IMPORT_ROW_KIND.EXISTING),
      errorCount: dem(IMPORT_ROW_KIND.ERROR),
      rows,
    });
  }),

  /**
   * POST /imports/students/commit — chi nhan `previewToken`.
   *
   * Du lieu nam o may chu tu buoc xem truoc, nen khong the sua giua hai buoc.
   * Ma dung MOT LAN: bam xac nhan lan hai tra 409 chu khong nhan doi du lieu.
   */
  http.post('*/api/imports/students/commit', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const body = await readJson<{ previewToken?: string }>(request);
    const ban = body?.previewToken ? db.importPreviews.get(body.previewToken) : undefined;

    if (!ban) return notFound('Bản xem trước không còn hiệu lực. Vui lòng tải lại file.');
    if (ban.usedAt !== null) {
      return errorResponse(
        API_ERROR_CODE.CONFLICT,
        'Bản xem trước này đã được nhập rồi. Tải lại file nếu muốn nhập tiếp.',
      );
    }
    if (Date.now() > ban.expiresAt) {
      db.importPreviews.delete(ban.token);
      return errorResponse(
        API_ERROR_CODE.CONFLICT,
        `Bản xem trước đã quá ${IMPORT_PREVIEW_TTL_MINUTES} phút. Vui lòng tải lại file.`,
      );
    }

    /**
     * Con BAT KY dong loi nao thi khong nhap gi ca. Nhap mot nua roi sua file
     * nhap lai la cach nhanh nhat sinh du lieu trung (STEP6 muc 4).
     */
    if (ban.rows.some((r) => r.kind === IMPORT_ROW_KIND.ERROR)) {
      return businessRuleViolation(
        'File còn dòng lỗi. Sửa file rồi tải lại; hệ thống không nhập một phần.',
      );
    }

    const cls = findClassSection(ban.classSectionId);
    if (!cls) return notFound('Không tìm thấy lớp học phần.');

    const danhSach = db.enrollments.get(cls.id) ?? [];
    let insertedCount = 0;
    let linkedCount = 0;

    let accountCount = 0;

    for (const dong of ban.rows) {
      if (!dong.studentCode) continue;
      let sv = db.students.find((x) => x.studentCode === dong.studentCode);

      if (!sv) {
        sv = {
          id: `st-import-${dong.studentCode}`,
          studentCode: dong.studentCode,
          fullName: dong.fullName ?? dong.studentCode,
          email: dong.email ?? `${dong.studentCode}@dau.edu.vn`,
        };
        db.students.push(sv);
        insertedCount += 1;
      } else {
        // DA CO: chi them vao lop, KHONG sua ho ten hay email dang luu.
        linkedCount += 1;
      }

      /**
       * TAO TAI KHOAN DANG NHAP cho sinh vien chua co.
       *
       * Ap cho ca dong MOI lan dong DA CO chua co tai khoan: mot sinh vien co
       * the da nam trong he thong tu lan import truoc ma van chua bao gio dang
       * nhap duoc. Da co tai khoan roi thi KHONG dung toi.
       *
       * Mat khau ban dau = MSSV, kem `mustChangePassword` nen sinh vien bi ep
       * doi ngay lan dang nhap dau. Mat khau doan duoc, nhung cua so rui ro chi
       * keo dai tu luc import toi lan dang nhap dau tien — xem SEC-02 trong
       * TODO.md de biet gioi han va huong phat trien.
       */
      const daCoTaiKhoan = db.users.some((u) => u.email.toLowerCase() === sv.email.toLowerCase());
      if (!daCoTaiKhoan) {
        const taiKhoan: User = {
          id: `u-sv-import-${sv.studentCode}`,
          fullName: sv.fullName,
          email: sv.email,
          role: ROLE.STUDENT,
          isActive: true,
          mustChangePassword: true,
          createdAt: new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00'),
        };
        db.users.push(taiKhoan);
        setPassword(taiKhoan.id, sv.studentCode);
        db.studentIdOfUser.set(taiKhoan.id, sv.id);
        accountCount += 1;
      }

      // IMPORT CHI THEM. Khong bao gio xoa SV dang co trong lop ma vang trong file.
      if (!danhSach.includes(sv.id)) danhSach.push(sv.id);
    }

    db.enrollments.set(cls.id, danhSach);
    cls.studentCount = danhSach.length;
    ban.usedAt = Date.now();

    /**
     * Audit Log ghi SO LUONG, khong ghi danh sach ten hay MSSV.
     * Log la noi nhieu nguoi doc duoc va giu lau; nhet ca danh sach lop vao do
     * la tao them mot ban sao du lieu sinh vien o cho khong ai nghi toi.
     */
    auditAs(
      g.user,
      'STUDENT_IMPORT',
      'ClassSection',
      cls.id,
      `${cls.code} · mới ${insertedCount} · đã có ${linkedCount} · tài khoản ${accountCount} · tổng ${ban.rows.length}`,
      null,
    );

    return HttpResponse.json({
      insertedCount,
      linkedCount,
      accountCount,
      classStudentCount: danhSach.length,
    });
  }),
];
