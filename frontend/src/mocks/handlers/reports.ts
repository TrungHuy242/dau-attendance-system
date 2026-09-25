import { HttpResponse, http } from 'msw';
import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_STATUS,
  FACE_CORRECTION_KIND,
  MANUAL_REASON,
  SESSION_STATUS,
  type ManualReason,
} from '@/shared/constants/attendance';
import { ROLE } from '@/shared/constants/roles';
import { ABSENCE_LEVEL, type AbsenceLevel } from '@/shared/theme/tokens';
import type { AttendanceReportResponse, AttendanceReportRow } from '@/shared/schemas';
import { db, findClassSection } from '../db';
import { guard, guardClassScope } from '../session';
import { mockDelay, queryParam, validationError } from '../utils';

/**
 * BR-09 [XM] — PHEP SO SANH NGUONG VANG.
 *
 * Dang dung `>` (NGHIEM NGAT): vang DUNG 20,0% KHONG bi danh dau vuot nguong.
 * Chua co quy che dao tao cua truong nen chua biet la "tu 20%" hay "vuot 20%".
 * Seed da dung san ca bien de thu: SV 2100000081 vang dung 6/30 tiet = 20,0%.
 *
 * Khi co van ban: doi thanh `>=` neu quy che ghi "tu 20%", roi cap nhat
 * BR-09 trong file 01 va test ca bien. Xem TODO.md.
 */
const exceedsThreshold = (percent: number, threshold: number) => percent > threshold;

/**
 * Phu luc A.16 `[DX]` — "gan nguong" khi da vang tu 75% nguong tro len (nguong 20%
 * -> tu 15%). Chi la muc nhac som cho SV, KHONG phai ket luan; doi khi co quy che.
 */
export const ABSENCE_NEAR_RATIO = 0.75;

export function absenceLevelOf(percent: number, threshold: number): AbsenceLevel {
  if (exceedsThreshold(percent, threshold)) return ABSENCE_LEVEL.OVER;
  if (percent >= threshold * ABSENCE_NEAR_RATIO) return ABSENCE_LEVEL.NEAR;
  return ABSENCE_LEVEL.SAFE;
}

/** Cac buoi da xac nhan moi co so tiet vang do GV nhap (BR-08). */
const confirmedSessionsOf = (classSectionId: string) =>
  db.sessions.filter(
    (s) => s.classSectionId === classSectionId && s.status === SESSION_STATUS.CONFIRMED,
  );

export function buildReport(classSectionId: string): AttendanceReportResponse {
  const cls = findClassSection(classSectionId)!;
  const confirmed = confirmedSessionsOf(classSectionId);
  const confirmedIds = new Set(confirmed.map((s) => s.id));
  const roster = db.enrollments.get(classSectionId) ?? [];

  const rows: AttendanceReportRow[] = roster.map((studentId) => {
    const records = db.attendance.filter(
      (r) => r.studentId === studentId && confirmedIds.has(r.sessionId),
    );
    const student = db.students.find((s) => s.id === studentId)!;

    const absentPeriods = records.reduce((sum, r) => sum + r.absentPeriods, 0);
    const excusedPeriods = records.reduce(
      (sum, r) => sum + (r.excused ? r.absentPeriods : 0),
      0,
    );
    const absencePercent = cls.totalPeriods
      ? Number(((absentPeriods / cls.totalPeriods) * 100).toFixed(2))
      : 0;

    return {
      studentId,
      studentCode: student.studentCode,
      fullName: student.fullName,
      sessionsTotal: records.length,
      presentCount: records.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length,
      absentCount: records.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length,
      // BR-10 — hien 2 so: tong tiet vang, trong do co phep bao nhieu.
      absentPeriods,
      excusedPeriods,
      absencePercent,
      exceedsThreshold: exceedsThreshold(absencePercent, cls.absenceThresholdPercent),
      byFaceCount: records.filter((r) => r.source === ATTENDANCE_SOURCE.FACE).length,
      byManualCount: records.filter((r) => r.source === ATTENDANCE_SOURCE.MANUAL).length,
    };
  });

  /**
   * NFR-01 — Ty le thu cong (file 01 muc 6.3).
   * Don vi la CAP (sinh vien, buoi). SV VANG HOAN TOAN khong vao mau so.
   */
  const participating = db.attendance.filter(
    (r) => confirmedIds.has(r.sessionId) && r.status === ATTENDANCE_STATUS.PRESENT,
  );
  const manualRows = participating.filter((r) => r.source === ATTENDANCE_SOURCE.MANUAL);

  const manualByReason = Object.values(MANUAL_REASON).reduce(
    (acc, reason) => {
      acc[reason] = manualRows.filter((r) => r.manualReason === reason).length;
      return acc;
    },
    {} as Record<ManualReason, number>,
  );

  /**
   * Phu luc A.14 — ca he thong NHAN NHAM NGUOI (FA thuc dia, file 01 muc 6.4) ma GV
   * phat hien va sua. Dem theo dong `status` mang MISIDENTIFIED — moi lan sua mot dong,
   * khong dem trung cac truong khac cua cung lan sua.
   */
  const recordIdsInScope = new Set(
    db.attendance.filter((r) => confirmedIds.has(r.sessionId)).map((r) => r.id),
  );
  const faceFalseAcceptCount = db.attendanceChanges.filter(
    (c) =>
      recordIdsInScope.has(c.recordId) &&
      c.field === 'status' &&
      c.faceCorrectionKind === FACE_CORRECTION_KIND.MISIDENTIFIED,
  ).length;

  return {
    summary: {
      classSectionCode: cls.code,
      classSectionName: cls.name,
      totalPeriods: cls.totalPeriods,
      absenceThresholdPercent: cls.absenceThresholdPercent,
      generatedAt: new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00'),
      totalStudentSessions: participating.length,
      manualStudentSessions: manualRows.length,
      manualRatePercent: participating.length
        ? Number(((manualRows.length / participating.length) * 100).toFixed(2))
        : 0,
      manualByReason,
      faceFalseAcceptCount,
    },
    rows,
  };
}

