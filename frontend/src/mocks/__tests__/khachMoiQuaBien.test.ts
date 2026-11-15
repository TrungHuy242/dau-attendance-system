/**
 * Ca bien khach moi / qua (T6a, Claude cham): tap dong cua man Qua khop backend (PRESENT ∪ da nhan qua),
 * thu tu kiem phat qua, het qua, bo danh dau, trang thai khach moi doi theo qua, loi nhap danh sach.
 * Bo ma tran va 4 moc chinh o khachMoiQua.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ATTENDANCE_STATUS, MANUAL_REASON } from '@/shared/constants/attendance';
import { INVITATION_STATUS } from '@/shared/constants/events';
import { giftListSchema, invitationImportResultSchema, invitationSchema } from '@/shared/schemas';
import { db } from '../db';
import { ADMIN, dungMayChu, goi, login, QL_CHINH } from './mayChu';

dungMayChu();

const QL_GUESTS = 'quanly.moikhach@dau.edu.vn';
const EV = 'ev-01';
const tok = async (email: string) => (await login(email)).accessToken;
const docQua = async (token: string, ev = EV) => giftListSchema.parse(await (await goi(token, `/events/${ev}/gifts`)).json());
const trangThaiPhien = (pid: string) =>
  db.attendance.find((a) => a.sessionId === 'ses-01' && a.participantId === pid)?.status;

/** Check-in thu cong mot nguoi dang vang o ses-01 (Truong ban lam, khong phai chinh minh). */
async function choCoMat(pid: string) {
  const r = await goi(await tok(QL_CHINH), '/sessions/ses-01/attendance/manual', 'POST', {
    participantId: pid,
    manualReason: MANUAL_REASON.MANUAL_CHOICE,
    reasonNote: 'Ban tổ chức xác nhận tại cửa',
  });
  expect(r.status).toBe(200);
}

describe('Tap dong man Qua khop backend get_event_gifts', () => {
  it('nguoi vang CHUA nhan qua khong co dong; nguoi vang DA nhan qua (docs/08 #14) co dong kem trang thai vang', async () => {
    expect(trangThaiPhien('u-sv-030')).toBe(ATTENDANCE_STATUS.ABSENT);
    expect(trangThaiPhien('u-sv-036')).toBe(ATTENDANCE_STATUS.ABSENT);
    const { rows, summary } = await docQua(await tok(QL_GUESTS));
    const ids = rows.map((r) => r.participantId);
    expect(ids).not.toContain('u-sv-030');
    const dongVang = rows.find((r) => r.participantId === 'u-sv-036')!;
    expect(dongVang).toMatchObject({ giftReceived: true, attendanceStatus: ATTENDANCE_STATUS.ABSENT });
    // Moi dong con lai deu la nguoi co mat hoac da nhan qua.
    expect(rows.every((r) => r.attendanceStatus === ATTENDANCE_STATUS.PRESENT || r.giftReceived)).toBe(true);
    expect(summary).toEqual({ quantity: 20, given: 2, remaining: 18 });
  });

  it('chua nhan xep truoc, roi theo ho ten (khop rows.sort cua backend)', async () => {
    const { rows } = await docQua(await tok(QL_GUESTS));
    const daNhanDau = rows.findIndex((r) => r.giftReceived);
    expect(rows.slice(daNhanDau).every((r) => r.giftReceived)).toBe(true);
    const ten = rows.slice(0, daNhanDau).map((r) => r.fullName);
    expect(ten).toEqual([...ten].sort((a, b) => a.localeCompare(b, 'vi')));
  });
});

