import { describe, expect, it } from 'vitest';
import { SESSION_STATUS } from '@/shared/constants/attendance';
import { eventSchema, faceProfileSchema, myAttendanceRowSchema, mySessionDetailSchema } from '@/shared/schemas';
import { z } from 'zod';
import { db } from '../db';
import {
  QL_CHINH,
  KHACH,
  KHACH_CHUA_XAC_NHAN,
  SV,
  SV_20,
  SV_CHUA_XAC_NHAN,
  dungMayChu,
  goi,
  login,
} from './mayChu';

dungMayChu();

const dangKy = (token: string, eventId: string, body: unknown = {}) => goi(token, `/events/${eventId}/registrations`, 'POST', body);
const huy = (token: string, eventId: string) => goi(token, `/events/${eventId}/registrations/me`, 'DELETE');
const soDangKy = (eventId: string) => db.registrations.filter((r) => r.eventId === eventId).length;
const daDangKy = (eventId: string, userId: string) => db.registrations.some((r) => r.eventId === eventId && r.participantId === userId);

describe('BR-07 — dang ky su kien', () => {
  it('dang ky su kien cong khai con cho -> 201; danh tinh lay tu TOKEN, khong tu body', async () => {
    const { accessToken, user } = await login(SV);
    const truoc = soDangKy('ev-10');
    // Co tinh gui participantId cua nguoi khac — may chu phai bo qua (CLAUDE.md muc 6).
    const res = await dangKy(accessToken, 'ev-10', { participantId: 'u-sv-050' });
    expect(res.status).toBe(201);
    const { event } = (await res.json()) as { event: unknown };
    expect(eventSchema.parse(event).registeredCount).toBe(truoc + 1);
    expect(daDangKy('ev-10', user.id)).toBe(true);
    expect(daDangKy('ev-10', 'u-sv-050')).toBe(false);
  });

  it('dang ky lan hai -> 409, khong tao dong trung', async () => {
    const { accessToken } = await login(SV);
    expect((await dangKy(accessToken, 'ev-10')).status).toBe(201);
    const truoc = soDangKy('ev-10');
    expect((await dangKy(accessToken, 'ev-10')).status).toBe(409);
    expect(soDangKy('ev-10')).toBe(truoc);
  });

  it('het cho -> 409; qua han -> 422; da ket thuc -> 422; ban nhap -> 404', async () => {
    const sv20 = await login(SV_20);
    expect((await dangKy(sv20.accessToken, 'ev-08')).status).toBe(409);
    expect((await dangKy(sv20.accessToken, 'ev-11')).status).toBe(422);
    expect((await dangKy(sv20.accessToken, 'ev-04')).status).toBe(422);
    expect((await dangKy(sv20.accessToken, 'ev-09')).status).toBe(404);
  });

  it('su kien DANG DIEN RA, chua qua han -> van dang ky duoc', async () => {
    // ev-01 dang dien ra, han dang ky sau 60 phut; chi so 50 chua dang ky.
    const { accessToken } = await login('sv.2100000051@dau.edu.vn');
    expect((await dangKy(accessToken, 'ev-01')).status).toBe(201);
  });
});

/**
 * BR-06 — su kien NOI BO chi cho email @dau.edu.vn DA XAC NHAN. BR-03 — su kien CONG KHAI
 * khong bat xac nhan email.
 */
describe('BR-06, BR-03 — dieu kien email', () => {
  /** Tra mot cho o ev-08 (day cho) de loi duy nhat con lai la dieu kien email. */
  const traCho = () => {
    const i = db.registrations.findIndex((r) => r.eventId === 'ev-08');
    db.registrations.splice(i, 1);
  };

  it('BR-06: tai khoan khach dang ky su kien noi bo -> 422, noi ro chi tai khoan truong cap', async () => {
    traCho();
    const res = await dangKy((await login(KHACH)).accessToken, 'ev-08');
    expect(res.status).toBe(422);
    expect(((await res.json()) as { message: string }).message).toContain('tài khoản trường cấp');
  });

  it('BR-06: email @dau.edu.vn CHUA xac nhan -> 422; DA xac nhan -> 201', async () => {
    traCho();
    const chua = await dangKy((await login(SV_CHUA_XAC_NHAN)).accessToken, 'ev-08');
    expect(chua.status).toBe(422);
    expect(((await chua.json()) as { message: string }).message).toContain('xác nhận email');
    expect((await dangKy((await login(SV_20)).accessToken, 'ev-08')).status).toBe(201);
  });

  it('BR-03: su kien cong khai — khach, ke ca email chua xac nhan, dang ky duoc', async () => {
    expect((await dangKy((await login(KHACH)).accessToken, 'ev-10')).status).toBe(201);
    expect((await dangKy((await login(KHACH_CHUA_XAC_NHAN)).accessToken, 'ev-10')).status).toBe(201);
  });
});

