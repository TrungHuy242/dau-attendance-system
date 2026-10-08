import { describe, expect, it } from 'vitest';
import { FACE_CONSENT_VERSION } from '@/shared/constants/face';
import { enrollLivenessResponseSchema, eventSchema, faceProfileSchema, myRegistrationSchema } from '@/shared/schemas';
import { z } from 'zod';
import { db } from '../db';
import { ENROLL_SCENARIO, UPLOAD_SCENARIO, setEnrollScenario, setScenario, setUploadScenario, type UploadScenario } from '../scenario';
import { ADMIN, QL_CHINH, SV, SV_CHUA_XAC_NHAN, api, dungMayChu, goi, login } from './mayChu';

dungMayChu();

/** Hai pha thu thach luc gui: mo thu thach -> challengeId tu phan hoi -> qua -> ve. */
async function layVe(token: string): Promise<string> {
  setScenario('CHAIN_ACCEPT');
  const pha1 = enrollLivenessResponseSchema.parse(
    await (await goi(token, '/me/face-profile/liveness', 'POST', { imageBase64: 'data:fake' })).json(),
  );
  expect(pha1.outcome).toBe('CHALLENGE_PENDING');
  const pha2 = enrollLivenessResponseSchema.parse(
    await (await goi(token, '/me/face-profile/liveness', 'POST', { imageBase64: 'data:fake', challengeId: pha1.challenge!.challengeId })).json(),
  );
  expect(pha2.outcome).toBe('PASSED');
  return pha2.livenessToken!;
}

const gui = (token: string, livenessToken: string, them: Record<string, unknown> = {}) =>
  goi(token, '/me/face-profile', 'POST', {
    imageBase64: 'data:fake',
    livenessToken,
    consentAccepted: true,
    consentVersion: FACE_CONSENT_VERSION,
    ...them,
  });

/** Anh da ve lai qua canvas o trinh duyet: data URL JPEG. Noi dung that khong quan trong voi mock. */
const ANH = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';

const taiLen = (token: string, them: Record<string, unknown> = {}) =>
  goi(token, '/me/face-profile/upload', 'POST', { imageBase64: ANH, consentAccepted: true, consentVersion: FACE_CONSENT_VERSION, ...them });

/** SV chi so 0 dang ACTIVE: xoa truoc de thu luong "gui lan dau". */
async function svChuaCoHoSo() {
  const s = await login(SV);
  await goi(s.accessToken, '/me/face-profile', 'DELETE');
  return s;
}

