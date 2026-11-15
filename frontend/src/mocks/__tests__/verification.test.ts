import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { FACE_CONSENT_VERSION } from '@/shared/constants/face';
import {
  attendanceRecordSchema,
  eventSchema,
  faceProfileSchema,
  identityVerificationSchema,
  recognizeResponseSchema,
  verificationMatchResponseSchema,
  type RecognizeResponse,
} from '@/shared/schemas';
import { db } from '../db';
import { setScenario } from '../scenario';
import { ADMIN, QL_CHINH, QL_KHAC, SV, dungMayChu, goi, login } from './mayChu';

dungMayChu();

/**
 * Xac minh giay to tai su kien (UC-25, BR-36) va cach TAI ANH LEN (BR-24, BR-26).
 * Phu: tai anh -> cho xac minh -> check-in (NEEDS_VERIFICATION, chua ban ghi) -> khop / khong khop,
 * pham vi nguoi quan ly, tu xac minh, phien da dong.
 * KHONG phu: man hinh (e2e checkin-xac-minh.mjs), model that.
 */

/** Chi so 28 — da dang ky ev-01 (phien dang mo), chua check-in, ho so dang ACTIVE. */
const SV_28 = 'sv.2100000029@dau.edu.vn';
const ANH = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';
const dsLuot = z.array(identityVerificationSchema);

async function nhanDien(token: string, sessionId: string, challengeId?: string): Promise<RecognizeResponse> {
  const res = await goi(token, `/sessions/${sessionId}/recognize`, 'POST', { imageBase64: 'data:fake', challengeId });
  return recognizeResponseSchema.parse(await res.json());
}

/**
 * Cho NGUOI CO TEN `ten` dung truoc camera: kich ban CHAIN_VERIFY chon ngau nhien MOT nguoi co ho so
 * cho xac minh, nen lap toi khi ung vien dung ten. Thu thach cua nguoi khac van di het hai pha.
 */
async function quetDen(token: string, sessionId: string, ten: string): Promise<RecognizeResponse> {
  setScenario('CHAIN_VERIFY');
  for (let lan = 0; lan < 40; lan++) {
    const pha1 = await nhanDien(token, sessionId);
    expect(pha1.outcome).toBe('CHALLENGE_PENDING');
    const pha2 = await nhanDien(token, sessionId, pha1.challenge!.challengeId);
    if (pha1.challenge!.candidate.fullName === ten) return pha2;
  }
  throw new Error(`Khong quet duoc ${ten}`);
}

/** Lay phien cua ev-01 qua MH-20 nhu man hinh (khong lay thang tu db). */
async function phienDangMo(token: string): Promise<string> {
  const ds = z.array(eventSchema).parse(await (await goi(token, '/organizer/events')).json());
  const e = ds.find((x) => x.id === 'ev-01')!;
  return e.checkinSession!.id;
}

const banGhiCua = async (token: string, sessionId: string, participantId: string) =>
  z
    .array(attendanceRecordSchema)
    .parse(await (await goi(token, `/sessions/${sessionId}/attendance`)).json())
    .find((r) => r.participantId === participantId)!;

/** Nguoi tham gia tu xoa ho so roi TAI ANH LEN -> PENDING_VERIFICATION. */
async function taiAnhLen(email: string) {
  const s = await login(email);
  await goi(s.accessToken, '/me/face-profile', 'DELETE');
  const hs = faceProfileSchema.parse(
    await (
      await goi(s.accessToken, '/me/face-profile/upload', 'POST', { imageBase64: ANH, consentAccepted: true, consentVersion: FACE_CONSENT_VERSION })
    ).json(),
  );
  expect(hs.status).toBe('PENDING_VERIFICATION');
  return { accessToken: s.accessToken, user: db.users.find((u) => u.id === s.user.id)! };
}

