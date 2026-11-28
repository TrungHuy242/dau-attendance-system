import { describe, expect, it } from 'vitest';
import { MANUAL_REASON } from '@/shared/constants/attendance';
import {
  attendanceChangeSchema,
  attendanceRecordSchema,
  eventReportResponseSchema,
  eventSchema,
  sessionSchema,
} from '@/shared/schemas';
import { z } from 'zod';
import { db } from '../db';
import { QL_CHINH, QL_KHAC, dungMayChu, goi, login } from './mayChu';

dungMayChu();

type Rec = z.infer<typeof attendanceRecordSchema>;
const docBang = async (token: string, sessionId: string): Promise<Rec[]> =>
  z.array(attendanceRecordSchema).parse(await (await goi(token, `/sessions/${sessionId}/attendance`)).json());
const xacNhan = (token: string, sessionId: string) => goi(token, `/sessions/${sessionId}/confirm`, 'POST');
const sua = (token: string, recordId: string, body: Record<string, unknown>) => goi(token, `/attendance/${recordId}`, 'PATCH', body);
const lichSu = async (token: string, recordId: string) =>
  z.array(attendanceChangeSchema).parse(await (await goi(token, `/attendance/${recordId}/changes`)).json());
const thuCong = (token: string, sessionId: string, participantId: string, them: Record<string, unknown> = {}) =>
  goi(token, `/sessions/${sessionId}/attendance/manual`, 'POST', {
    participantId,
    manualReason: MANUAL_REASON.CAMERA_ERROR,
    reasonNote: 'Camera mất kết nối giữa sự kiện',
    ...them,
  });

/** Su kien cua minh co phien o trang thai `status`, lay tu MH-20 — dung duong man hinh. */
async function phienTheoTrangThai(token: string, status: 'OPEN' | 'CLOSED' | 'CONFIRMED') {
  const ds = z.array(eventSchema).parse(await (await goi(token, '/organizer/events')).json());
  const e = ds.find((x) => x.checkinSession?.status === status)!;
  return { eventId: e.id, sessionId: e.checkinSession!.id };
}

describe('MH-24 — dong va xac nhan phien', () => {
  /**
   * CLAUDE.md muc 12 — di DUNG duong man hinh di: MH-20 -> su kien co phien DA DONG ->
   * id phien tu phan hoi -> bang -> xac nhan -> sua mot dong lay id tu bang -> lich su.
   */
  it('duong man hinh: MH-20 -> MH-24 xac nhan -> sua -> lich su', async () => {
    const { accessToken } = await login(QL_CHINH);
    const { sessionId } = await phienTheoTrangThai(accessToken, 'CLOSED');
    const phien = sessionSchema.parse(await (await goi(accessToken, `/sessions/${sessionId}`)).json());

    const bang = await docBang(accessToken, sessionId);
    expect(bang.length).toBe(phien.stats.total);
    const vang = bang.find((r) => r.status === 'ABSENT' && r.source === null);
    expect(vang, 'phien demo phai co nguoi vang').toBeDefined();

    const res = await xacNhan(accessToken, sessionId);
    expect(res.status).toBe(200);
    expect(sessionSchema.parse(await res.json()).status).toBe('CONFIRMED');
    expect((await docBang(accessToken, sessionId)).find((r) => r.id === vang!.id)!.status).toBe('ABSENT');

    const suaRes = await sua(accessToken, vang!.id, {
      status: 'PRESENT',
      manualReason: MANUAL_REASON.CAMERA_ERROR,
      reason: 'Có mặt, camera không nhận ra',
    });
    expect(suaRes.status).toBe(200);
    const moi = attendanceRecordSchema.parse(await suaRes.json());
    expect(moi.source).toBe('MANUAL');
    expect(moi.manualReason).toBe(MANUAL_REASON.CAMERA_ERROR);
    expect(moi.hasCorrections).toBe(true);

    const ls = await lichSu(accessToken, moi.id);
    expect(ls.map((c) => c.field).sort()).toEqual(['manualReason', 'source', 'status']);
    expect(ls.every((c) => c.reason === 'Có mặt, camera không nhận ra')).toBe(true);
    expect(ls.find((c) => c.field === 'status')).toMatchObject({ oldValue: 'ABSENT', newValue: 'PRESENT' });
  });

  it('chi xac nhan phien CLOSED: OPEN -> 409, CONFIRMED -> 409', async () => {
    const { accessToken } = await login(QL_CHINH);
    expect((await xacNhan(accessToken, 'ses-01')).status).toBe(409);
    expect((await xacNhan(accessToken, 'ses-05')).status).toBe(200);
    expect((await xacNhan(accessToken, 'ses-05')).status).toBe(409);
  });

  it('dong phien dang mo -> CLOSED; dong lan hai -> 409', async () => {
    const { accessToken } = await login(QL_CHINH);
    const res = await goi(accessToken, '/sessions/ses-01/close', 'POST');
    expect(res.status).toBe(200);
    expect(sessionSchema.parse(await res.json()).status).toBe('CLOSED');
    expect((await goi(accessToken, '/sessions/ses-01/close', 'POST')).status).toBe(409);
  });

  it('pham vi: nguoi quan ly KHAC -> 403 o xac nhan, sua, lich su va check-in thu cong', async () => {
    const chu = await login(QL_CHINH);
    const bang = await docBang(chu.accessToken, 'ses-05');
    const { accessToken } = await login(QL_KHAC);
    expect((await xacNhan(accessToken, 'ses-05')).status).toBe(403);
    expect((await sua(accessToken, bang[0]!.id, { status: 'PRESENT', reason: 'Thử sửa sự kiện khác' })).status).toBe(403);
    expect((await goi(accessToken, `/attendance/${bang[0]!.id}/changes`)).status).toBe(403);
    expect((await thuCong(accessToken, 'ses-05', bang[0]!.participantId)).status).toBe(403);
  });
});

