import { HttpResponse, http } from 'msw';
import { SESSION_STATUS } from '@/shared/constants/attendance';
import { ROLE } from '@/shared/constants/roles';
import { db, findFaceProfile, findSession } from '../db';
import { guard, studentIdOf } from '../session';
import { absenceLevelOf, buildReport } from './reports';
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
            // Phu luc A.16 — de S-41 loc theo lop bang id, khong bang ma lop.
            classSectionId: session.classSectionId,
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
      // BR-29 — kem so su kien GV da hieu chinh cua CHINH SV nay (Phu luc A.16).
      correctedEventCount: db.presenceEvents.filter(
        (e) => e.sessionId === sessionId && e.studentId === studentId && e.corrected,
      ).length,
      isEstimated: true,
    });
  }),

  /**
   * GET /me/class-sections — Phu luc A.16. Chuyen can CUA CHINH SV theo tung lop.
   * Lay dung dong cua SV tu `buildReport` — cong thuc % vang chi nam MOT cho, man
   * hinh SV va bao cao GV khong the lech nhau. Chi tinh buoi DA XAC NHAN (BR-08).
   */
  http.get('*/api/me/class-sections', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.STUDENT]);
    if (!g.ok) return g.response;

    const studentId = studentIdOf(g.user);
    if (!studentId) return forbidden();

    const cacLop = db.classSections.filter((c) => (db.enrollments.get(c.id) ?? []).includes(studentId));
    return HttpResponse.json(
      cacLop.map((c) => {
        const dong = buildReport(c.id).rows.find((r) => r.studentId === studentId)!;
        return {
          classSectionId: c.id,
          code: c.code,
          name: c.name,
          totalPeriods: c.totalPeriods,
          absenceThresholdPercent: c.absenceThresholdPercent,
          sessionsConfirmed: dong.sessionsTotal,
          absentPeriods: dong.absentPeriods,
          excusedPeriods: dong.excusedPeriods,
          absencePercent: dong.absencePercent,
          exceedsThreshold: dong.exceedsThreshold,
          absenceLevel: absenceLevelOf(dong.absencePercent, c.absenceThresholdPercent),
        };
      }),
    );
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
