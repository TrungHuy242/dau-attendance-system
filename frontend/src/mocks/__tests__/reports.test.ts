import { describe, expect, it } from 'vitest';
import { MANUAL_REASON } from '@/shared/constants/attendance';
import { eventReportResponseSchema, eventSchema } from '@/shared/schemas';
import { z } from 'zod';
import { ADMIN, QL_CHINH, QL_KHAC, SV, dungMayChu, goi, login } from './mayChu';

dungMayChu();

describe('MH-25 — thong ke va xuat danh sach', () => {
  /**
   * CLAUDE.md muc 12 — o chon su kien lay tu MH-20 (bo ban nhap), roi thong ke + xuat file
   * cua DUNG su kien do bang id tu phan hoi.
   */
  it('duong man hinh: MH-20 -> id tu phan hoi -> thong ke + xuat file cung su kien', async () => {
    const { accessToken } = await login(QL_CHINH);
    const ds = z.array(eventSchema).parse(await (await goi(accessToken, '/organizer/events')).json());
    const coPhien = ds.filter((e) => e.status !== 'DRAFT' && e.checkinSession !== null);
    expect(coPhien.length).toBeGreaterThan(0);

    for (const e of coPhien) {
      const bc = eventReportResponseSchema.parse(await (await goi(accessToken, `/reports/events/${e.id}`)).json());
      expect(bc.summary.eventCode).toBe(e.code);
      expect(bc.summary.registeredCount).toBe(e.registeredCount);
      expect(bc.rows).toHaveLength(e.registeredCount);

      const xuat = await goi(accessToken, `/reports/events/${e.id}/export`);
      expect(xuat.status).toBe(200);
      const dong = (await xuat.text()).trim().split('\n').slice(1);
      expect(dong).toHaveLength(e.registeredCount);
    }
  });

  it('su kien chua co phien -> thong ke rong, sessionStatus = null', async () => {
    const { accessToken } = await login(QL_CHINH);
    const bc = eventReportResponseSchema.parse(await (await goi(accessToken, '/reports/events/ev-08')).json());
    expect(bc.summary.sessionStatus).toBeNull();
    expect(bc.rows).toEqual([]);
    expect(bc.summary.registeredCount).toBe(12);
  });

  it('BR-21: ev-03 ty le thu cong 30% va phan bo du 6 nguyen nhan', async () => {
    const { accessToken } = await login(QL_CHINH);
    const { summary } = eventReportResponseSchema.parse(await (await goi(accessToken, '/reports/events/ev-03')).json());
    expect(summary.manualRatePercent).toBe(30);
    expect(summary.totalParticipations).toBe(80);
    expect(summary.absentCount).toBe(8);
    expect(Object.keys(summary.manualByReason).sort()).toEqual(Object.values(MANUAL_REASON).sort());
  });

  it('file xuat: khach ngoai truong de trong MSSV; KHONG co email hay so dien thoai', async () => {
    const { accessToken } = await login(QL_CHINH);
    const csv = await (await goi(accessToken, '/reports/events/ev-01/export')).text();
    expect(csv).not.toContain('@');
    const tieuDe = csv.replace(/^﻿/, '').split('\n')[0]!;
    expect(tieuDe).toContain('Đơn vị');
    expect(tieuDe).not.toMatch(/email|điện thoại/i);
  });

  it('pham vi: nguoi quan ly KHAC -> 403; nguoi tham gia -> 403; Admin xem duoc', async () => {
    const khac = await login(QL_KHAC);
    expect((await goi(khac.accessToken, '/reports/events/ev-03')).status).toBe(403);
    expect((await goi(khac.accessToken, '/reports/events/ev-03/export')).status).toBe(403);
    expect((await goi((await login(SV)).accessToken, '/reports/events/ev-03')).status).toBe(403);
    expect((await goi((await login(ADMIN)).accessToken, '/reports/events/ev-03')).status).toBe(200);
  });
});
