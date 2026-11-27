/**
 * Ca bien ban to chuc tren mock (T5, Claude cham): ban nhap voi thanh vien, doi nhom co hieu luc ngay,
 * thanh vien tu check-in thu cong (BR-53 dung nguoi), loi dau vao cua 5 endpoint thanh vien, ung vien
 * (BR-51), nhat ky tung hanh dong. Bo ma tran chinh o banToChuc.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ATTENDANCE_STATUS, MANUAL_REASON } from '@/shared/constants/attendance';
import { EVENT_ACCESS, EVENT_TEAM } from '@/shared/constants/events';
import { ROLE } from '@/shared/constants/roles';
import {
  attendanceRecordSchema,
  eventMemberCandidateSchema,
  eventMemberSchema,
  eventSchema,
  registrationRowSchema,
} from '@/shared/schemas';
import { EVENT_DRAFT_ID, EVENT_NORMAL_ID, EVENT_ONGOING_ID, EVENT_SOON_ID, SESSION_OPEN_ID } from '../data';
import { db } from '../db';
import { ADMIN, dungMayChu, goi, login, QL_CHINH, QL_KHAC, QL_MOI, SV } from './mayChu';

dungMayChu();

const QL_OPS = 'quanly.vanhanh@dau.edu.vn';
const QL_GUESTS = 'quanly.moikhach@dau.edu.vn';
const tok = async (email: string) => (await login(email)).accessToken;
const idCua = (email: string) => db.users.find((u) => u.email === email)!.id;
/** Tai khoan khach (docs/05) — BR-51 sua: khong vao ban to chuc. */
const idKhach = () => db.users.find((u) => u.isGuest)!.id;

describe('Ban nhap: thanh vien sai nhom 403, nguoi ngoai van 404', () => {
  it('Truong ban them OPERATIONS vao ban nhap -> OPS xem duoc, sua/xoa 403; nguoi quan ly khac 404', async () => {
    const lead = await tok(QL_CHINH);
    const them = await goi(lead, `/events/${EVENT_DRAFT_ID}/members`, 'POST', {
      userId: idCua(QL_MOI),
      team: EVENT_TEAM.OPERATIONS,
    });
    expect(them.status).toBe(201);

    const ops = await tok(QL_MOI);
    const xem = await goi(ops, `/events/${EVENT_DRAFT_ID}`);
    expect(xem.status).toBe(200);
    expect(eventSchema.parse(await xem.json()).myAccess).toBe(EVENT_ACCESS.OPERATIONS);
    // Thanh vien da biet ban nhap ton tai -> 403, khong phai 404.
    expect((await goi(ops, `/events/${EVENT_DRAFT_ID}`, 'PATCH', {})).status).toBe(403);
    expect((await goi(ops, `/events/${EVENT_DRAFT_ID}`, 'DELETE')).status).toBe(403);
    expect((await goi(ops, `/events/${EVENT_DRAFT_ID}/publish`, 'POST')).status).toBe(403);

    const khac = await tok(QL_KHAC);
    expect((await goi(khac, `/events/${EVENT_DRAFT_ID}`)).status).toBe(404);
    expect((await goi(khac, `/events/${EVENT_DRAFT_ID}/members`)).status).toBe(404);
  });
});