describe('BR-17 — check-in thu cong', () => {
  it('BR-17 + N12: thieu nguyen nhan -> 400; ly do chu tuy chon (thieu khong loi, qua 300 ky tu thi loi)', async () => {
    const { accessToken } = await login(QL_CHINH);
    const res = await goi(accessToken, '/sessions/ses-01/attendance/manual', 'POST', { participantId: 'u-sv-030' });
    expect(res.status).toBe(400);
    const { details } = (await res.json()) as { details: Record<string, string> };
    expect(details.manualReason).toBeTruthy();
    expect(details.reasonNote).toBeUndefined();

    const dai = await goi(accessToken, '/sessions/ses-01/attendance/manual', 'POST', {
      participantId: 'u-sv-030',
      manualReason: 'CAMERA_ERROR',
      reasonNote: 'x'.repeat(301),
    });
    expect(dai.status).toBe(400);
    expect(((await dai.json()) as { details: Record<string, string> }).details.reasonNote).toBe('Lý do tối đa 300 ký tự');
  });

  it('N12: chi chon nguyen nhan, khong ghi ly do -> ghi nhan, reasonNote null', async () => {
    const { accessToken } = await login(QL_CHINH);
    const bang = await docBang(accessToken, 'ses-01');
    const chua = bang.find((r) => r.status !== 'PRESENT' && r.participantId !== 'u-gv-01');
    expect(chua).toBeTruthy();
    const res = await goi(accessToken, '/sessions/ses-01/attendance/manual', 'POST', {
      participantId: chua!.participantId,
      manualReason: 'CAMERA_ERROR',
    });
    expect(res.status).toBe(200);
    const rec = (await res.json()) as { source: string; reasonNote: string | null };
    expect(rec.source).toBe('MANUAL');
    expect(rec.reasonNote).toBeNull();
  });

  it('BR-17: day du -> ghi nhan nguon MANUAL, diem tuong dong ve null', async () => {
    const { accessToken } = await login(QL_CHINH);
    const res = await thuCong(accessToken, 'ses-01', 'u-sv-030');
    expect(res.status).toBe(200);
    const rec = attendanceRecordSchema.parse(await res.json());
    expect(rec.source).toBe('MANUAL');
    expect(rec.similarityScore).toBeNull();
  });

  it('khach ngoai truong (khong MSSV) van check-in thu cong duoc', async () => {
    const { accessToken } = await login(QL_CHINH);
    const rec = attendanceRecordSchema.parse(await (await thuCong(accessToken, 'ses-01', 'u-kh-009')).json());
    expect(rec.studentCode).toBeNull();
    expect(rec.status).toBe('PRESENT');
  });

  it('nguoi KHONG dang ky su kien -> 404, khong tao dong moi', async () => {
    const { accessToken } = await login(QL_CHINH);
    const truoc = db.attendance.length;
    // u-sv-061 khong nam trong danh sach dang ky ev-01 (chi so 0..39, 88..92).
    expect((await thuCong(accessToken, 'ses-01', 'u-sv-061')).status).toBe(404);
    expect(db.attendance.length).toBe(truoc);
  });

  it('phien CLOSED van duoc (den muon); CONFIRMED thi 409', async () => {
    const { accessToken } = await login(QL_CHINH);
    const vang = (await docBang(accessToken, 'ses-05')).filter((r) => r.status === 'ABSENT' && r.source === null);
    expect(vang.length).toBeGreaterThanOrEqual(2);
    expect((await thuCong(accessToken, 'ses-05', vang[0]!.participantId)).status).toBe(200);
    expect((await xacNhan(accessToken, 'ses-05')).status).toBe(200);
    expect((await thuCong(accessToken, 'ses-05', vang[1]!.participantId)).status).toBe(409);
  });
});