/**
 * Bao cao dung chung cho ADMIN va GIANG VIEN (STEP5 Phu luc A.6.3).
 * Admin: classSectionId tuy chon. Giang vien: BAT BUOC, va chi lop duoc phan cong.
 */
export const reportHandlers = [
  http.get('*/api/reports/attendance', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN, ROLE.LECTURER]);
    if (!g.ok) return g.response;

    const classSectionId = queryParam(request, 'classSectionId');

    if (g.user.role === ROLE.LECTURER && !classSectionId) {
      return validationError('Giảng viên phải chọn một lớp học phần.', {
        classSectionId: 'Bắt buộc',
      });
    }

    if (classSectionId) {
      const scope = guardClassScope(g.user, classSectionId);
      if (scope) return scope;
      return HttpResponse.json(buildReport(classSectionId));
    }

    // Admin khong truyen lop -> lay lop dau tien co du lieu, kem danh sach de chon.
    const first = db.classSections.find((c) => c.studentCount > 0);
    if (!first) return HttpResponse.json({ summary: null, rows: [] });
    return HttpResponse.json(buildReport(first.id));
  }),

  http.get('*/api/reports/attendance/export', async ({ request }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ADMIN, ROLE.LECTURER]);
    if (!g.ok) return g.response;

    const classSectionId = queryParam(request, 'classSectionId');
    if (g.user.role === ROLE.LECTURER && !classSectionId) {
      return validationError('Giảng viên phải chọn một lớp học phần.', {
        classSectionId: 'Bắt buộc',
      });
    }
    if (classSectionId) {
      const scope = guardClassScope(g.user, classSectionId);
      if (scope) return scope;
    }

    const cls = classSectionId ? findClassSection(classSectionId) : null;
    const report = buildReport(classSectionId ?? db.classSections.find((c) => c.studentCount > 0)!.id);

    // Mock xuat CSV thay vi Excel that — du de thu luong tai file.
    // Co BOM (dong duoi) nen tieu de viet CO DAU duoc — Excel doc dung UTF-8.
    const header = 'MSSV,Họ tên,Số buổi,Có mặt,Vắng,Tiết vắng,Trong đó có phép,Tỷ lệ %,Vượt ngưỡng';
    const lines = report.rows.map((r) =>
      [
        // ="..." de Excel giu MSSV la CHUOI: de tran thi 2100000001 hien thanh 2.1E+09.
        `="${r.studentCode}"`,
        `"${r.fullName}"`,
        r.sessionsTotal,
        r.presentCount,
        r.absentCount,
        r.absentPeriods,
        r.excusedPeriods,
        r.absencePercent,
        r.exceedsThreshold ? 'x' : '',
      ].join(','),
    );
    const csv = `﻿${header}\n${lines.join('\n')}\n`;

    return new HttpResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="bao-cao-${cls?.code ?? 'tong-hop'}.csv"`,
      },
    });
  }),
];