describe('Doi nhom, them moi: quyen doi ngay o request ke tiep', () => {
  it('OPS doi sang GUESTS: nhan dien 403, email hien lai, myAccess = GUESTS', async () => {
    const lead = await tok(QL_CHINH);
    const ops = await tok(QL_OPS);
    expect((await goi(ops, `/sessions/${SESSION_OPEN_ID}/recognize`, 'POST', {})).status).not.toBe(403);

    const ds = z.array(eventMemberSchema).parse(await (await goi(lead, `/events/${EVENT_ONGOING_ID}/members`)).json());
    const m = ds.find((x) => x.userId === idCua(QL_OPS))!;
    expect((await goi(lead, `/events/${EVENT_ONGOING_ID}/members/${m.id}`, 'PATCH', { team: EVENT_TEAM.GUESTS })).status).toBe(200);

    expect((await goi(ops, `/sessions/${SESSION_OPEN_ID}/recognize`, 'POST', {})).status).toBe(403);
    expect((await goi(ops, `/sessions/${SESSION_OPEN_ID}/close`, 'POST')).status).toBe(403);
    const ev = eventSchema.parse(await (await goi(ops, `/events/${EVENT_ONGOING_ID}`)).json());
    expect(ev.myAccess).toBe(EVENT_ACCESS.GUESTS);
    const rows = z.array(registrationRowSchema).parse(await (await goi(ops, `/events/${EVENT_ONGOING_ID}/registrations`)).json());
    expect(rows.every((r) => r.email !== null)).toBe(true);
  });

  it('them nguoi quan ly moi lam GUESTS: MH-20 co su kien do kem tu cach, mo phien 403', async () => {
    const lead = await tok(QL_CHINH);
    const moi = await tok(QL_MOI);
    const truoc = z.array(eventSchema).parse(await (await goi(moi, '/organizer/events')).json());
    expect(truoc).toHaveLength(0);

    const r = await goi(lead, `/events/${EVENT_SOON_ID}/members`, 'POST', { userId: idCua(QL_MOI), team: EVENT_TEAM.GUESTS });
    expect(r.status).toBe(201);
    const tv = eventMemberSchema.parse(await r.json());
    expect(tv).toMatchObject({ userId: idCua(QL_MOI), team: EVENT_TEAM.GUESTS });

    const sau = z.array(eventSchema).parse(await (await goi(moi, '/organizer/events')).json());
    expect(sau.map((e) => [e.id, e.myAccess])).toEqual([[EVENT_SOON_ID, EVENT_ACCESS.GUESTS]]);
    expect((await goi(moi, `/events/${EVENT_SOON_ID}/session`, 'POST')).status).toBe(403);
  });

  it('OPS chi thay dung su kien minh la thanh vien, khong lan sang su kien khac cua Truong ban', async () => {
    const ds = z.array(eventSchema).parse(await (await goi(await tok(QL_OPS), '/organizer/events')).json());
    expect(ds.map((e) => [e.id, e.myAccess])).toEqual([[EVENT_ONGOING_ID, EVENT_ACCESS.OPERATIONS]]);
    expect((await goi(await tok(QL_OPS), `/events/${EVENT_SOON_ID}`)).status).toBe(403);
  });

  it('Admin xem danh sach su kien: myAccess luon null', async () => {
    const res = await goi(await tok(ADMIN), '/admin/events?pageSize=100');
    const { items } = (await res.json()) as { items: unknown[] };
    const evs = z.array(eventSchema).parse(items);
    expect(evs.length).toBeGreaterThan(0);
    expect(evs.every((e) => e.myAccess === null)).toBe(true);
  });
});

describe('BR-53 dung nguoi: thanh vien OPERATIONS', () => {
  it('OPS check-in thu cong nguoi khac duoc, cho chinh minh 403', async () => {
    const ops = await tok(QL_OPS);
    const bang = z
      .array(attendanceRecordSchema)
      .parse(await (await goi(ops, `/sessions/${SESSION_OPEN_ID}/attendance`)).json());
    const vang = bang.find((r) => r.status === ATTENDANCE_STATUS.ABSENT && r.source === null)!;
    const than = { manualReason: MANUAL_REASON.MANUAL_CHOICE, reasonNote: 'Ban tổ chức xác nhận tại cửa' };

    expect((await goi(ops, `/sessions/${SESSION_OPEN_ID}/attendance/manual`, 'POST', { ...than, participantId: vang.participantId })).status).toBe(200);
    expect((await goi(ops, `/sessions/${SESSION_OPEN_ID}/attendance/manual`, 'POST', { ...than, participantId: idCua(QL_OPS) })).status).toBe(403);
  });

  it('GUESTS khong goi duoc xac nhan / khong dung nguoi', async () => {
    const g = await tok(QL_GUESTS);
    for (const qd of ['match', 'mismatch']) {
      expect((await goi(g, `/sessions/${SESSION_OPEN_ID}/verifications/iv-x/${qd}`, 'POST', { reason: 'Không khớp giấy tờ' })).status).toBe(403);
    }
  });
});

