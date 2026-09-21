import { HttpResponse, http } from 'msw';
import { SESSION_STATUS } from '@/shared/constants/attendance';
import { ROLE } from '@/shared/constants/roles';
import { db, findFaceProfile, findSession } from '../db';
import { guard, studentIdOf } from '../session';
import { forbidden, mockDelay, notFound, queryParam } from '../utils';

/**
 * Endpoint cua sinh vien. RBAC 4.3 — SV chi xem duoc ket qua CUA CHINH MINH.
 * Khong co tham so studentId o bat ky endpoint nao: danh tinh lay tu token.
 */
export const studentHandlers = [
  http.get('*/api/me/attendance', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.STUDENT]);
    if (!g.ok) return g.response;

    const studentId = studentIdOf(g.user);
    if (!studentId) return forbidden();

    const classSectionId = queryParam(request, 'classSectionId');
    const sessionIds = new Set(
      db.sessions
        .filter((s) => !classSectionId || s.classSectionId === classSectionId)
        // SV khong nhin thay buoi dang mo cua nguoi khac; chi buoi da dong/xac nhan.
        .filter((s) => s.status !== SESSION_STATUS.OPEN)
        .map((s) => s.id),
    );

    const rows = db.attendance.filter(
      (r) => r.studentId === studentId && sessionIds.has(r.sessionId),
    );

    return HttpResponse.json(
      rows.map((r) => {
        const session = findSession(r.sessionId)!;
        return {
          record: r,
          session: {
            id: session.id,
            classSectionCode: session.classSectionCode,
            classSectionName: session.classSectionName,
            periods: session.periods,
            openedAt: session.openedAt,
            status: session.status,
          },
        };
      }),
    );
  }),

  http.get('*/api/me/sessions/:id', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.STUDENT]);
    if (!g.ok) return g.response;

    const studentId = studentIdOf(g.user);
    if (!studentId) return forbidden();

    const sessionId = String(params.id);
    const record = db.attendance.find(
      (r) => r.sessionId === sessionId && r.studentId === studentId,
    );
    // 404 chu khong phai 403: khong lo cho SV biet buoi do co ton tai hay khong.
    if (!record) return notFound('Không tìm thấy buổi học của bạn.');

    const session = findSession(sessionId)!;
    const summary = db.presenceIntervals
      .filter((i) => i.sessionId === sessionId && i.studentId === studentId)
      .reduce((sum, i) => sum + (i.durationSeconds ?? 0) / 60, 0);

    return HttpResponse.json({
      session,
      record,
      /** BR-29 — luon la UOC TINH, man hinh phai hien kem chu do. */
      presenceMinutes: summary > 0 ? Math.round(summary) : null,
      isEstimated: true,
    });
  }),

  /** BR-16/RBAC 4.2 — SV chi xem TRANG THAI ho so cua chinh minh. Khong anh, khong embedding. */
  http.get('*/api/me/face-profile', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.STUDENT]);
    if (!g.ok) return g.response;

    const studentId = studentIdOf(g.user);
    if (!studentId) return forbidden();

    const profile = findFaceProfile(studentId);
    return profile ? HttpResponse.json(profile) : notFound('Chưa có hồ sơ khuôn mặt.');
  }),
];