describe('MH-31 — tu gui khuon mat', () => {
  it('duong man hinh: ho so -> thu thach (challengeId tu phan hoi) -> ve -> gui -> ho so ACTIVE, luu ban ghi dong y', async () => {
    const { accessToken, user } = await svChuaCoHoSo();
    expect(faceProfileSchema.parse(await (await goi(accessToken, '/me/face-profile')).json()).status).toBe('NOT_ENROLLED');

    const ve = await layVe(accessToken);
    const res = await gui(accessToken, ve);
    expect(res.status).toBe(200);
    const hs = faceProfileSchema.parse(await res.json());
    expect(hs.status).toBe('ACTIVE');
    expect(hs.hasConsent).toBe(true);
    expect(faceProfileSchema.parse(await (await goi(accessToken, '/me/face-profile')).json()).status).toBe('ACTIVE');
    expect(db.faceConsents.filter((c) => c.userId === user.id).map((c) => c.version)).toEqual([FACE_CONSENT_VERSION]);
  });

  it('thu thach: ung vien la CHINH MINH (ho ten + don vi), khong co id hay email trong phan hoi', async () => {
    const { accessToken } = await login(SV);
    setScenario('CHAIN_ACCEPT');
    const tho = await (await goi(accessToken, '/me/face-profile/liveness', 'POST', { imageBase64: 'x' })).text();
    const r = enrollLivenessResponseSchema.parse(JSON.parse(tho));
    expect(r.challenge?.candidate.fullName).toBe('Nguyễn Tuấn Kiệt');
    expect(tho).not.toContain('@');
  });

  it('BR-03: email CHUA xac nhan -> thu thach 422 va gui 422, ho so khong doi', async () => {
    const { accessToken, user } = await login(SV_CHUA_XAC_NHAN);
    const truoc = db.faceProfiles.find((p) => p.userId === user.id)!.status;
    const tt = await goi(accessToken, '/me/face-profile/liveness', 'POST', { imageBase64: 'x' });
    expect(tt.status).toBe(422);
    expect(((await tt.json()) as { message: string }).message).toContain('xác nhận email');
    expect((await gui(accessToken, 'lv-gia')).status).toBe(422);
    expect(db.faceProfiles.find((p) => p.userId === user.id)!.status).toBe(truoc);
  });

  it('BR-23: khong dong y ro rang -> 422, khong luu ban ghi dong y', async () => {
    const { accessToken, user } = await svChuaCoHoSo();
    const ve = await layVe(accessToken);
    expect((await gui(accessToken, ve, { consentAccepted: false })).status).toBe(422);
    expect((await gui(accessToken, ve, { consentAccepted: 'true' })).status).toBe(422);
    expect(db.faceConsents.some((c) => c.userId === user.id)).toBe(false);
  });

  it('BR-25: khong co ve / ve cua nguoi khac / ve da dung -> 422', async () => {
    const a = await svChuaCoHoSo();
    expect((await gui(a.accessToken, 'lv-khong-co')).status).toBe(422);
    const ve = await layVe(a.accessToken);
    const b = await login('sv.2100000002@dau.edu.vn');
    const r = await gui(b.accessToken, ve);
    expect(r.status).toBe(422);
    expect(((await r.json()) as { details: Record<string, string> }).details.livenessToken).toBeTruthy();
    expect((await gui(a.accessToken, ve)).status).toBe(200);
    expect((await gui(a.accessToken, ve)).status).toBe(422);
  });

  it('BR-24, BR-26: tai anh len dat -> PENDING_VERIFICATION, KHONG BAO GIO thang ACTIVE', async () => {
    const { accessToken, user } = await svChuaCoHoSo();
    const res = await taiLen(accessToken);
    expect(res.status).toBe(200);
    const hs = faceProfileSchema.parse(await res.json());
    expect(hs.status).toBe('PENDING_VERIFICATION');
    expect(hs.status).not.toBe('ACTIVE');
    expect(db.faceProfiles.find((p) => p.userId === user.id)!.status).toBe('PENDING_VERIFICATION');
    // Ly do chi o phia may chu (Admin xem), khong nam trong phan hoi cho nguoi gui.
    expect(db.faceVerifications.find((v) => v.userId === user.id)?.reason).toBe('UPLOAD');
    expect(JSON.stringify(hs)).not.toMatch(/UPLOAD|reason/);
  });

  it('BR-24: anh khong dat (0 mat, 2 mat, mo, qua nho) -> 422 kem ly do cu the, KHONG luu gi', async () => {
    const { accessToken, user } = await svChuaCoHoSo();
    const truoc = structuredClone(db.faceProfiles.find((p) => p.userId === user.id)!);
    const soDongY = db.faceConsents.length;
    const cacLyDo = new Set<string>();
    for (const k of ['NO_FACE', 'MULTIPLE_FACES', 'BLURRY', 'TOO_SMALL'] as UploadScenario[]) {
      setUploadScenario(k);
      const res = await taiLen(accessToken);
      expect(res.status).toBe(422);
      const loi = (await res.json()) as { message: string; details?: Record<string, string> };
      expect(loi.details?.imageBase64).toBe(k);
      cacLyDo.add(loi.message);
    }
    expect(cacLyDo.size).toBe(4);
    expect(db.faceProfiles.find((p) => p.userId === user.id)).toEqual(truoc);
    expect(db.faceConsents.length).toBe(soDongY);
    expect(db.faceVerifications.some((v) => v.userId === user.id)).toBe(false);
    setUploadScenario(UPLOAD_SCENARIO.OK);
  });

  it('BR-24: khong phai anh JPG / PNG -> 400; BR-23 thieu dong y -> 422; BR-03 chua xac nhan email -> 422', async () => {
    const { accessToken } = await svChuaCoHoSo();
    expect((await taiLen(accessToken, { imageBase64: 'data:image/gif;base64,R0lGOD' })).status).toBe(400);
    expect((await taiLen(accessToken, { consentAccepted: false })).status).toBe(422);
    const chua = await login(SV_CHUA_XAC_NHAN);
    expect((await taiLen(chua.accessToken)).status).toBe(422);
  });

  it('tai anh len chi cho CHINH MINH: danh tinh tu token, userId trong than bi bo qua; Admin -> 403', async () => {
    const { accessToken, user } = await svChuaCoHoSo();
    const nguoiKhac = db.faceProfiles.find((p) => p.userId !== user.id && p.status === 'ACTIVE')!;
    await taiLen(accessToken, { userId: nguoiKhac.userId });
    expect(db.faceProfiles.find((p) => p.userId === nguoiKhac.userId)!.status).toBe('ACTIVE');
    expect(db.faceProfiles.find((p) => p.userId === user.id)!.status).toBe('PENDING_VERIFICATION');
    expect((await taiLen((await login(ADMIN)).accessToken)).status).toBe(403);
  });

  it('khong vai tro nao khac tai anh khuon mat cho nguoi khac: khong co endpoint nao nhan anh theo userId', async () => {
    const ql = await login(QL_CHINH);
    const sv = db.users.find((u) => u.email === SV)!;
    for (const duong of [`/face-profiles/${sv.id}/upload`, `/users/${sv.id}/face-profile`, `/face-profiles/${sv.id}`]) {
      for (const tk of [ql.accessToken, (await login(ADMIN)).accessToken]) {
        const res = await goi(tk, duong, 'POST', { imageBase64: ANH }).catch(() => null);
        if (res) expect([200, 201, 204]).not.toContain(res.status);
      }
    }
  });

  it('BR-26: chup truc tiep nhung giong ho so tai khoan khac -> PENDING_VERIFICATION, KHONG noi trung voi ai', async () => {
    setEnrollScenario(ENROLL_SCENARIO.DUPLICATE);
    const { accessToken, user } = await svChuaCoHoSo();
    const ve = await layVe(accessToken);
    const res = await gui(accessToken, ve);
    const tho = await res.text();
    const hs = faceProfileSchema.parse(JSON.parse(tho));
    expect(hs.status).toBe('PENDING_VERIFICATION');
    expect(hs.status).not.toBe('ACTIVE');
    const ban = db.faceVerifications.find((r) => r.userId === user.id && r.reason === 'DUPLICATE')!;
    expect(ban).toBeDefined();
    const nguoiKia = db.users.find((u) => u.id === ban.matchedUserId)!;
    expect(tho).not.toContain(nguoiKia.id);
    expect(tho).not.toContain(nguoiKia.email);
    expect(tho).not.toContain(nguoiKia.fullName);
  });

  it('ho so bi vo hieu hoa -> khong tu gui lai duoc (422)', async () => {
    const { accessToken, user } = await login(SV);
    db.faceProfiles.find((p) => p.userId === user.id)!.status = 'DISABLED';
    expect((await goi(accessToken, '/me/face-profile/liveness', 'POST', { imageBase64: 'x' })).status).toBe(422);
  });

  it('BR-28: tu xoa -> NOT_ENROLLED, mat dong y, roi khoi "Cho xac minh"; xoa lan hai -> 409', async () => {
    setEnrollScenario(ENROLL_SCENARIO.DUPLICATE);
    const { accessToken, user } = await svChuaCoHoSo();
    await gui(accessToken, await layVe(accessToken));
    const res = await goi(accessToken, '/me/face-profile', 'DELETE');
    expect(res.status).toBe(200);
    const hs = faceProfileSchema.parse(await res.json());
    expect(hs.status).toBe('NOT_ENROLLED');
    expect(hs.hasConsent).toBe(false);
    expect(db.faceVerifications.some((r) => r.userId === user.id)).toBe(false);
    expect((await goi(accessToken, '/me/face-profile', 'DELETE')).status).toBe(409);
  });

  it('BR-02: Admin khong gui khuon mat (403)', async () => {
    const { accessToken } = await login(ADMIN);
    expect((await goi(accessToken, '/me/face-profile/liveness', 'POST', { imageBase64: 'x' })).status).toBe(403);
  });
});

describe('MH-30 — trang chinh nguoi tham gia', () => {
  it('duong man hinh: /me/registrations -> event.id tu phan hoi -> /public/events/:id', async () => {
    const { accessToken } = await login(SV);
    const rows = z.array(myRegistrationSchema).parse(await (await goi(accessToken, '/me/registrations')).json());
    const sapToi = rows.filter((r) => r.event.status === 'PUBLISHED' || r.event.status === 'ONGOING');
    expect(sapToi.length).toBeGreaterThan(0);
    for (const r of sapToi) {
      const ct = eventSchema.parse(await (await api(`/public/events/${r.event.id}`)).json());
      expect(ct.id).toBe(r.event.id);
    }
  });
});