describe('5 endpoint thanh vien: ma loi khop backend', () => {
  it('them: thieu truong 400, nhom la 422, trung 409, Truong ban 422, khach 422, su kien da ket thuc 422', async () => {
    const lead = await tok(QL_CHINH);
    const url = `/events/${EVENT_ONGOING_ID}/members`;
    expect((await goi(lead, url, 'POST', {})).status).toBe(400);
    expect((await goi(lead, url, 'POST', { userId: idCua(QL_MOI), team: 'ADMINS' })).status).toBe(422);
    expect((await goi(lead, url, 'POST', { userId: idCua(QL_OPS), team: EVENT_TEAM.GUESTS })).status).toBe(409);
    expect((await goi(lead, url, 'POST', { userId: idCua(QL_CHINH), team: EVENT_TEAM.GUESTS })).status).toBe(422);
    expect((await goi(lead, url, 'POST', { userId: idKhach(), team: EVENT_TEAM.GUESTS })).status).toBe(422);
    expect((await goi(lead, url, 'POST', { userId: idCua(ADMIN), team: EVENT_TEAM.GUESTS })).status).toBe(422);
    expect(
      (await goi(lead, `/events/${EVENT_NORMAL_ID}/members`, 'POST', { userId: idCua(QL_MOI), team: EVENT_TEAM.GUESTS })).status,
    ).toBe(422);
  });

  it('doi nhom / bo: id la 404, nhom la 422, id cua su kien khac 404, su kien da ket thuc 422', async () => {
    const lead = await tok(QL_CHINH);
    const ds = z.array(eventMemberSchema).parse(await (await goi(lead, `/events/${EVENT_ONGOING_ID}/members`)).json());
    const m = ds[0]!;
    expect((await goi(lead, `/events/${EVENT_ONGOING_ID}/members/khong-co`, 'PATCH', { team: EVENT_TEAM.GUESTS })).status).toBe(404);
    expect((await goi(lead, `/events/${EVENT_ONGOING_ID}/members/${m.id}`, 'PATCH', { team: 'LEAD' })).status).toBe(422);
    // Dung id thanh vien cua ev-01 tren su kien khac cua chinh Truong ban -> khong duoc dung cheo.
    expect((await goi(lead, `/events/${EVENT_SOON_ID}/members/${m.id}`, 'DELETE')).status).toBe(404);
    expect((await goi(lead, `/events/${EVENT_ONGOING_ID}/members/khong-co`, 'DELETE')).status).toBe(404);

    db.eventMembers.push({ ...db.eventMembers[0]!, id: 'em-cu', eventId: EVENT_NORMAL_ID });
    expect((await goi(lead, `/events/${EVENT_NORMAL_ID}/members/em-cu`, 'PATCH', { team: EVENT_TEAM.GUESTS })).status).toBe(422);
    expect((await goi(lead, `/events/${EVENT_NORMAL_ID}/members/em-cu`, 'DELETE')).status).toBe(422);
    expect(db.eventMembers.some((x) => x.id === 'em-cu')).toBe(true);
  });

  it('ung vien (BR-51 sua): tai khoan truong cap ca sinh vien, bo Truong ban, thanh vien da co, khach, Admin; tim theo email / don vi / MSSV, toi da 20, xep theo ten', async () => {
    const lead = await tok(QL_CHINH);
    const doc = async (q = '') =>
      z
        .array(eventMemberCandidateSchema)
        .parse(await (await goi(lead, `/events/${EVENT_ONGOING_ID}/member-candidates${q ? `?search=${encodeURIComponent(q)}` : ''}`)).json());

    // Bo gioi han 20 (nhieu sinh vien) bang cach tim theo tu khoa rieng tung nhom.
    const tatCa = [...(await doc('quanly')), ...(await doc(db.users.find((u) => u.email === SV)!.studentCode!)), ...(await doc('khach'))];
    const ids = tatCa.map((c) => c.id);
    expect(ids).not.toContain(idCua(QL_CHINH));
    expect(ids).not.toContain(idCua(QL_OPS));
    expect(ids).not.toContain(idCua(QL_GUESTS));
    expect(ids).toContain(idCua(SV)); // sinh vien, tim duoc theo MSSV
    expect(ids).not.toContain(idKhach());
    expect(ids).not.toContain(idCua(ADMIN));
    expect(ids).toEqual(expect.arrayContaining([idCua(QL_KHAC), idCua(QL_MOI)]));

    expect((await doc('quanly.moi')).map((c) => c.id)).toEqual([idCua(QL_MOI)]);
    const donVi = db.users.find((u) => u.email === QL_KHAC)!.organization;
    expect((await doc(donVi)).map((c) => c.id)).toContain(idCua(QL_KHAC));

    // Bom 25 nguoi quan ly gia (ten gia, email gia) de thay ca gioi han 20 va thu tu.
    const mau = db.users.find((u) => u.email === QL_MOI)!;
    // Them theo thu tu NGUOC ten: khong xep thi ket qua ra nguoc, test moi bat duoc.
    for (let i = 24; i >= 0; i--) {
      // Ten "Zz" + tim "gia.x": khong lan voi sinh vien mau.
      const so = String(i).padStart(2, '0');
      db.users.push({ ...mau, id: `u-gv-x${so}`, email: `gia.x${so}@dau.edu.vn`, fullName: `Zz Giả ${so}`, roles: [ROLE.PARTICIPANT, ROLE.ORGANIZER] });
    }
    const nhieu = await doc('gia.x');
    expect(nhieu).toHaveLength(20);
    const ten = nhieu.map((c) => c.fullName);
    expect(ten).toEqual([...ten].sort((a, b) => a.localeCompare(b, 'vi')));
  });
});

