import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { eventSchema } from '@/shared/schemas';
import { db } from '../db';
import { QL_CHINH, QL_KHAC, dungMayChu, goi, login } from './mayChu';

dungMayChu();

/** Xoa ban nhap su kien (docs/04 muc 5.1) — mock khop backend (event_service.delete_draft_event). */

const suKienCuaToi = async (token: string) => z.array(eventSchema).parse(await (await goi(token, '/organizer/events')).json());

describe('Xoa ban nhap su kien', () => {
  it('duong man hinh: danh sach cua toi -> ban nhap -> xoa -> danh sach khong con; nhat ky EVENT_DELETE', async () => {
    const { accessToken } = await login(QL_CHINH);
    const nhap = (await suKienCuaToi(accessToken)).find((e) => e.status === 'DRAFT');
    expect(nhap, 'du lieu mau phai co ban nhap cua QL chinh').toBeDefined();
    expect((await goi(accessToken, `/events/${nhap!.id}`, 'DELETE')).status).toBe(204);
    expect((await suKienCuaToi(accessToken)).some((e) => e.id === nhap!.id)).toBe(false);
    expect(db.auditLogs.some((l) => l.action === 'EVENT_DELETE' && l.targetId === nhap!.id)).toBe(true);
  });

  it('su kien da cong bo -> 422, khong xoa', async () => {
    const { accessToken } = await login(QL_CHINH);
    const congBo = (await suKienCuaToi(accessToken)).find((e) => e.status !== 'DRAFT')!;
    expect((await goi(accessToken, `/events/${congBo.id}`, 'DELETE')).status).toBe(422);
    expect((await suKienCuaToi(accessToken)).some((e) => e.id === congBo.id)).toBe(true);
  });

  it('nguoi quan ly khac khong xoa duoc ban nhap nguoi khac (404, khong lo ban nhap)', async () => {
    const chu = await login(QL_CHINH);
    const nhap = (await suKienCuaToi(chu.accessToken)).find((e) => e.status === 'DRAFT')!;
    const khac = await login(QL_KHAC);
    expect((await goi(khac.accessToken, `/events/${nhap.id}`, 'DELETE')).status).toBe(404);
    expect((await suKienCuaToi(chu.accessToken)).some((e) => e.id === nhap.id)).toBe(true);
  });
});
