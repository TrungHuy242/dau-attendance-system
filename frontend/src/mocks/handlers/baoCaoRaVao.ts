import { HttpResponse, http } from 'msw';
import { ATTENDANCE_STATUS, MOVEMENT_DIRECTION, type MovementDirection } from '@/shared/constants/attendance';
import { EVENT_TEAM } from '@/shared/constants/events';
import { ROLE } from '@/shared/constants/roles';
import type { AttendanceMovement, EventFlowBucket } from '@/shared/schemas';
import { db, findEvent, sessionOfEvent } from '../db';
import { guard, guardEventScope, guardSessionScope } from '../session';
import { mockDelay, notFound } from '../utils';
import { nhatKyLuot } from './raVao';

/**
 * Bao cao ra / vao (docs/09 muc 5) — mock. Viet RIENG, khong sua `reports.ts`.
 * Luot vao dau = `recordedAt` cua ban ghi Co mat; cac luot sau lay tu `nhatKyLuot` (raVao.ts).
 */
const BUOC_PHUT = 10;
const isoTu = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, '+00:00');

function cacLuot(sessionId: string): { at: number; direction: MovementDirection }[] {
  const banGhi = db.attendance.filter((r) => r.sessionId === sessionId && r.status === ATTENDANCE_STATUS.PRESENT && r.recordedAt);
  const ids = new Set(banGhi.map((r) => r.id));
  return [
    ...banGhi.map((r) => ({ at: Date.parse(r.recordedAt!), direction: MOVEMENT_DIRECTION.IN as MovementDirection })),
    ...nhatKyLuot.filter((l) => ids.has(l.recordId)).map((l) => ({ at: Date.parse(l.at), direction: l.direction })),
  ].sort((a, b) => a.at - b.at);
}

export const baoCaoRaVaoHandlers = [
  /** GET /reports/events/:id/flow */
  http.get('*/api/reports/events/:id/flow', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER, ROLE.ADMIN]);
    if (!g.ok) return g.response;
    const e = findEvent(String(params.id));
    if (!e) return notFound('Không tìm thấy sự kiện.');
    const scope = guardEventScope(g.user, e.id, [EVENT_TEAM.OPERATIONS, EVENT_TEAM.GUESTS]);
    if (scope) return scope;
    const phien = sessionOfEvent(e.id);
    const luot = phien ? cacLuot(phien.id) : [];
    if (luot.length === 0) return HttpResponse.json({ bucketMinutes: BUOC_PHUT, buckets: [] });
    const buoc = BUOC_PHUT * 60_000;
    let moc = Math.floor(Math.min(luot[0]!.at, Date.parse(e.startsAt)) / buoc) * buoc;
    const cuoi = Math.max(luot[luot.length - 1]!.at, Math.min(Date.parse(e.endsAt), Date.now()));
    const buckets: EventFlowBucket[] = [];
    let i = 0;
    let trong = 0;
    while (moc <= cuoi) {
      let vao = 0;
      let ra = 0;
      while (i < luot.length && luot[i]!.at < moc + buoc) {
        if (luot[i]!.direction === MOVEMENT_DIRECTION.IN) vao += 1;
        else ra += 1;
        i += 1;
      }
      trong += vao - ra;
      buckets.push({ start: isoTu(moc), inCount: vao, outCount: ra, inside: trong });
      moc += buoc;
    }
    return HttpResponse.json({ bucketMinutes: BUOC_PHUT, buckets });
  }),

  /** GET /reports/events/:id/movements/export — CSV "Luot ra vao". */
  http.get('*/api/reports/events/:id/movements/export', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER, ROLE.ADMIN]);
    if (!g.ok) return g.response;
    const e = findEvent(String(params.id));
    if (!e) return notFound('Không tìm thấy sự kiện.');
    const scope = guardEventScope(g.user, e.id, [EVENT_TEAM.OPERATIONS, EVENT_TEAM.GUESTS]);
    if (scope) return scope;
    const dong = ['Họ tên,Đơn vị,Hướng,Thời điểm,Nguồn,Trạm,Nguyên nhân thủ công,Lý do,Người ghi'];
    const phien = sessionOfEvent(e.id);
    const banGhi = phien
      ? db.attendance.filter((x) => x.sessionId === phien.id && x.status === ATTENDANCE_STATUS.PRESENT && x.recordedAt)
      : [];
    for (const r of banGhi) {
      dong.push([r.fullName, r.organization, 'Vào', r.recordedAt, r.source === 'MANUAL' ? 'Thủ công' : 'Khuôn mặt', '', '', '', ''].join(','));
    }
    return new HttpResponse('﻿' + dong.join('\r\n'), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="luot-ra-vao-' + e.code + '.csv"',
      },
    });
  }),

  /** GET /attendance/:recordId/movements — dong thoi gian mot nguoi. */
  http.get('*/api/attendance/:recordId/movements', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER, ROLE.ADMIN]);
    if (!g.ok) return g.response;
    const r = db.attendance.find((x) => x.id === String(params.recordId));
    if (!r) return notFound('Không tìm thấy kết quả check-in.');
    const scope = guardSessionScope(g.user, r.sessionId, [EVENT_TEAM.OPERATIONS, EVENT_TEAM.GUESTS]);
    if (scope) return scope;
    if (r.status !== ATTENDANCE_STATUS.PRESENT || !r.recordedAt || !r.source) return HttpResponse.json([]);
    const dau: AttendanceMovement = {
      id: r.id,
      direction: MOVEMENT_DIRECTION.IN,
      at: r.recordedAt,
      source: r.source,
      manualReason: r.manualReason,
      reasonNote: r.reasonNote,
      actorName: null,
      isFirst: true,
    };
    const sau = nhatKyLuot
      .filter((l) => l.recordId === r.id)
      .map(({ recordId: _bo, ...l }, i): AttendanceMovement => ({ id: r.id + '-mv-' + i, isFirst: false, ...l }));
    return HttpResponse.json([dau, ...sau]);
  }),
];