/**
 * BR-18 — nguoi quan ly KHONG check-in thu cong va KHONG sua ket qua cua CHINH MINH o su
 * kien minh quan ly. Seed: u-gv-01 dang ky ev-01 (cua chinh minh), chua check-in.
 * May chu la noi chan — FE an lua chon chi la giao dien (CLAUDE.md muc 6).
 */
describe('BR-18 — chan tu check-in va tu sua ket qua', () => {
  it('BR-18: tu check-in thu cong cho chinh minh -> 403, ban ghi nguyen ven', async () => {
    const { accessToken, user } = await login(QL_CHINH);
    const truoc = db.attendance.find((r) => r.sessionId === 'ses-01' && r.participantId === user.id)!;
    expect(truoc.source).toBeNull();

    const res = await thuCong(accessToken, 'ses-01', user.id);
    expect(res.status).toBe(403);
    const sau = (await docBang(accessToken, 'ses-01')).find((r) => r.participantId === user.id)!;
    expect(sau.status).toBe('ABSENT');
    expect(sau.source).toBeNull();
  });

  it('BR-18: tu sua ket qua cua chinh minh -> 403, khong co lich su', async () => {
    const { accessToken, user } = await login(QL_CHINH);
    const cuaMinh = (await docBang(accessToken, 'ses-01')).find((r) => r.participantId === user.id)!;
    const res = await sua(accessToken, cuaMinh.id, {
      status: 'PRESENT',
      manualReason: MANUAL_REASON.MANUAL_CHOICE,
      reason: 'Tự sửa kết quả cho mình',
    });
    expect(res.status).toBe(403);
    expect(await lichSu(accessToken, cuaMinh.id)).toEqual([]);
  });

  it('BR-18: o su kien NGUOI KHAC quan ly, nguoi do check-in thu cong cho minh duoc', async () => {
    // u-gv-01 dang ky ev-06 cua u-gv-02. Nguoi quan ly ev-06 la u-gv-02 — khong xung dot.
    const khac = await login(QL_KHAC);
    const chu = (await login(QL_CHINH)).user.id;
    const dong = (await docBang(khac.accessToken, 'ses-06')).find((r) => r.participantId === chu);
    expect(dong).toBeDefined();
    // ses-06 da xac nhan: sua kem ly do thay vi check-in thu cong.
    const res = await sua(khac.accessToken, dong!.id, { status: 'ABSENT', reason: 'Đối chiếu lại danh sách giấy' });
    expect(res.status).toBe(200);
  });
});