describe('Nhat ky: moi hanh dong mot dong, dung dich', () => {
  it('them / doi nhom / bo ghi EVENT_MEMBER_ADD / UPDATE / REMOVE, targetType Event, targetId id su kien, co ten nguoi', async () => {
    const lead = await tok(QL_CHINH);
    const admin = await tok(ADMIN);
    const nk = async (action: string) =>
      ((await (await goi(admin, `/audit-logs?action=${action}`)).json()) as {
        items: { targetType: string; targetId: string; reason: string | null }[];
      }).items;

    const r = await goi(lead, `/events/${EVENT_SOON_ID}/members`, 'POST', { userId: idCua(QL_MOI), team: EVENT_TEAM.GUESTS });
    const tv = eventMemberSchema.parse(await r.json());
    await goi(lead, `/events/${EVENT_SOON_ID}/members/${tv.id}`, 'PATCH', { team: EVENT_TEAM.OPERATIONS });
    await goi(lead, `/events/${EVENT_SOON_ID}/members/${tv.id}`, 'DELETE');

    const ten = db.users.find((u) => u.email === QL_MOI)!.fullName;
    for (const [action, chu] of [
      ['EVENT_MEMBER_ADD', `Thêm ${ten} vào Nhóm Mời khách`],
      ['EVENT_MEMBER_UPDATE', `Đổi ${ten} sang Nhóm Check-in`],
      ['EVENT_MEMBER_REMOVE', `Xóa ${ten} khỏi ban tổ chức`],
    ] as const) {
      const dong = (await nk(action)).filter((l) => l.targetId === EVENT_SOON_ID);
      expect(dong, action).toHaveLength(1);
      expect(dong[0]).toMatchObject({ targetType: 'Event', reason: chu });
    }
  });
});