describe('Phat qua: thu tu kiem, het qua, bo danh dau', () => {
  it('tu phat cho minh khi chua co mat van la 403 (buoc 3 truoc buoc 4), su kien chua bat qua la 422 truoc ca 403', async () => {
    const { accessToken, user } = await login(QL_GUESTS);
    expect(trangThaiPhien(user.id)).not.toBe(ATTENDANCE_STATUS.PRESENT);
    expect((await goi(accessToken, `/events/${EV}/gifts`, 'POST', { participantId: user.id })).status).toBe(403);
    // ev-02 chua bat qua: Truong ban tu phat cho minh -> 422 (buoc 2) chu khong phai 403.
    const lead = await login(QL_CHINH);
    expect((await goi(lead.accessToken, '/events/ev-02/gifts', 'POST', { participantId: lead.user.id })).status).toBe(422);
  });

  it('het qua -> 409 "Đã phát hết quà.", bo danh dau mot phan thi phat lai duoc', async () => {
    const g = await tok(QL_GUESTS);
    db.events.find((e) => e.id === EV)!.giftQuantity = 2; // da phat 2 trong seed
    await choCoMat('u-sv-030');
    const het = await goi(g, `/events/${EV}/gifts`, 'POST', { participantId: 'u-sv-030' });
    expect(het.status).toBe(409);
    expect(((await het.json()) as { message: string }).message).toBe('Đã phát hết quà.');

    expect((await goi(g, `/events/${EV}/gifts/u-sv-001`, 'DELETE', { reason: 'Phát nhầm người' })).status).toBe(204);
    expect((await docQua(g)).summary).toEqual({ quantity: 2, given: 1, remaining: 1 });
    expect((await goi(g, `/events/${EV}/gifts`, 'POST', { participantId: 'u-sv-030' })).status).toBe(201);
  });

  it('bo danh dau: thieu ly do 400, nguoi chua nhan 404', async () => {
    const g = await tok(QL_GUESTS);
    expect((await goi(g, `/events/${EV}/gifts/u-sv-001`, 'DELETE', {})).status).toBe(400);
    expect((await goi(g, `/events/${EV}/gifts/u-sv-001`, 'DELETE', { reason: 'abc' })).status).toBe(400);
    expect((await goi(g, `/events/${EV}/gifts/u-sv-030`, 'DELETE', { reason: 'Không có quà để bỏ' })).status).toBe(404);
  });

  it('Admin khong xem / phat qua (route chi ORGANIZER)', async () => {
    const a = await tok(ADMIN);
    expect((await goi(a, `/events/${EV}/gifts`)).status).toBe(403);
    expect((await goi(a, `/events/${EV}/gifts`, 'POST', { participantId: 'u-sv-030' })).status).toBe(403);
  });
});

describe('Trang thai khach moi doi theo qua va nhap danh sach', () => {
  it('bo danh dau qua thi khach moi tu GIFT_RECEIVED ve ATTENDED (tinh lai luc doc)', async () => {
    const g = await tok(QL_GUESTS);
    const doc = async () => z.array(invitationSchema).parse(await (await goi(g, `/events/${EV}/invitations`)).json());
    const emailSv1 = db.users.find((u) => u.id === 'u-sv-001')!.email.toLowerCase();
    const truoc = (await doc()).find((i) => i.email?.toLowerCase() === emailSv1)!;
    expect(truoc.status).toBe(INVITATION_STATUS.GIFT_RECEIVED);
    await goi(g, `/events/${EV}/gifts/u-sv-001`, 'DELETE', { reason: 'Phát nhầm người' });
    expect((await doc()).find((i) => i.id === truoc.id)!.status).toBe(INVITATION_STATUS.ATTENDED);
  });

  it('seed phu du 4 trang thai, trong do co ATTENDED', async () => {
    const ds = z.array(invitationSchema).parse(await (await goi(await tok(QL_GUESTS), `/events/${EV}/invitations`)).json());
    const co = new Set(ds.map((i) => i.status));
    for (const st of Object.values(INVITATION_STATUS)) expect(co.has(st), st).toBe(true);
  });

  it('them / sua trung email khac hoa thuong -> 409', async () => {
    const g = await tok(QL_GUESTS);
    const ds = z.array(invitationSchema).parse(await (await goi(g, `/events/${EV}/invitations`)).json());
    const [a, b] = [ds[0]!, ds[1]!];
    const hoa = a.email!.toUpperCase();
    expect((await goi(g, `/events/${EV}/invitations`, 'POST', { fullName: 'Khách Trùng', email: hoa, organization: 'Cơ quan giả' })).status).toBe(409);
    expect((await goi(g, `/events/${EV}/invitations/${b.id}`, 'PATCH', { email: hoa })).status).toBe(409);
  });

  it('nhap: chi so dong tu 1, dong thieu email co email null, email viet thuong, trung trong file va trung san co deu neu ly do', async () => {
    const g = await tok(QL_GUESTS);
    const ds = z.array(invitationSchema).parse(await (await goi(g, `/events/${EV}/invitations`)).json());
    const daCo = ds[0]!.email!;
    const r = await goi(g, `/events/${EV}/invitations/import`, 'POST', {
      rows: [
        { fullName: 'Khách Mới Một', email: 'Moi.Mot@co-quan-gia.test', organization: 'Cơ quan giả' },
        { fullName: 'Khách Thiếu Email', email: '', organization: 'Cơ quan giả' },
        { fullName: 'Khách Trùng File', email: 'moi.mot@co-quan-gia.test', organization: 'Cơ quan giả' },
        { fullName: 'Khách Trùng Sẵn', email: daCo.toUpperCase(), organization: 'Cơ quan giả' },
      ],
    });
    expect(r.status).toBe(200);
    const kq = invitationImportResultSchema.parse(await r.json());
    expect(kq.created).toBe(1);
    expect(kq.skipped.map((k) => k.index)).toEqual([2, 3, 4]);
    expect(kq.skipped[0]!.email).toBeNull();
    expect(kq.skipped[1]!.email).toBe('moi.mot@co-quan-gia.test');
    expect(kq.skipped[2]!.email).toBe(daCo.toLowerCase());
    expect(kq.skipped.every((k) => k.reason.length > 0)).toBe(true);
  });
});
