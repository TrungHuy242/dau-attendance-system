import { HttpResponse, http } from 'msw';
import { ATTENDANCE_SOURCE, ATTENDANCE_STATUS, FACE_PROFILE_STATUS, SESSION_STATUS } from '@/shared/constants/attendance';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { EVENT_TEAM } from '@/shared/constants/events';
import { ROLE } from '@/shared/constants/roles';
import type { IdentityVerification } from '@/shared/schemas';
import { primaryRole } from '@/shared/utils/roles';
import type { IdentityVerificationRecord } from '../data';
import { appendAuditLog, boChoXacMinh, db, findFaceProfile, findSession, nhanTaiSuKien, recomputeSessionStats } from '../db';
import { guard, guardSessionScope } from '../session';
import { tuDongDongPhien } from '../suKien';
import { errorResponse, forbidden, mockDelay, notFound, readJson, validationError } from '../utils';

/**
 * Xac minh giay to TAI SU KIEN (UC-25, BR-36). Luot cho sinh ra o `recognize.ts` khi ho so
 * PENDING_VERIFICATION qua thu thach (NEEDS_VERIFICATION) — o do KHONG tao ban ghi.
 *
 * Chi NGUOI QUAN LY CUA DUNG SU KIEN: `guard([ORGANIZER])` loai Admin (Admin khong kiem vai tro),
 * `guardSessionScope` loai nguoi quan ly su kien khac. FE xac minh bang ma luot (`vid`) do may chu
 * cap — khong bao gio bang id nguoi tham gia (CLAUDE.md muc 6).
 */

const MIN_REASON = 5;
const bayGio = () => new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00');

/** Man check-in quay ve dam dong (SEC-02): chi ho ten + don vi. */
function luotRa(v: IdentityVerificationRecord): IdentityVerification {
  const r = db.attendance.find((x) => x.sessionId === v.sessionId && x.participantId === v.participantId)!;
  return { id: v.id, sessionId: v.sessionId, fullName: r.fullName, organization: r.organization, createdAt: v.createdAt, status: v.status };
}

export const verificationHandlers = [
  http.get('*/api/sessions/:id/verifications', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const sessionId = String(params.id);
    const scope = guardSessionScope(g.user, sessionId, [EVENT_TEAM.OPERATIONS, EVENT_TEAM.GUESTS]);
    if (scope) return scope;
    // Khop backend (B10): nguoi da co ban ghi check-in (vd. thu cong trong luc cho) khong con nam trong khung.
    const daVao = (pid: string) => db.attendance.some((a) => a.sessionId === sessionId && a.participantId === pid && a.source !== null);
    const rows = db.identityVerifications
      .filter((v) => v.sessionId === sessionId && v.status === 'PENDING' && !daVao(v.participantId))
      .map(luotRa);
    return HttpResponse.json(rows);
  }),

  http.post('*/api/sessions/:id/verifications/:vid/:quyetDinh', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const sessionId = String(params.id);
    const scope = guardSessionScope(g.user, sessionId, [EVENT_TEAM.OPERATIONS]);
    if (scope) return scope;

    const quyetDinh = String(params.quyetDinh);
    if (quyetDinh !== 'match' && quyetDinh !== 'mismatch') return notFound('Không có thao tác này.');
    const v = db.identityVerifications.find((x) => x.id === String(params.vid) && x.sessionId === sessionId);
    if (!v) return notFound('Không tìm thấy lượt chờ xác minh.');

    tuDongDongPhien(sessionId);
    if (findSession(sessionId)!.status !== SESSION_STATUS.OPEN) {
      return errorResponse(API_ERROR_CODE.SESSION_CLOSED, 'Phiên check-in đã đóng. Check-in thủ công ở màn hình kết quả.');
    }
    if (v.status !== 'PENDING') return errorResponse(API_ERROR_CODE.CONFLICT, 'Lượt này đã được xác minh.');
    // BR-18 — xung dot loi ich: khong tu xac minh cho chinh minh.
    if (v.participantId === g.user.id) return forbidden('Bạn không tự xác minh cho chính mình ở sự kiện mình quản lý.');

    const hs = findFaceProfile(v.participantId);
    if (!hs || hs.status !== FACE_PROFILE_STATUS.PENDING_VERIFICATION) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Hồ sơ khuôn mặt không còn ở trạng thái chờ xác minh.');
    }
    const banGhi = db.attendance.find((r) => r.sessionId === sessionId && r.participantId === v.participantId)!;
    const nhanDoiTuong = nhanTaiSuKien(sessionId, hs.fullName, hs.email);

    if (quyetDinh === 'mismatch') {
      const body = await readJson<{ reason?: string }>(request);
      const lyDo = body?.reason?.trim() ?? '';
      if (lyDo.length < MIN_REASON) {
        return validationError('"Không đúng người" bắt buộc nhập lý do.', { reason: `Nhập lý do, tối thiểu ${MIN_REASON} ký tự` });
      }
      // KHONG tao ban ghi. Ho so ve NOT_ENROLLED, xoa dac trung (BR-36).
      hs.status = FACE_PROFILE_STATUS.NOT_ENROLLED;
      hs.version = 0;
      hs.hasConsent = false;
      hs.updatedAt = bayGio();
      boChoXacMinh(hs.userId);
      v.status = 'MISMATCHED';
      v.decidedAt = bayGio();
      v.decidedById = g.user.id;
      v.reason = lyDo;
      appendAuditLog({
        actorName: g.user.fullName,
        actorRole: primaryRole(g.user.roles),
        action: 'FACE_VERIFY_MISMATCH',
        targetType: 'FaceProfile',
        targetId: hs.userId,
        targetLabel: nhanDoiTuong,
        reason: lyDo,
      });
      return HttpResponse.json({ verification: luotRa(v) });
    }

    // "Giay to khop" — trong luc cho, nguoi nay co the da duoc check-in thu cong.
    if (banGhi.source !== null) return errorResponse(API_ERROR_CODE.CONFLICT, 'Người này đã có bản ghi check-in.');
    hs.status = FACE_PROFILE_STATUS.ACTIVE;
    hs.updatedAt = bayGio();
    boChoXacMinh(hs.userId);
    banGhi.status = ATTENDANCE_STATUS.PRESENT;
    banGhi.source = ATTENDANCE_SOURCE.FACE;
    banGhi.similarityScore = v.similarity;
    banGhi.livenessPassed = true;
    banGhi.recordedAt = bayGio();
    banGhi.identityVerified = true;
    banGhi.inside = true;
    recomputeSessionStats(sessionId);
    v.status = 'MATCHED';
    v.decidedAt = bayGio();
    v.decidedById = g.user.id;
    appendAuditLog({
      actorName: g.user.fullName,
      actorRole: primaryRole(g.user.roles),
      action: 'FACE_VERIFY_MATCH',
      targetType: 'FaceProfile',
      targetId: hs.userId,
      targetLabel: nhanDoiTuong,
      reason: null,
    });
    return HttpResponse.json({ verification: luotRa(v), record: { ...banGhi } });
  }),
];
