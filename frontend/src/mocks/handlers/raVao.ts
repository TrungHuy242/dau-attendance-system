import { HttpResponse, http } from 'msw';
import {
  ATTENDANCE_STATUS,
  MOVEMENT_DIRECTION,
  MOVEMENT_MANUAL_REASON,
  MOVEMENT_MANUAL_REASON_LABEL,
  SESSION_STATUS,
  type MovementDirection,
  type MovementManualReason,
} from '@/shared/constants/attendance';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { EVENT_TEAM } from '@/shared/constants/events';
import { ROLE } from '@/shared/constants/roles';
import type { AttendanceRecord } from '@/shared/schemas';
import { primaryRole } from '@/shared/utils/roles';
import { appendAuditLog, db, findSession, nhanTaiSuKien, recomputeSessionStats } from '../db';
import { guard, guardEventScope, guardSessionScope } from '../session';
import { bayGio, tuDongDongPhien } from '../suKien';
import { businessRuleViolation, errorResponse, forbidden, lyDoTuyChon, mockDelay, notFound, readJson, validationError } from '../utils';

/**
 * Ghi mot luot RA / VAO LAI vao ban ghi mock (docs/09). Mock khong giu bang luot rieng: chi cap nhat
 * cac truong tom tat ma may chu that tinh ra (inside, lastOutAt, movementCount). Du cho man hinh va e2e.
 */
export function ghiLuotMock(banGhi: AttendanceRecord, direction: MovementDirection, them: Partial<LuotMock> = {}): void {
  const luc = bayGio();
  banGhi.inside = direction === MOVEMENT_DIRECTION.IN;
  banGhi.lastOutAt = direction === MOVEMENT_DIRECTION.OUT ? luc : null;
  banGhi.movementCount += 1;
  nhatKyLuot.push({
    recordId: banGhi.id,
    direction,
    at: luc,
    source: 'FACE',
    manualReason: null,
    reasonNote: null,
    actorName: null,
    ...them,
  });
  recomputeSessionStats(banGhi.sessionId);
}

/** BR-79 — khop `MSG_CHI_CHECK_IN` cua backend (app/services/ra_vao.py). */
export const MSG_CHI_CHECK_IN =
  'Phiên này chỉ check-in. Trưởng ban bật "Có check-out" ở màn check-in trước khi ghi lượt ra.';

/** Mot luot SAU luot vao dau (khop bang attendance_movements). Giu trong bo nho cua tab nhu `db`. */
export interface LuotMock {
  recordId: string;
  direction: MovementDirection;
  at: string;
  source: 'FACE' | 'MANUAL';
  manualReason: MovementManualReason | null;
  reasonNote: string | null;
  actorName: string | null;
}

export const nhatKyLuot: LuotMock[] = [];

