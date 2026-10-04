import { HttpResponse, http } from 'msw';
import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_SOURCE_LABEL,
  ATTENDANCE_STATUS,
  ATTENDANCE_STATUS_LABEL,
  FACE_CORRECTION_KIND,
  MANUAL_REASON,
  MANUAL_REASON_LABEL,
  type ManualReason,
} from '@/shared/constants/attendance';
import { ROLE } from '@/shared/constants/roles';
import type { EventReportResponse } from '@/shared/schemas';
import { db, findEvent, sessionOfEvent } from '../db';
import { guard, guardEventScope } from '../session';
import { bayGio, tuDongDongPhien } from '../suKien';
import { mockDelay } from '../utils';

/**
 * Thong ke MOT su kien — UC-18. Mot cong thuc duy nhat, dung chung cho man hinh, file
 * xuat va trang tong quan cua Admin: tinh o hai noi thi som muon lech nhau.
 */
export function buildEventReport(eventId: string): EventReportResponse {
  const e = findEvent(eventId)!;
  const phien = sessionOfEvent(eventId);
  if (phien) tuDongDongPhien(phien.id);
  const rows = phien ? db.attendance.filter((r) => r.sessionId === phien.id) : [];

  /**
   * BR-21 — Ty le thu cong. Don vi la CAP (nguoi, su kien). Nguoi dang ky ma KHONG DEN
   * khong vao mau so.
   */
  const coMat = rows.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT);
  const thuCong = coMat.filter((r) => r.source === ATTENDANCE_SOURCE.MANUAL);
  const manualByReason = Object.values(MANUAL_REASON).reduce(
    (acc, reason) => {
      acc[reason] = thuCong.filter((r) => r.manualReason === reason).length;
      return acc;
    },
    {} as Record<ManualReason, number>,
  );

  /** Ca "nhan nham nguoi" nguoi quan ly phat hien va sua — dem theo dong `status`. */
  const idBanGhi = new Set(rows.map((r) => r.id));
  const faceFalseAcceptCount = db.attendanceChanges.filter(
    (c) => idBanGhi.has(c.recordId) && c.field === 'status' && c.faceCorrectionKind === FACE_CORRECTION_KIND.MISIDENTIFIED,
  ).length;

  return {
    summary: {
      eventId: e.id,
      eventCode: e.code,
      eventName: e.name,
      sessionStatus: phien?.status ?? null,
      generatedAt: bayGio(),
      registeredCount: db.registrations.filter((r) => r.eventId === e.id).length,
      presentCount: coMat.length,
      absentCount: rows.length - coMat.length,
      byFace: coMat.filter((r) => r.source === ATTENDANCE_SOURCE.FACE).length,
      byManual: thuCong.length,
      totalParticipations: coMat.length,
      manualParticipations: thuCong.length,
      manualRatePercent: coMat.length ? Number(((thuCong.length / coMat.length) * 100).toFixed(2)) : 0,
      manualByReason,
      faceFalseAcceptCount,
    },
    rows: rows.map((r) => ({
      participantId: r.participantId,
      fullName: r.fullName,
      organization: r.organization,
      studentCode: r.studentCode,
      status: r.status,
      source: r.source,
      manualReason: r.manualReason,
      recordedAt: r.recordedAt,
    })),
  };
}

/** Bao quanh mot o CSV: dau ngoac kep trong noi dung nhan doi. */
const o = (v: string) => `"${v.replace(/"/g, '""')}"`;

/** Thong ke dung chung cho nguoi quan ly (su kien cua minh) va Admin (moi su kien). */
export const reportHandlers = [
  http.get('*/api/reports/events/:id/export', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN, ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const scope = guardEventScope(g.user, String(params.id));
    if (scope) return scope;

    const bc = buildEventReport(String(params.id));
    // Mock xuat CSV thay vi Excel that. Co BOM nen tieu de viet CO DAU duoc — Excel doc dung UTF-8.
    const header = 'Họ tên,Đơn vị,MSSV,Trạng thái,Nguồn,Nguyên nhân thủ công,Ghi nhận lúc';
    const lines = bc.rows.map((r) =>
      [
        o(r.fullName),
        o(r.organization),
        // ="..." de Excel giu MSSV la CHUOI: de tran thi 2100000001 hien thanh 2.1E+09.
        r.studentCode ? `="${r.studentCode}"` : '',
        ATTENDANCE_STATUS_LABEL[r.status],
        r.source ? ATTENDANCE_SOURCE_LABEL[r.source] : '',
        r.manualReason ? o(MANUAL_REASON_LABEL[r.manualReason]) : '',
        r.recordedAt ?? '',
      ].join(','),
    );
    const csv = `﻿${header}\n${lines.join('\n')}\n`;
    return new HttpResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="danh-sach-${bc.summary.eventCode}.csv"`,
      },
    });
  }),

  http.get('*/api/reports/events/:id', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN, ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const scope = guardEventScope(g.user, String(params.id));
    if (scope) return scope;
    return HttpResponse.json(buildEventReport(String(params.id)));
  }),
];