describe('BR-36 — xac minh giay to tai su kien', () => {
  /** CLAUDE.md muc 12 — duong cua luong: moi id deu lay tu phan hoi cua buoc truoc. */
  it('duong luong: tai anh -> cho xac minh -> check-in -> xac minh khop -> co ban ghi FACE da xac minh', async () => {
    const sv = await taiAnhLen(SV_28);
    const ql = await login(QL_CHINH);
    const sessionId = await phienDangMo(ql.accessToken);

    const kq = await quetDen(ql.accessToken, sessionId, sv.user.fullName);
    expect(kq.outcome).toBe('NEEDS_VERIFICATION');
    expect(kq.record).toBeNull();
    expect(kq.participant?.fullName).toBe(sv.user.fullName);
    expect((await banGhiCua(ql.accessToken, sessionId, sv.user.id)).source).toBeNull();

    const hang = dsLuot.parse(await (await goi(ql.accessToken, `/sessions/${sessionId}/verifications`)).json());
    const luot = hang.find((v) => v.id === kq.verificationId)!;
    expect(luot.fullName).toBe(sv.user.fullName);

    const res = await goi(ql.accessToken, `/sessions/${sessionId}/verifications/${luot.id}/match`, 'POST', {});
    expect(res.status).toBe(200);
    const { record } = verificationMatchResponseSchema.parse(await res.json());
    expect(record).toMatchObject({ participantId: sv.user.id, status: 'PRESENT', source: 'FACE', identityVerified: true });

    expect(await banGhiCua(ql.accessToken, sessionId, sv.user.id)).toMatchObject({ source: 'FACE', identityVerified: true });
    const hs = faceProfileSchema.parse(await (await goi(sv.accessToken, '/me/face-profile')).json());
    expect(hs.status).toBe('ACTIVE');
    const conLai = dsLuot.parse(await (await goi(ql.accessToken, `/sessions/${sessionId}/verifications`)).json());
    expect(conLai.map((v) => v.id)).not.toContain(luot.id);
    expect(db.auditLogs.some((l) => l.action === 'FACE_VERIFY_MATCH' && l.targetType === 'FaceProfile' && l.targetId === sv.user.id)).toBe(true);
  });

  it('NEEDS_VERIFICATION KHONG tao ban ghi; quet lai cung nguoi -> CUNG mot luot, khong nhan doi', async () => {
    const sv = await taiAnhLen(SV_28);
    const ql = await login(QL_CHINH);
    const sessionId = await phienDangMo(ql.accessToken);
    const soTruoc = db.attendance.filter((r) => r.sessionId === sessionId && r.source !== null).length;

    const lan1 = await quetDen(ql.accessToken, sessionId, sv.user.fullName);
    const lan2 = await quetDen(ql.accessToken, sessionId, sv.user.fullName);
    expect(lan1.outcome).toBe('NEEDS_VERIFICATION');
    expect(lan2.verificationId).toBe(lan1.verificationId);
    expect(db.attendance.filter((r) => r.sessionId === sessionId && r.source !== null).length).toBe(soTruoc);
    const hang = dsLuot.parse(await (await goi(ql.accessToken, `/sessions/${sessionId}/verifications`)).json());
    expect(hang.filter((v) => v.fullName === sv.user.fullName)).toHaveLength(1);
  });

  it('Khong khop: thieu ly do -> 400; co ly do -> KHONG ban ghi, ho so NOT_ENROLLED, ghi nhat ky; quyet lan hai -> 409', async () => {
    const sv = await taiAnhLen(SV_28);
    const ql = await login(QL_CHINH);
    const sessionId = await phienDangMo(ql.accessToken);
    const kq = await quetDen(ql.accessToken, sessionId, sv.user.fullName);
    const duong = `/sessions/${sessionId}/verifications/${kq.verificationId}`;

    expect((await goi(ql.accessToken, `${duong}/mismatch`, 'POST', {})).status).toBe(400);
    expect((await goi(ql.accessToken, `${duong}/mismatch`, 'POST', { reason: 'Ảnh trên thẻ không phải người này' })).status).toBe(200);

    expect((await banGhiCua(ql.accessToken, sessionId, sv.user.id)).source).toBeNull();
    const hs = faceProfileSchema.parse(await (await goi(sv.accessToken, '/me/face-profile')).json());
    expect(hs).toMatchObject({ status: 'NOT_ENROLLED', hasConsent: false });
    expect(db.auditLogs.some((l) => l.action === 'FACE_VERIFY_MISMATCH' && l.targetId === sv.user.id)).toBe(true);
    expect((await goi(ql.accessToken, `${duong}/match`, 'POST', {})).status).toBe(409);
  });

  it('pham vi: nguoi quan ly su kien KHAC, Admin, nguoi tham gia -> 403, luot van cho', async () => {
    const sv = await taiAnhLen(SV_28);
    const ql = await login(QL_CHINH);
    const sessionId = await phienDangMo(ql.accessToken);
    const kq = await quetDen(ql.accessToken, sessionId, sv.user.fullName);
    const duong = `/sessions/${sessionId}/verifications`;

    for (const email of [QL_KHAC, ADMIN, SV]) {
      const tk = (await login(email)).accessToken;
      expect((await goi(tk, duong)).status).toBe(403);
      expect((await goi(tk, `${duong}/${kq.verificationId}/match`, 'POST', {})).status).toBe(403);
      expect((await goi(tk, `${duong}/${kq.verificationId}/mismatch`, 'POST', { reason: 'Thử xác minh hộ' })).status).toBe(403);
    }
    expect(db.identityVerifications.find((v) => v.id === kq.verificationId)!.status).toBe('PENDING');
    expect((await banGhiCua(ql.accessToken, sessionId, sv.user.id)).source).toBeNull();
  });

  it('BR-18: nguoi quan ly KHONG tu xac minh cho chinh minh o su kien minh quan ly -> 403', async () => {
    const ql = await login(QL_CHINH);
    const toi = db.users.find((u) => u.id === ql.user.id)!;
    db.faceProfiles.find((p) => p.userId === toi.id)!.status = 'PENDING_VERIFICATION';
    const sessionId = await phienDangMo(ql.accessToken);
    const kq = await quetDen(ql.accessToken, sessionId, toi.fullName);
    expect(kq.outcome).toBe('NEEDS_VERIFICATION');
    expect((await goi(ql.accessToken, `/sessions/${sessionId}/verifications/${kq.verificationId}/match`, 'POST', {})).status).toBe(403);
  });

  it('phien da dong -> 409 SESSION_CLOSED, khong tao ban ghi', async () => {
    const sv = await taiAnhLen(SV_28);
    const ql = await login(QL_CHINH);
    const sessionId = await phienDangMo(ql.accessToken);
    const kq = await quetDen(ql.accessToken, sessionId, sv.user.fullName);
    expect((await goi(ql.accessToken, `/sessions/${sessionId}/close`, 'POST', {})).status).toBe(200);
    const res = await goi(ql.accessToken, `/sessions/${sessionId}/verifications/${kq.verificationId}/match`, 'POST', {});
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe('SESSION_CLOSED');
    expect(db.attendance.find((r) => r.sessionId === sessionId && r.participantId === sv.user.id)!.source).toBeNull();
  });

  it('nguoi co ho so ACTIVE van check-in binh thuong (ACCEPTED, khong qua hang cho)', async () => {
    const ql = await login(QL_CHINH);
    const sessionId = await phienDangMo(ql.accessToken);
    setScenario('CHAIN_ACCEPT');
    const pha1 = await nhanDien(ql.accessToken, sessionId);
    const pha2 = await nhanDien(ql.accessToken, sessionId, pha1.challenge!.challengeId);
    expect(pha2.outcome).toBe('ACCEPTED');
    expect(pha2.record?.identityVerified).toBe(false);
    expect(db.identityVerifications).toHaveLength(0);
  });
});