export const raVaoHandlers = [
  /** GET /reports/events/:id/movements — "Nhat ky ra/vao" (docs/09 muc 5b): luot vao dau + cac luot sau, theo thoi gian. */
  http.get('*/api/reports/events/:id/movements', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER, ROLE.ADMIN]);
    if (!g.ok) return g.response;
    const eventId = String(params.id);
    const scope = guardEventScope(g.user, eventId, [EVENT_TEAM.OPERATIONS, EVENT_TEAM.GUESTS]);
    if (scope) return scope;
    const phien = db.sessions.find((s) => s.eventId === eventId);
    if (!phien) return HttpResponse.json([]);
    const banGhi = db.attendance.filter(
      (r) => r.sessionId === phien.id && r.status === ATTENDANCE_STATUS.PRESENT && r.recordedAt && r.source,
    );
    const theoId = new Map(banGhi.map((r) => [r.id, r]));
    const chung = (r: AttendanceRecord) => ({ recordId: r.id, participantId: r.participantId, fullName: r.fullName, organization: r.organization });
    const dong = [
      ...banGhi.map((r) => ({
        ...chung(r), direction: MOVEMENT_DIRECTION.IN, at: r.recordedAt!, source: r.source!, firstIn: true,
        stationLabel: null, manualReason: r.manualReason, reasonNote: r.reasonNote, actorName: null,
      })),
      ...nhatKyLuot
        .filter((l) => theoId.has(l.recordId))
        .map((l) => ({
          ...chung(theoId.get(l.recordId)!), direction: l.direction, at: l.at, source: l.source, firstIn: false,
          stationLabel: null, manualReason: l.manualReason, reasonNote: l.reasonNote, actorName: l.actorName,
        })),
    ].sort((a, b) => a.at.localeCompare(b.at) || a.fullName.localeCompare(b.fullName, 'vi'));
    return HttpResponse.json(dong);
  }),

  /** POST /sessions/:id/attendance/manual-movement — BR-63: check-out / vao lai thu cong. */
  http.post('*/api/sessions/:id/attendance/manual-movement', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;

    const sessionId = String(params.id);
    const scope = guardSessionScope(g.user, sessionId, [EVENT_TEAM.OPERATIONS]);
    if (scope) return scope;

    tuDongDongPhien(sessionId);
    if (findSession(sessionId)!.status === SESSION_STATUS.CONFIRMED) {
      return errorResponse(API_ERROR_CODE.SESSION_CLOSED, 'Phiên đã xác nhận. Dùng chức năng sửa kết quả kèm lý do.');
    }
    if (!findSession(sessionId)!.checkoutEnabled) {
      return errorResponse(API_ERROR_CODE.BUSINESS_RULE_VIOLATION, MSG_CHI_CHECK_IN); // BR-79
    }

    const body = await readJson<{
      participantId?: string;
      direction?: MovementDirection;
      manualReason?: MovementManualReason;
      reasonNote?: string;
    }>(request);
    const details: Record<string, string> = {};
    if (!body?.participantId) details.participantId = 'Chưa chọn người tham gia';
    if (body?.direction !== MOVEMENT_DIRECTION.IN && body?.direction !== MOVEMENT_DIRECTION.OUT) details.direction = 'Chọn Vào hoặc Ra';
    if (!body?.manualReason || !(body.manualReason in MOVEMENT_MANUAL_REASON)) details.manualReason = 'Chọn một nguyên nhân';
    // N12: ly do chu tuy chon — nguyen nhan da du.
    const ghiChu = lyDoTuyChon(body?.reasonNote);
    if (ghiChu.loi) details.reasonNote = ghiChu.loi;
    if (Object.keys(details).length > 0) {
      return validationError('Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.', details);
    }

    // BR-53 — khong tu check-out / vao lai thu cong cho chinh minh. Chan o may chu, FE an chi la giao dien.
    if (body!.participantId === g.user.id) {
      return forbidden('Không tự check-out / vào lại thủ công cho chính mình ở sự kiện mình quản lý.');
    }
    const banGhi = db.attendance.find((r) => r.sessionId === sessionId && r.participantId === body!.participantId);
    if (!banGhi) return notFound('Người này không có trong danh sách đăng ký của sự kiện.');
    if (banGhi.status !== ATTENDANCE_STATUS.PRESENT || banGhi.source === null) {
      return businessRuleViolation('Người này chưa check-in nên chưa có lượt ra / vào.');
    }
    if (body!.direction === MOVEMENT_DIRECTION.OUT && !banGhi.inside) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Người này đã check-out — không cần check-out lại.');
    }
    if (body!.direction === MOVEMENT_DIRECTION.IN && banGhi.inside) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Người này đang ở trong hội trường — không cần vào lại.');
    }

    ghiLuotMock(banGhi, body!.direction!, {
      source: 'MANUAL',
      manualReason: body!.manualReason!,
      reasonNote: ghiChu.giaTri,
      actorName: g.user.fullName,
    });
    appendAuditLog({
      actorName: g.user.fullName,
      actorRole: primaryRole(g.user.roles),
      action: 'ATTENDANCE_MOVEMENT_MANUAL',
      targetType: 'AttendanceRecord',
      targetId: banGhi.id,
      targetLabel: nhanTaiSuKien(sessionId, banGhi.fullName, banGhi.organization),
      reason: ghiChu.giaTri ?? MOVEMENT_MANUAL_REASON_LABEL[body!.manualReason!],
    });
    return HttpResponse.json(banGhi);
  }),
];