describe('BR-19 — sua sau xac nhan, loai sua co cau truc', () => {
  const baoCao = async (token: string, eventId: string) =>
    eventReportResponseSchema.parse(await (await goi(token, `/reports/events/${eventId}`)).json()).summary;

  it('BR-19: sua ma thieu ly do -> 422', async () => {
    const { accessToken } = await login(QL_CHINH);
    const bang = await docBang(accessToken, 'ses-03');
    expect((await sua(accessToken, bang[0]!.id, { status: 'ABSENT' })).status).toBe(422);
  });

  it('Vang -> Co mat, chua co nguon, THIEU nguyen nhan -> 400, ban ghi nguyen ven', async () => {
    const { accessToken } = await login(QL_CHINH);
    const vang = (await docBang(accessToken, 'ses-05')).find((r) => r.status === 'ABSENT' && r.source === null)!;
    const res = await sua(accessToken, vang.id, { status: 'PRESENT', reason: 'Có mặt, camera không nhận' });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { details: Record<string, string> }).details.manualReason).toBeTruthy();
    const sau = (await docBang(accessToken, 'ses-05')).find((r) => r.id === vang.id)!;
    expect(sau.status).toBe('ABSENT');
    expect(await lichSu(accessToken, vang.id)).toEqual([]);
  });

  it('Co mat (FACE) -> Vang, THIEU "Vi sao sua?" -> 400; co loai sua -> GIU nguon FACE', async () => {
    const { accessToken } = await login(QL_CHINH);
    const { sessionId } = await phienTheoTrangThai(accessToken, 'CONFIRMED');
    const mat = (await docBang(accessToken, sessionId)).find((r) => r.source === 'FACE' && r.status === 'PRESENT')!;
    const thieu = await sua(accessToken, mat.id, { status: 'ABSENT', reason: 'Sửa lại kết quả' });
    expect(thieu.status).toBe(400);
    expect(((await thieu.json()) as { details: Record<string, string> }).details.faceCorrectionKind).toBeTruthy();

    const du = await sua(accessToken, mat.id, {
      status: 'ABSENT',
      faceCorrectionKind: 'LEFT_AFTER_CHECKIN',
      reason: 'Rời sự kiện sau khi check-in',
    });
    const moi = attendanceRecordSchema.parse(await du.json());
    expect(moi.status).toBe('ABSENT');
    expect(moi.source).toBe('FACE');
  });

  it('MISIDENTIFIED: luu tren dong status, faceFalseAcceptCount tang dung 1', async () => {
    const { accessToken } = await login(QL_CHINH);
    const { eventId, sessionId } = await phienTheoTrangThai(accessToken, 'CONFIRMED');
    const truoc = await baoCao(accessToken, eventId);
    const mat = (await docBang(accessToken, sessionId)).find((r) => r.source === 'FACE' && r.status === 'PRESENT')!;

    const res = await sua(accessToken, mat.id, {
      status: 'ABSENT',
      faceCorrectionKind: 'MISIDENTIFIED',
      reason: 'Hệ thống ghi nhận người khác, đối chiếu danh sách',
    });
    expect(res.status).toBe(200);
    const ls = await lichSu(accessToken, mat.id);
    expect(ls.find((c) => c.field === 'status')!.faceCorrectionKind).toBe('MISIDENTIFIED');
    expect(ls.filter((c) => c.faceCorrectionKind !== null)).toHaveLength(1);
    expect((await baoCao(accessToken, eventId)).faceFalseAcceptCount).toBe(truoc.faceFalseAcceptCount + 1);
  });

  it('loai sua KHAC "nhan nham" khong vao faceFalseAcceptCount', async () => {
    const { accessToken } = await login(QL_CHINH);
    const { eventId, sessionId } = await phienTheoTrangThai(accessToken, 'CONFIRMED');
    const truoc = await baoCao(accessToken, eventId);
    const mat = (await docBang(accessToken, sessionId)).find((r) => r.source === 'FACE' && r.status === 'PRESENT')!;
    await sua(accessToken, mat.id, { status: 'ABSENT', faceCorrectionKind: 'LEFT_AFTER_CHECKIN', reason: 'Rời sự kiện giữa chừng' });
    expect((await baoCao(accessToken, eventId)).faceFalseAcceptCount).toBe(truoc.faceFalseAcceptCount);
  });

  it('gui truong KHONG thuoc ca cua no -> 400 (khong de bia so FA); trang thai la -> 400', async () => {
    const { accessToken } = await login(QL_CHINH);
    const { sessionId } = await phienTheoTrangThai(accessToken, 'CONFIRMED');
    const bang = await docBang(accessToken, sessionId);
    const mat = bang.find((r) => r.source === 'FACE' && r.status === 'PRESENT')!;
    const tc = bang.find((r) => r.source === 'MANUAL' && r.status === 'PRESENT');

    expect((await sua(accessToken, mat.id, { status: 'PRESENT', faceCorrectionKind: 'MISIDENTIFIED', reason: 'Thử bịa số' })).status).toBe(400);
    if (tc) {
      expect((await sua(accessToken, tc.id, { status: 'ABSENT', faceCorrectionKind: 'MISIDENTIFIED', reason: 'Thử bịa số' })).status).toBe(400);
    }
    expect((await sua(accessToken, mat.id, { status: 'PRESENT', manualReason: 'CAMERA_ERROR', reason: 'Không áp dụng' })).status).toBe(400);
    expect((await sua(accessToken, mat.id, { status: 'LATE', reason: 'Trạng thái không có' })).status).toBe(400);
  });
});
