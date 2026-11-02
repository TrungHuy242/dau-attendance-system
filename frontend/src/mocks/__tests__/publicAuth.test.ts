import { describe, expect, it } from 'vitest';
import { eventSchema, myRegistrationSchema } from '@/shared/schemas';
import { z } from 'zod';
import { db } from '../db';
import { KHACH, SV, api, dungMayChu, goi, login } from './mayChu';

dungMayChu();

const ds = z.array(eventSchema);

describe('MH-05, MH-06 — su kien cong khai, khong can dang nhap', () => {
  it('duong man hinh: GET /public/events (khong token) -> id tu phan hoi -> GET /public/events/:id', async () => {
    const res = await api('/public/events');
    expect(res.status).toBe(200);
    const rows = ds.parse(await res.json());
    expect(rows.length).toBeGreaterThan(0);
    const mot = rows[0]!;
    const ct = eventSchema.parse(await (await api(`/public/events/${mot.id}`)).json());
    expect(ct.id).toBe(mot.id);
    expect(ct.registeredCount).toBe(mot.registeredCount);
  });

  it('ban nhap KHONG bao gio lo ra: khong co trong danh sach, chi tiet -> 404', async () => {
    const rows = ds.parse(await (await api('/public/events')).json());
    expect(rows.some((e) => e.status === 'DRAFT')).toBe(false);
    expect((await api('/public/events/ev-09')).status).toBe(404);
  });

  it('BR-06: su kien noi bo VAN hien trong danh sach cong khai, kem doi tuong INTERNAL', async () => {
    const rows = ds.parse(await (await api('/public/events')).json());
    expect(rows.some((e) => e.audience === 'INTERNAL')).toBe(true);
  });

  it('loc sap dien ra -> chi su kien Da cong bo; loc trong nha / ngoai troi', async () => {
    const sapToi = ds.parse(await (await api('/public/events?upcoming=true')).json());
    expect(sapToi.length).toBeGreaterThan(0);
    expect(sapToi.every((e) => e.status === 'PUBLISHED')).toBe(true);
    const ngoai = ds.parse(await (await api('/public/events?venueType=OUTDOOR')).json());
    expect(ngoai.length).toBeGreaterThan(0);
    expect(ngoai.every((e) => e.venueType === 'OUTDOOR')).toBe(true);
  });

  it('duong man hinh dang ky: danh sach -> su kien dang nhan dang ky -> dang ky -> /me/registrations -> huy', async () => {
    const { accessToken } = await login(SV);
    const cuaToi = async () => z.array(myRegistrationSchema).parse(await (await goi(accessToken, '/me/registrations')).json());
    const daCo = new Set((await cuaToi()).map((r) => r.event.id));
    const rows = ds.parse(await (await api('/public/events?upcoming=true')).json());
    const e = rows.find((x) => x.audience === 'PUBLIC' && !daCo.has(x.id) && (x.capacity === null || x.registeredCount < x.capacity))!;

    const dk = await goi(accessToken, `/events/${e.id}/registrations`, 'POST');
    expect(dk.status).toBe(201);
    expect(myRegistrationSchema.parse(await dk.json()).event.registeredCount).toBe(e.registeredCount + 1);
    expect((await cuaToi()).some((r) => r.event.id === e.id)).toBe(true);

    expect((await goi(accessToken, `/events/${e.id}/registrations/me`, 'DELETE')).status).toBe(204);
    expect((await cuaToi()).some((r) => r.event.id === e.id)).toBe(false);
    expect(eventSchema.parse(await (await api(`/public/events/${e.id}`)).json()).registeredCount).toBe(e.registeredCount);
  });
});

describe('BR-06 — su kien noi bo', () => {
  it('khach ngoai truong da xac nhan van KHONG dang ky duoc su kien noi bo', async () => {
    const { accessToken } = await login(KHACH);
    const noiBo = ds.parse(await (await api('/public/events?upcoming=true')).json()).find((e) => e.audience === 'INTERNAL')!;
    const i = db.registrations.findIndex((r) => r.eventId === noiBo.id);
    if (i >= 0) db.registrations.splice(i, 1);
    expect((await goi(accessToken, `/events/${noiBo.id}/registrations`, 'POST')).status).toBe(422);
  });
});