describe('Admin: doi Truong ban va thu quyen voi thanh vien ban to chuc (docs/08 muc 6)', () => {
  it('doi Truong ban sang mot thanh vien -> nguoi do thanh LEAD, khong con dong thanh vien', async () => {
    const lead = await tok(QL_CHINH);
    expect((await goi(lead, `/events/${EVENT_SOON_ID}/members`, 'POST', { userId: idCua(QL_MOI), team: EVENT_TEAM.OPERATIONS })).status).toBe(201);
    const admin = await tok(ADMIN);
    const doi = await goi(admin, `/events/${EVENT_SOON_ID}/organizer`, 'PUT', { organizerId: idCua(QL_MOI), reason: 'Phân công lại theo khoa' });
    expect(doi.status).toBe(200);

    const moi = await tok(QL_MOI);
    const ev = eventSchema.parse(await (await goi(moi, `/events/${EVENT_SOON_ID}`)).json());
    expect(ev.myAccess).toBe(EVENT_ACCESS.LEAD);
    const ds = z.array(eventMemberSchema).parse(await (await goi(moi, `/events/${EVENT_SOON_ID}/members`)).json());
    expect(ds.some((m) => m.userId === idCua(QL_MOI))).toBe(false);
    expect(db.eventMembers.some((m) => m.eventId === EVENT_SOON_ID && m.userId === idCua(QL_MOI))).toBe(false);
  });

  it('thu quyen nguoi con la thanh vien su kien chua ket thuc -> 200, van o ban to chuc dung nhom cu (BR-51 sua)', async () => {
    const admin = await tok(ADMIN);
    const r = await goi(admin, `/users/${idCua(QL_OPS)}/organizer`, 'POST', { grant: false, reason: 'Hết nhiệm kỳ cán bộ' });
    expect(r.status).toBe(200);
    const ops = await tok(QL_OPS);
    const ev = eventSchema.parse(await (await goi(ops, `/events/${EVENT_ONGOING_ID}`)).json());
    expect(ev.myAccess).toBe(EVENT_ACCESS.OPERATIONS);
    expect((await goi(ops, '/events', 'POST', {})).status).toBe(403);
  });
});

/** docs/09 muc 6 — sinh vien (chi PARTICIPANT) lam thanh vien ban to chuc, khop backend test_ban_to_chuc_sinh_vien.py. */
describe('Sinh vien trong ban to chuc (BR-51 sua)', () => {
  it('Truong ban them sinh vien -> danh sach cua toi -> id tu phan hoi -> chi tiet + dang ky; khong tao su kien, khong dung su kien khac', async () => {
    const lead = await tok(QL_CHINH);
    const them = await goi(lead, `/events/${EVENT_ONGOING_ID}/members`, 'POST', { userId: idCua(SV), team: EVENT_TEAM.OPERATIONS });
    expect(them.status).toBe(201);

    const sv = await tok(SV);
    const ds = (await (await goi(sv, '/organizer/events')).json()) as { id: string; myAccess: string }[];
    expect(ds.map((e) => e.myAccess)).toEqual([EVENT_ACCESS.OPERATIONS]);
    const id = ds[0]!.id;
    expect((await goi(sv, `/events/${id}`)).status).toBe(200);
    expect((await goi(sv, `/events/${id}/registrations`)).status).toBe(200);
    expect((await goi(sv, `/events/${id}/member-candidates`)).status).toBe(403);
    expect((await goi(sv, '/events', 'POST', {})).status).toBe(403);
    expect((await goi(sv, `/events/${EVENT_SOON_ID}`)).status).toBe(403);
  });
});
