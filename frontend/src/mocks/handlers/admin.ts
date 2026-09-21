import { HttpResponse, http } from 'msw';
import { FACE_PROFILE_STATUS, type FaceProfileStatus } from '@/shared/constants/attendance';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { ROLE, type Role } from '@/shared/constants/roles';
import type { User } from '@/shared/schemas';
import { appendAuditLog, db, findClassSection, findFaceProfile, findUser } from '../db';
import { guard } from '../session';
import {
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
    const rows = role ? db.users.filter((u) => u.role === role) : db.users;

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

    const body = await readJson<{ fullName?: string; email?: string; role?: Role }>(request);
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
      createdAt: new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00'),
    };
    db.users.push(user);

    auditAs(g.user, 'USER_CREATE', 'User', user.id, user.email, null);
    return HttpResponse.json(user, { status: 201 });
  }),

  http.patch('*/api/users/:id', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const user = findUser(String(params.id));
    if (!user) return notFound('Không tìm thấy tài khoản.');

    const body = await readJson<Partial<Pick<User, 'fullName' | 'email' | 'role'>>>(request);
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

    const body = await readJson<{ reason?: string }>(request);
    if (!body?.reason || body.reason.trim().length < MIN_REASON) {
      return validationError('Thao tác này bắt buộc nhập lý do.', {
        reason: `Nhập lý do, tối thiểu ${MIN_REASON} ký tự`,
      });
    }

    auditAs(g.user, 'USER_RESET_PASSWORD', 'User', user.id, user.email, body.reason.trim());
    return new HttpResponse(null, { status: 204 });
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

  http.post('*/api/imports/students/preview', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    // Mock tra ve mot ket qua co ca dong hop le lan dong loi, de man hinh co gi ma hien.
    return HttpResponse.json({
      rows: db.students.slice(0, 5).map((s) => ({
        studentCode: s.studentCode,
        fullName: s.fullName,
        email: s.email,
      })),
      errors: [
        { row: 6, column: 'studentCode', message: 'Mã số sinh viên bị trùng trong file' },
        { row: 9, column: 'email', message: 'Email không đúng định dạng' },
        { row: 12, column: 'fullName', message: 'Thiếu họ tên' },
      ],
    });
  }),

  http.post('*/api/imports/students/commit', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN]);
    if (!g.ok) return g.response;

    const body = await readJson<{ classSectionId?: string; rows?: unknown[] }>(request);
    if (!body?.classSectionId || !body.rows?.length) {
      return validationError('Chưa chọn lớp hoặc chưa có dòng nào để nhập.');
    }

    const cls = findClassSection(body.classSectionId);
    if (!cls) return notFound('Không tìm thấy lớp học phần.');

    auditAs(
      g.user,
      'STUDENT_IMPORT',
      'ClassSection',
      cls.id,
      `${cls.code} · ${body.rows.length} sinh viên`,
      null,
    );
    return HttpResponse.json({ insertedCount: body.rows.length, skippedCount: 0 });
  }),
];
