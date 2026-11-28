import { HttpResponse, http } from 'msw';
import dayjs from 'dayjs';
import { ATTENDANCE_SOURCE, ATTENDANCE_STATUS, MOVEMENT_DIRECTION, MOVEMENT_DIRECTION_LABEL, SESSION_STATUS, type MovementDirection } from '@/shared/constants/attendance';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { ROLE } from '@/shared/constants/roles';
import { primaryRole } from '@/shared/utils/roles';
import { appendAuditLog, db, findSession, recomputeSessionStats } from '../db';
import { guard, guardSessionScope } from '../session';
import { businessRuleViolation, errorResponse, forbidden, mockDelay, notFound, readJson, validationError } from '../utils';
import { nhatKyLuot } from './raVao';

/**
 * BR-67 — Truong ban them / xoa luot ra / vao SAU khi phien da xac nhan (docs/09 muc 2.2). Mock khop
 * `sua_luot_service` cua backend: chi Truong ban, phien CONFIRMED, khong sua cua chinh minh, vao / ra xen ke, ly do
 * >= 5 ky tu, moi lan sua mot dong lich su (field "movement") + nhat ky. Tra dong thoi gian moi (GET movements).
 */
const MIN_LY_DO = 5;
const moTa = (huong: MovementDirection, luc: string) => `${MOVEMENT_DIRECTION_LABEL[huong]} · ${dayjs(luc).format('HH:mm DD/MM')}`;

function xenKe(day: { direction: MovementDirection; at: string }[]): boolean {
  let mong: MovementDirection = MOVEMENT_DIRECTION.IN;
  for (const l of [...day].sort((a, b) => a.at.localeCompare(b.at))) {
    if (l.direction !== mong) return false;
    mong = mong === MOVEMENT_DIRECTION.IN ? MOVEMENT_DIRECTION.OUT : MOVEMENT_DIRECTION.IN;
  }
  return true;
}

async function banGhiDuocSua(request: Request, recordId: string) {
  const g = guard(request, [ROLE.ORGANIZER]);
  if (!g.ok) return { loi: g.response } as const;
  const r = db.attendance.find((x) => x.id === recordId);
  if (!r) return { loi: notFound('Không tìm thấy kết quả check-in.') } as const;
  // Khong truyen nhom nao: chi Truong ban (thanh vien moi nhom -> 403).
  const scope = guardSessionScope(g.user, r.sessionId);
  if (scope) return { loi: scope } as const;
  if (findSession(r.sessionId)?.status !== SESSION_STATUS.CONFIRMED) {
    return { loi: errorResponse(API_ERROR_CODE.CONFLICT, 'Phiên chưa xác nhận — dùng check-out / vào lại thủ công ở màn check-in.') } as const;
  }
  if (r.participantId === g.user.id) return { loi: forbidden('Không tự sửa lượt ra / vào của chính mình ở sự kiện mình quản lý.') } as const;
  if (r.status !== ATTENDANCE_STATUS.PRESENT || !r.recordedAt) {
    return { loi: businessRuleViolation('Người này không có mặt — không có lượt ra / vào để sửa.') } as const;
  }
  return { g, r } as const;
}

function capNhatTomTat(recordId: string) {
  const r = db.attendance.find((x) => x.id === recordId)!;
  const sau = nhatKyLuot.filter((l) => l.recordId === recordId).sort((a, b) => a.at.localeCompare(b.at));
  const cuoi = sau[sau.length - 1];
  r.movementCount = sau.length;
  r.inside = !cuoi || cuoi.direction === MOVEMENT_DIRECTION.IN;
  r.lastOutAt = cuoi && cuoi.direction === MOVEMENT_DIRECTION.OUT ? cuoi.at : null;
  recomputeSessionStats(r.sessionId);
}

function ghiLichSu(userName: string, role: ReturnType<typeof primaryRole>, recordId: string, cu: string | null, moi: string | null, lyDo: string, ten: string) {
  db.attendanceChanges.push({
    id: `chg-${db.attendanceChanges.length + 1}`,
    recordId,
    field: 'movement',
    oldValue: cu,
    newValue: moi,
    reason: lyDo,
    faceCorrectionKind: null,
    changedByName: userName,
    changedAt: new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00'),
  });
  appendAuditLog({
    action: 'ATTENDANCE_MOVEMENT_EDIT',
    actorName: userName,
    actorRole: role,
    targetType: 'AttendanceRecord',
    targetId: recordId,
    targetLabel: ten,
    reason: `${moi ? 'Thêm' : 'Xóa'} lượt ${moi ?? cu}: ${lyDo}`,
  });
}