/**
 * Hoi quy 15/11/2026 (e2e checkin-xac-minh chap chon): thu thach pha 1 phat ra khi ho so con "cho xac minh";
 * nguoi quan ly bam "Khong dung nguoi" (ho so ve NOT_ENROLLED) TRUOC khi pha 2 xong. Pha 2 phai kiem lai ho
 * so nhu backend _pha_2_thu_thach -> LIVENESS_FAILED, KHONG ghi nhan check-in cho nguoi vua bi tu choi.
 */
describe('Khong dung nguoi trong luc thu thach dang do', () => {
  it('pha 2 tra LIVENESS_FAILED va nguoi bi tu choi khong vao danh sach check-in', async () => {
    const { accessToken: tk } = await login(QL_CHINH);
    const sid = await phienDangMo(tk);
    setScenario('CHAIN_VERIFY');

    // Luot 1: mot nguoi "cho xac minh" qua thu thach -> NEEDS_VERIFICATION, co luot cho.
    const p1 = await nhanDien(tk, sid);
    expect(p1.outcome).toBe('CHALLENGE_PENDING');
    const ten = p1.challenge!.candidate.fullName;
    const kq1 = await nhanDien(tk, sid, p1.challenge!.challengeId);
    expect(kq1.outcome).toBe('NEEDS_VERIFICATION');
    const pid = kq1.participant!.id;

    // Luot 2: giu thu thach pha 1 cua CHINH nguoi do (nguoi khac thi cho di het hai pha).
    let giu: string | null = null;
    for (let lan = 0; lan < 40 && !giu; lan++) {
      const p = await nhanDien(tk, sid);
      if (p.challenge!.candidate.fullName === ten) giu = p.challenge!.challengeId;
      else await nhanDien(tk, sid, p.challenge!.challengeId);
    }
    expect(giu).not.toBeNull();

    // Nguoi quan ly bam "Khong dung nguoi" trong luc thu thach con do.
    const khongKhop = await goi(tk, `/sessions/${sid}/verifications/${kq1.verificationId}/mismatch`, 'POST', {
      reason: 'Ảnh trên thẻ không phải người này',
    });
    expect(khongKhop.status).toBe(200);

    // Pha 2 cua thu thach cu: bi tu choi, khong ghi nhan.
    const kq2 = await nhanDien(tk, sid, giu!);
    expect(kq2.outcome).toBe('LIVENESS_FAILED');
    const bg = await banGhiCua(tk, sid, pid);
    expect(bg.source).toBeNull();
    expect(bg.status).toBe('ABSENT');
  });
});
