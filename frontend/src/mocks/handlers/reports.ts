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
import { EVENT_TEAM } from '@/shared/constants/events';
import { ROLE } from '@/shared/constants/roles';
import type { EventReportResponse } from '@/shared/schemas';
import { hasRole, primaryRole } from '@/shared/utils/roles';
import { appendAuditLog, db, findEvent, sessionOfEvent } from '../db';
import { guard, guardEventScope } from '../session';
import { bayGio, tuDongDongPhien } from '../suKien';
import { forbidden, mockDelay } from '../utils';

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

/** Bao quanh mot o CSV va chong CSV injection theo backend sanitize_csv_cell. */
const sanitizeCsv = (v: string | null | undefined): string => {
  if (!v) return '""';
  let s = v;
  if (['=', '+', '-', '@', '\t', '\r'].includes(s[0] ?? '')) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
};

/** Dinh dang thoi gian theo gio Viet Nam (UTC+7): dd/MM/yyyy HH:mm. */
function dinhDangGioVn(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(Date.parse(iso));
  const vnTime = new Date(d.getTime() + 7 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const dd = pad(vnTime.getUTCDate());
  const mm = pad(vnTime.getUTCMonth() + 1);
  const yyyy = vnTime.getUTCFullYear();
  const hh = pad(vnTime.getUTCHours());
  const min = pad(vnTime.getUTCMinutes());
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

/** Thong ke dung chung cho nguoi quan ly (su kien cua minh) va Admin (moi su kien). */
export const reportHandlers = [
  http.get('*/api/reports/events/:id/export', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN, ROLE.ORGANIZER]);
    if (!g.ok) return g.response;

    const url = new URL(request.url);
    const includeEmail = url.searchParams.get('includeEmail') === 'true';

    if (includeEmail && hasRole(g.user, ROLE.ADMIN)) {
      return forbidden('Quản trị viên không có quyền xuất dữ liệu liên hệ.');
    }

    const nhomDuocPhep = includeEmail ? [EVENT_TEAM.GUESTS] : [EVENT_TEAM.OPERATIONS, EVENT_TEAM.GUESTS];
    const scope = guardEventScope(g.user, String(params.id), nhomDuocPhep);
    if (scope) return scope;

    const e = findEvent(String(params.id))!;
    const bc = buildEventReport(e.id);

    const userMap = new Map(db.users.map((u) => [u.id, u]));

    // Mock xuat CSV thay vi Excel that. Co BOM nen tieu de viet CO DAU duoc — Excel doc dung UTF-8.
    const header = includeEmail
      ? 'Họ tên,Email,Đơn vị,MSSV,Trạng thái,Nguồn,Nguyên nhân thủ công,Ghi nhận lúc'
      : 'Họ tên,Đơn vị,MSSV,Trạng thái,Nguồn,Nguyên nhân thủ công,Ghi nhận lúc';

    const lines = bc.rows.map((r) => {
      const u = userMap.get(r.participantId);
      const cols = [sanitizeCsv(r.fullName)];
      if (includeEmail) {
        cols.push(sanitizeCsv(u?.email ?? ''));
      }
      cols.push(
        sanitizeCsv(r.organization),
        // ="..." de Excel giu MSSV la CHUOI: de tran thi 2100000001 hien thanh 2.1E+09.
        r.studentCode ? `="${r.studentCode}"` : '',
        ATTENDANCE_STATUS_LABEL[r.status],
        r.source ? ATTENDANCE_SOURCE_LABEL[r.source] : '',
        r.manualReason ? sanitizeCsv(MANUAL_REASON_LABEL[r.manualReason]) : '',
        r.recordedAt ? dinhDangGioVn(r.recordedAt) : '',
      );
      return cols.join(',');
    });

    appendAuditLog({
      actorName: g.user.fullName,
      actorRole: primaryRole(g.user.roles),
      action: includeEmail ? 'CONTACT_EXPORT' : 'REPORT_EXPORT', // khop ACTION_*_EXPORT cua backend
      targetType: 'Event',
      targetId: e.id,
      targetLabel: `${e.code} · ${e.name}`,
      reason: null,
    });

    const csv = `\ufeff${header}\n${lines.join('\n')}${lines.length ? '\n' : ''}`;
    return new HttpResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="danh-sach-${bc.summary.eventCode}.csv"`,
      },
    });
  }),

  /** GET /reports/events/:id/contacts — Danh sach lien he (chi nguoi da dong y contactConsent = true). */
  http.get('*/api/reports/events/:id/contacts', async ({ request, params }) => {
    await mockDelay();
    // Route chi ORGANIZER nen Admin da bi `guard` chan — khong chan lan hai (bai hoc T4).
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const scope = guardEventScope(g.user, String(params.id), [EVENT_TEAM.GUESTS]);
    if (scope) return scope;

    const e = findEvent(String(params.id))!;
    const regs = db.registrations
      .filter((r) => r.eventId === e.id && r.contactConsent === true)
      .slice()
      .sort(
        (a, b) =>
          (a.contactConsentedAt ?? '').localeCompare(b.contactConsentedAt ?? '') || a.id.localeCompare(b.id),
      );

    const userMap = new Map(db.users.map((u) => [u.id, u]));
    const header = 'Họ tên,Email,Đơn vị,Loại tài khoản,Đồng ý lúc';
    const lines = regs.map((reg) => {
      const u = userMap.get(reg.participantId);
      const fullName = u?.fullName ?? 'Người tham gia';
      const email = u?.email ?? '';
      const organization = u?.organization ?? '';
      const loaiTk = u?.isGuest ? 'Khách' : 'Tài khoản trường';
      const dongYLuc = dinhDangGioVn(reg.contactConsentedAt);
      return [
        sanitizeCsv(fullName),
        sanitizeCsv(email),
        sanitizeCsv(organization),
        sanitizeCsv(loaiTk),
        dongYLuc,
      ].join(',');
    });

    appendAuditLog({
      actorName: g.user.fullName,
      actorRole: primaryRole(g.user.roles),
      action: 'CONTACT_EXPORT',
      targetType: 'Event',
      targetId: e.id,
      targetLabel: `${e.code} · ${e.name}`,
      reason: null,
    });

    const csv = `\ufeff${header}\n${lines.join('\n')}${lines.length ? '\n' : ''}`;
    return new HttpResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="lien-he-${e.code}.csv"`,
      },
    });
  }),

  http.get('*/api/reports/events/:id', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN, ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const scope = guardEventScope(g.user, String(params.id), [EVENT_TEAM.OPERATIONS, EVENT_TEAM.GUESTS]);
    if (scope) return scope;
    return HttpResponse.json(buildEventReport(String(params.id)));
  }),
];