const dongThoiGianMoi = (request: Request, recordId: string) =>
  fetch(new URL(`/api/attendance/${recordId}/movements`, request.url), { headers: request.headers });

export const suaLuotHandlers = [
  http.post('*/api/attendance/:recordId/movements', async ({ request, params }) => {
    await mockDelay();
    const kt = await banGhiDuocSua(request, String(params.recordId));
    if ('loi' in kt) return kt.loi;
    const { g, r } = kt;
    const body = await readJson<{ direction?: MovementDirection; at?: string; reason?: string }>(request);
    const lyDo = body?.reason?.trim() ?? '';
    if ((body?.direction !== MOVEMENT_DIRECTION.IN && body?.direction !== MOVEMENT_DIRECTION.OUT) || !body.at || lyDo.length < MIN_LY_DO) {
      return validationError('Dữ liệu nhập chưa hợp lệ.', { reason: 'Lý do tối thiểu 5 ký tự' });
    }
    const luc = new Date(body.at).toISOString().replace(/\.\d{3}Z$/, '+00:00');
    if (luc <= r.recordedAt!) return businessRuleViolation('Thời điểm phải sau lượt check-in.');
    if (Date.parse(luc) > Date.now()) return businessRuleViolation('Không thêm lượt ở tương lai.');
    const day = [{ direction: MOVEMENT_DIRECTION.IN, at: r.recordedAt! }, ...nhatKyLuot.filter((l) => l.recordId === r.id), { direction: body.direction, at: luc }];
    if (!xenKe(day)) return businessRuleViolation('Lượt không hợp lệ: vào / ra phải xen kẽ (sau lượt vào là lượt ra, và ngược lại).');
    nhatKyLuot.push({ recordId: r.id, direction: body.direction, at: luc, source: ATTENDANCE_SOURCE.MANUAL, manualReason: null, reasonNote: lyDo, actorName: g.user.fullName });
    capNhatTomTat(r.id);
    ghiLichSu(g.user.fullName, primaryRole(g.user.roles), r.id, null, moTa(body.direction, luc), lyDo, r.fullName);
    const moi = await dongThoiGianMoi(request, r.id);
    return HttpResponse.json(await moi.json(), { status: 201 });
  }),

  http.delete('*/api/attendance/:recordId/movements/:movementId', async ({ request, params }) => {
    await mockDelay();
    const kt = await banGhiDuocSua(request, String(params.recordId));
    if ('loi' in kt) return kt.loi;
    const { g, r } = kt;
    const lyDo = (await readJson<{ reason?: string }>(request))?.reason?.trim() ?? '';
    if (lyDo.length < MIN_LY_DO) return validationError('Dữ liệu nhập chưa hợp lệ.', { reason: 'Lý do tối thiểu 5 ký tự' });
    // Id luot mock = `${recordId}-mv-${chiSo}` (khop GET movements cua mock).
    const cua = nhatKyLuot.filter((l) => l.recordId === r.id);
    const chiSo = Number(String(params.movementId).split('-mv-')[1]);
    const luot = Number.isInteger(chiSo) ? cua[chiSo] : undefined;
    if (!luot) return notFound("Không tìm thấy lượt này (lượt check-in đầu tiên sửa ở 'Sửa kết quả').");
    const day = [{ direction: MOVEMENT_DIRECTION.IN, at: r.recordedAt! }, ...cua.filter((l) => l !== luot)];
    if (!xenKe(day)) return businessRuleViolation('Xóa lượt này làm vào / ra không còn xen kẽ — xóa lượt liền kề trước (hoặc xóa từ lượt cuối).');
    nhatKyLuot.splice(nhatKyLuot.indexOf(luot), 1);
    capNhatTomTat(r.id);
    ghiLichSu(g.user.fullName, primaryRole(g.user.roles), r.id, moTa(luot.direction, luot.at), null, lyDo, r.fullName);
    return HttpResponse.json(await (await dongThoiGianMoi(request, r.id)).json());
  }),
];