/** BR-34 — huy TRUOC han dang ky, cho tra lai ngay. Dung de kiem nguoc. */
describe('BR-34 — huy dang ky tra lai cho', () => {
  it('BR-34: su kien day cho — nguoi A huy (204) thi nguoi B dang ky duoc ngay', async () => {
    const b = await login(SV_20);
    expect((await dangKy(b.accessToken, 'ev-08')).status).toBe(409);

    const a = await login(SV);
    const truoc = soDangKy('ev-08');
    expect((await huy(a.accessToken, 'ev-08')).status).toBe(204);
    expect(soDangKy('ev-08')).toBe(truoc - 1);
    expect(daDangKy('ev-08', a.user.id)).toBe(false);

    expect((await dangKy(b.accessToken, 'ev-08')).status).toBe(201);
    expect(soDangKy('ev-08')).toBe(truoc);
  });

  it('BR-34: qua han dang ky -> 422, van con trong danh sach', async () => {
    const { accessToken, user } = await login(SV);
    expect(daDangKy('ev-11', user.id)).toBe(true);
    expect((await huy(accessToken, 'ev-11')).status).toBe(422);
    expect(daDangKy('ev-11', user.id)).toBe(true);
  });

  it('BR-34: huy khi chua dang ky -> 404; chi huy duoc CUA MINH', async () => {
    const { accessToken } = await login(SV_20);
    const truoc = soDangKy('ev-08');
    expect((await huy(accessToken, 'ev-08')).status).toBe(404);
    expect(soDangKy('ev-08')).toBe(truoc);
  });
});

describe('B11 — phien da xac nhan khong huy dang ky', () => {
  it('co ban ghi trong phien CONFIRMED, con han -> 409, dang ky va ban ghi con nguyen', async () => {
    const { accessToken, user } = await login(SV);
    expect((await dangKy(accessToken, 'ev-10')).status).toBe(201);
    db.sessions.push({ ...db.sessions[0], id: 'ss-b11', eventId: 'ev-10', status: SESSION_STATUS.CONFIRMED });
    db.attendance.push({ ...db.attendance[0], id: 'att-b11', sessionId: 'ss-b11', participantId: user.id, source: null });

    const res = await huy(accessToken, 'ev-10');

    expect(res.status).toBe(409);
    expect(daDangKy('ev-10', user.id)).toBe(true);
    expect(db.attendance.some((a) => a.id === 'att-b11')).toBe(true);
  });

  it('phien CLOSED chua xac nhan -> van huy duoc, ban ghi vang bi xoa', async () => {
    const { accessToken, user } = await login(SV);
    expect((await dangKy(accessToken, 'ev-10')).status).toBe(201);
    db.sessions.push({ ...db.sessions[0], id: 'ss-b11', eventId: 'ev-10', status: SESSION_STATUS.CLOSED });
    db.attendance.push({ ...db.attendance[0], id: 'att-b11', sessionId: 'ss-b11', participantId: user.id, source: null });

    expect((await huy(accessToken, 'ev-10')).status).toBe(204);
    expect(db.attendance.some((a) => a.id === 'att-b11')).toBe(false);
  });
});

describe('Nguoi tham gia chi xem du lieu cua chinh minh', () => {
  it('/me/face-profile tra ho so cua chinh nguoi dang nhap, chi trang thai', async () => {
    const { accessToken, user } = await login(SV);
    const res = await goi(accessToken, '/me/face-profile');
    expect(res.status).toBe(200);
    expect(faceProfileSchema.parse(await res.json()).userId).toBe(user.id);
  });

  it('nguoi tham gia KHONG goi duoc endpoint cua nguoi quan ly -> 403', async () => {
    const { accessToken } = await login(SV);
    // docs/09 muc 6: danh sach "su kien cua toi" mo cho moi tai khoan, khong thuoc ban nao thi rong.
    expect(await (await goi(accessToken, '/organizer/events')).json()).toEqual([]);
    expect((await goi(accessToken, '/events/ev-01/registrations')).status).toBe(403);
    expect((await goi(accessToken, '/events/ev-01')).status).toBe(403);
  });

  it('/me/attendance chi phien da dong, chi cua CHINH MINH', async () => {
    const { accessToken, user } = await login(SV);
    const ds = z.array(myAttendanceRowSchema).parse(await (await goi(accessToken, '/me/attendance')).json());
    expect(ds.length).toBeGreaterThan(0);
    expect(ds.every((d) => d.session.status !== 'OPEN')).toBe(true);
    expect(ds.every((d) => d.record.participantId === user.id)).toBe(true);
  });

  /** CLAUDE.md muc 12 — MH-32: lich su -> id phien tu phan hoi -> chi tiet bang chinh id do. */
  it('duong man hinh MH-32: /me/attendance -> session.id -> /me/sessions/:id, dung ban ghi cua minh', async () => {
    const { accessToken } = await login(SV);
    const ds = z.array(myAttendanceRowSchema).parse(await (await goi(accessToken, '/me/attendance')).json());
    for (const d of ds) {
      const ct = mySessionDetailSchema.parse(await (await goi(accessToken, `/me/sessions/${d.session.id}`)).json());
      expect(ct.session.id).toBe(d.session.id);
      expect(ct.session.eventId).toBe(d.session.eventId);
      expect(ct.record.id).toBe(d.record.id);
    }
  });

  it('phien KHONG co ban ghi cua minh -> 404 (khong lo phien ton tai)', async () => {
    // u-sv-061 khong dang ky ev-01, ev-02, ev-06 -> khong co ban ghi o cac phien do.
    const { accessToken } = await login('sv.2100000062@dau.edu.vn');
    expect((await goi(accessToken, '/me/sessions/ses-02')).status).toBe(404);
    expect((await goi(accessToken, '/me/sessions/ses-khong-co')).status).toBe(404);
  });

  it('vai tro cong don: nguoi quan ly goi /me/attendance -> 200, thay ket qua o su kien nguoi khac quan ly', async () => {
    const { accessToken, user } = await login(QL_CHINH);
    const ds = z.array(myAttendanceRowSchema).parse(await (await goi(accessToken, '/me/attendance')).json());
    expect(ds.some((d) => d.session.eventId === 'ev-06')).toBe(true);
    expect(ds.every((d) => d.record.participantId === user.id)).toBe(true);
  });
});
