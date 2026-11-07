import { describe, expect, it } from 'vitest';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import { attendanceRecordSchema, eventSchema, recognizeResponseSchema, sessionSchema } from '@/shared/schemas';
import { z } from 'zod';
import { db } from '../db';
import { MOCK_DELAY_MIN_MS } from '../utils';
import {
  CHALLENGE_DISTRIBUTION,
  RANDOM_DISTRIBUTION,
  SCENARIO_RANDOM,
  drawRandomPerception,
  setScenario,
} from '../scenario';
import { QL_CHINH, QL_KHAC, SV, dungMayChu, goi, login } from './mayChu';

dungMayChu();

const SES_MO = 'ses-01';

async function nhanDien(token: string, body: Record<string, unknown>, sessionId = SES_MO) {
  const res = await goi(token, `/sessions/${sessionId}/recognize`, 'POST', { imageBase64: 'data:fake', ...body });
  const tho = await res.text();
  return { status: res.status, tho, body: tho ? (JSON.parse(tho) as Record<string, unknown>) : null };
}

const soBanGhi = (sessionId = SES_MO) => db.attendance.filter((x) => x.sessionId === sessionId && x.source !== null).length;

describe('Nhip rieng cua recognize', () => {
  it('recognize tra loi duoi 400ms — duoi san cua moi handler khac', async () => {
    const { accessToken } = await login(QL_CHINH);
    setScenario('NO_FACE');
    const t0 = Date.now();
    await nhanDien(accessToken, {});
    const elapsed = Date.now() - t0;
    expect(elapsed, `recognize tre ${elapsed}ms`).toBeLessThan(MOCK_DELAY_MIN_MS);
  });
});

/** POST /sessions/:id/recognize — HAI PHA: so khop -> thu thach -> ghi nhan (BR-13). */
describe('POST /sessions/:id/recognize — hai pha', () => {
  it.each([
    ['NO_FACE', 'NO_FACE'],
    ['MULTIPLE_FACES', 'MULTIPLE_FACES'],
    ['LOW_CONFIDENCE', 'LOW_CONFIDENCE'],
    ['UNREGISTERED', 'LOW_CONFIDENCE'],
    ['ALREADY_RECORDED', 'ALREADY_RECORDED'],
    ['CHAIN_ACCEPT', 'CHALLENGE_PENDING'],
    ['CHAIN_IMPOSTOR', 'CHALLENGE_PENDING'],
    ['CHAIN_TIMEOUT', 'CHALLENGE_PENDING'],
    ['OFF_CENTER', 'NO_FACE'],
  ] as const)('pha 1 — kich ban %s tra %s, dung hop dong', async (kichBan, mongDoi) => {
    setScenario(kichBan);
    const { accessToken } = await login(QL_CHINH);
    const { status, body } = await nhanDien(accessToken, {});
    expect(status).toBe(200);
    expect(recognizeResponseSchema.parse(body).outcome).toBe(mongDoi);
  });

  it('BR-13: pha 1 KHONG BAO GIO tra ACCEPTED — ghi nhan chi sau thu thach', async () => {
    const { accessToken } = await login(QL_CHINH);
    for (let i = 0; i < 12; i += 1) {
      expect(recognizeResponseSchema.parse((await nhanDien(accessToken, {})).body).outcome).not.toBe('ACCEPTED');
    }
  }, 30_000);

  it('BR-13: CHALLENGE_PENDING KHONG tao ban ghi, KHONG kem danh tinh', async () => {
    setScenario('CHAIN_ACCEPT');
    const { accessToken } = await login(QL_CHINH);
    const truoc = soBanGhi();
    const parsed = recognizeResponseSchema.parse((await nhanDien(accessToken, {})).body);
    expect(parsed.outcome).toBe('CHALLENGE_PENDING');
    expect(parsed.record).toBeNull();
    expect(parsed.participant).toBeNull();
    expect(soBanGhi()).toBe(truoc);
  });

  /**
   * Kiem theo TEN TRUONG trong JSON tho, KHONG qua schema: test nay phai noi ro CAI GI
   * bi lo, va van dung ke ca khi ai do bo `.strict()` di.
   */
  it('BR-16: ung vien CHI co ho ten + don vi — khong id, khong email, khong MSSV', async () => {
    setScenario('CHAIN_ACCEPT');
    const { accessToken } = await login(QL_CHINH);
    const { body, tho } = await nhanDien(accessToken, {});
    const challenge = body!.challenge as Record<string, unknown>;
    expect(Object.keys(challenge.candidate as object).sort()).toEqual(['fullName', 'organization']);
    expect(Object.keys(challenge).sort()).toEqual(['candidate', 'challengeId', 'expiresAt', 'type']);
    // Bo `challengeId` truoc khi soi MSSV: UUID ngau nhien co 10 chu so lien trong ~1,6% so lan, test truot oan.
    expect(tho.replace(String(challenge.challengeId), '')).not.toMatch(/\d{10}/);
    expect(tho).not.toContain('@');
  });

  it('BR-13: luong day du — CHALLENGE_PENDING -> ACCEPTED, ban ghi nguon FACE, dung nguoi', async () => {
    setScenario('CHAIN_ACCEPT');
    const { accessToken } = await login(QL_CHINH);
    const truoc = soBanGhi();
    const pha1 = recognizeResponseSchema.parse((await nhanDien(accessToken, {})).body);
    const pha2 = recognizeResponseSchema.parse(
      (await nhanDien(accessToken, { challengeId: pha1.challenge!.challengeId })).body,
    );
    expect(pha2.outcome).toBe('ACCEPTED');
    expect(pha2.livenessPassed).toBe(true);
    expect(pha2.record!.source).toBe('FACE');
    expect(pha2.record!.participantId).toBe(pha2.participant!.id);
    expect(pha2.participant!.fullName).toBe(pha1.challenge!.candidate.fullName);
    expect(pha2.participant!.organization).toBe(pha1.challenge!.candidate.organization);
    expect(soBanGhi()).toBe(truoc + 1);
  });

  it('BR-13: DOI NGUOI giua thu thach -> LIVENESS_FAILED, KHONG ghi nhan', async () => {
    setScenario('CHAIN_IMPOSTOR');
    const { accessToken } = await login(QL_CHINH);
    const truoc = soBanGhi();
    const pha1 = recognizeResponseSchema.parse((await nhanDien(accessToken, {})).body);
    const pha2 = recognizeResponseSchema.parse(
      (await nhanDien(accessToken, { challengeId: pha1.challenge!.challengeId })).body,
    );
    expect(pha2.outcome).toBe('LIVENESS_FAILED');
    expect(pha2.record).toBeNull();
    expect(pha2.participant).toBeNull();
    expect(soBanGhi()).toBe(truoc);
  });

  it('BR-13: thu thach HET HAN -> LIVENESS_FAILED, khong ghi nhan', async () => {
    setScenario('CHAIN_TIMEOUT');
    const { accessToken } = await login(QL_CHINH);
    const truoc = soBanGhi();
    const pha1 = recognizeResponseSchema.parse((await nhanDien(accessToken, {})).body);
    const pha2 = recognizeResponseSchema.parse(
      (await nhanDien(accessToken, { challengeId: pha1.challenge!.challengeId })).body,
    );
    expect(pha2.outcome).toBe('LIVENESS_FAILED');
    expect(soBanGhi()).toBe(truoc);
  });

  it('BR-13: challengeId DUNG MOT LAN — gui lai sau khi da ghi nhan -> 422', async () => {
    setScenario('CHAIN_ACCEPT');
    const { accessToken } = await login(QL_CHINH);
    const id = recognizeResponseSchema.parse((await nhanDien(accessToken, {})).body).challenge!.challengeId;
    expect(recognizeResponseSchema.parse((await nhanDien(accessToken, { challengeId: id })).body).outcome).toBe('ACCEPTED');
    const lanHai = await nhanDien(accessToken, { challengeId: id });
    expect(lanHai.status).toBe(422);
    expect((lanHai.body as { code: string }).code).toBe('BUSINESS_RULE_VIOLATION');
  });

  it('BR-13: challengeId cua PHIEN KHAC -> 422, khong ghi nhan o phien nao', async () => {
    setScenario('CHAIN_ACCEPT');
    const { accessToken } = await login(QL_CHINH);
    // ev-07 nam trong khung mo phien — mo qua API, lay id tu phan hoi.
    const phienKhac = sessionSchema.parse(await (await goi(accessToken, '/events/ev-07/session', 'POST')).json()).id;

    const pha1 = recognizeResponseSchema.parse((await nhanDien(accessToken, {})).body);
    const truocA = soBanGhi();
    const truocB = soBanGhi(phienKhac);
    const res = await nhanDien(accessToken, { challengeId: pha1.challenge!.challengeId }, phienKhac);
    expect(res.status).toBe(422);
    expect(soBanGhi()).toBe(truocA);
    expect(soBanGhi(phienKhac)).toBe(truocB);
  });

  it('luat 2: mat LECH TAM bi loai truoc khi so khop — NO_FACE, khong thu thach, khong ten', async () => {
    setScenario('OFF_CENTER');
    const { accessToken } = await login(QL_CHINH);
    const soThuThach = db.challenges.size;
    const parsed = recognizeResponseSchema.parse((await nhanDien(accessToken, {})).body);
    expect(parsed.outcome).toBe('NO_FACE');
    expect(parsed.challenge).toBeNull();
    expect(parsed.participant).toBeNull();
    expect(db.challenges.size).toBe(soThuThach);
  });

  it('luat 1: MULTIPLE_FACES khong so khop — khong danh tinh, khong thu thach, khong diem', async () => {
    setScenario('MULTIPLE_FACES');
    const { accessToken } = await login(QL_CHINH);
    const parsed = recognizeResponseSchema.parse((await nhanDien(accessToken, {})).body);
    expect(parsed.participant).toBeNull();
    expect(parsed.challenge).toBeNull();
    expect(parsed.similarityScore).toBeNull();
  });

  it('B4: nguoi chua dang ky -> LOW_CONFIDENCE, KHONG noi nguoi duoc nhan ra la ai, khong kem do giong', async () => {
    setScenario('UNREGISTERED');
    const { accessToken } = await login(QL_CHINH);
    const { tho } = await nhanDien(accessToken, {});
    const parsed = recognizeResponseSchema.parse(JSON.parse(tho));
    expect(parsed.outcome).toBe('LOW_CONFIDENCE');
    expect(parsed.participant).toBeNull();
    expect(parsed.challenge).toBeNull();
    expect(parsed.similarityScore).toBeNull();
    expect(tho).not.toMatch(/\d{10}/);
  });

  it('BR-14: ALREADY_RECORDED tra ban ghi DA CO, khong mo thu thach, khong ghi them', async () => {
    setScenario('ALREADY_RECORDED');
    const { accessToken } = await login(QL_CHINH);
    const truoc = soBanGhi();
    const parsed = recognizeResponseSchema.parse((await nhanDien(accessToken, {})).body);
    expect(parsed.challenge).toBeNull();
    expect(parsed.record!.participantId).toBe(parsed.participant!.id);
    expect(soBanGhi()).toBe(truoc);
  });

  it('cac ket qua that bai o pha 1 KHONG kem ban ghi', async () => {
    const { accessToken } = await login(QL_CHINH);
    for (const k of ['NO_FACE', 'MULTIPLE_FACES', 'LOW_CONFIDENCE', 'UNREGISTERED'] as const) {
      setScenario(k);
      expect(recognizeResponseSchema.parse((await nhanDien(accessToken, {})).body).record, k).toBeNull();
    }
  });

  it('che do RANDOM chay qua HTTP, ca hai pha, luon dung hop dong', async () => {
    setScenario(SCENARIO_RANDOM);
    const { accessToken } = await login(QL_CHINH);
    for (let i = 0; i < 8; i += 1) {
      const pha1 = recognizeResponseSchema.parse((await nhanDien(accessToken, {})).body);
      if (pha1.challenge) {
        const pha2 = await nhanDien(accessToken, { challengeId: pha1.challenge.challengeId });
        expect(pha2.status).toBe(200);
        expect(() => recognizeResponseSchema.parse(pha2.body)).not.toThrow();
      }
    }
  }, 30_000);

  it('CLAUDE.md muc 6: gui kem participantId cung KHONG anh huong danh tinh tra ve', async () => {
    setScenario('UNREGISTERED');
    const { accessToken } = await login(QL_CHINH);
    // FE that khong bao gio gui truong nay; mock co tinh bo qua no.
    const { body } = await nhanDien(accessToken, { participantId: 'u-sv-001' });
    expect(body!.outcome).toBe('LOW_CONFIDENCE');
    expect(body!.participant).toBeNull();
  });

  it('phien da dong thi khong nhan dien them duoc nua -> 409 SESSION_CLOSED', async () => {
    const { accessToken } = await login(QL_CHINH);
    const res = await goi(accessToken, '/sessions/ses-03/recognize', 'POST', { imageBase64: 'x' });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe('SESSION_CLOSED');
  });

  it('pham vi: nguoi quan ly KHAC -> 403; nguoi tham gia -> 403', async () => {
    const khac = await login(QL_KHAC);
    expect((await goi(khac.accessToken, `/sessions/${SES_MO}/recognize`, 'POST', { imageBase64: 'x' })).status).toBe(403);
    const sv = await login(SV);
    expect((await goi(sv.accessToken, `/sessions/${SES_MO}/recognize`, 'POST', { imageBase64: 'x' })).status).toBe(403);
  });
});

/**
 * BR-12 — chi so khop voi nguoi DA DANG KY DUNG su kien nay va co ho so ACTIVE. Dung
 * de kiem nguoc: dan phien ses-01 ve dung MOT nguoi con cho check-in, roi doi ung vien
 * phai luon la nguoi do. Bo dieu kien "dung phien" thi ung vien rot sang phien khac.
 */
describe('BR-12 — so khop trong danh sach dang ky cua dung su kien', () => {
  function chiConMotNguoi(): string {
    const cho = db.attendance.filter(
      (r) => r.sessionId === SES_MO && r.source === null && db.faceProfiles.find((p) => p.userId === r.participantId)?.status === FACE_PROFILE_STATUS.ACTIVE,
    );
    const giuLai = cho[0]!;
    for (const r of cho.slice(1)) {
      r.status = 'PRESENT';
      r.source = 'MANUAL';
      r.manualReason = 'MANUAL_CHOICE';
      r.reasonNote = 'Dọn dữ liệu cho test';
    }
    return giuLai.participantId;
  }

  it('BR-12: ung vien LUON la nguoi dang ky dung su kien, co ho so ACTIVE', async () => {
    setScenario('CHAIN_ACCEPT');
    const conLai = chiConMotNguoi();
    const ten = db.users.find((u) => u.id === conLai)!.fullName;
    const { accessToken } = await login(QL_CHINH);
    for (let i = 0; i < 5; i += 1) {
      const pha1 = recognizeResponseSchema.parse((await nhanDien(accessToken, {})).body);
      expect(pha1.challenge?.candidate.fullName, `lan ${i + 1}`).toBe(ten);
    }
  });

  it('BR-12: nguoi con lai KHONG co ho so ACTIVE -> khong mo thu thach cho ho', async () => {
    setScenario('CHAIN_ACCEPT');
    const conLai = chiConMotNguoi();
    db.faceProfiles.find((p) => p.userId === conLai)!.status = FACE_PROFILE_STATUS.DISABLED;
    const { accessToken } = await login(QL_CHINH);
    const parsed = recognizeResponseSchema.parse((await nhanDien(accessToken, {})).body);
    // Khong con ai cho check-in hop le: mock thay mot nguoi DA check-in (ALREADY_RECORDED).
    expect(parsed.outcome).not.toBe('CHALLENGE_PENDING');
    expect(parsed.challenge).toBeNull();
    expect(parsed.participant?.id).not.toBe(conLai);
  });
});

/**
 * CLAUDE.md muc 12 — DI DUNG DUONG man hinh di: danh sach su kien -> id tu phan hoi ->
 * chi tiet su kien -> phien tu phan hoi -> nhan dien -> bang ket qua cung id phien.
 */
describe('MH-23 — duong man hinh check-in', () => {
  it('MH-20 -> MH-22 -> MH-23: su kien dang dien ra -> phien -> ACCEPTED -> bang thay ban ghi FACE', async () => {
    setScenario('CHAIN_ACCEPT');
    const { accessToken } = await login(QL_CHINH);
    const ds = z.array(eventSchema).parse(await (await goi(accessToken, '/organizer/events')).json());
    const dangMo = ds.find((e) => e.checkinSession?.status === 'OPEN');
    expect(dangMo, 'phai co mot su kien dang mo phien de demo MH-23').toBeDefined();

    const ct = eventSchema.parse(await (await goi(accessToken, `/events/${dangMo!.id}`)).json());
    const phienId = ct.checkinSession!.id;

    const pha1 = recognizeResponseSchema.parse((await nhanDien(accessToken, {}, phienId)).body);
    const pha2 = recognizeResponseSchema.parse(
      (await nhanDien(accessToken, { challengeId: pha1.challenge!.challengeId }, phienId)).body,
    );
    expect(pha2.outcome).toBe('ACCEPTED');

    const bang = z.array(attendanceRecordSchema).parse(await (await goi(accessToken, `/sessions/${phienId}/attendance`)).json());
    const dong = bang.find((x) => x.id === pha2.record!.id);
    expect(dong, 'ban ghi vua tao phai co trong bang cua chinh phien do').toBeTruthy();
    expect(dong!.source).toBe('FACE');
    expect(dong!.participantId).toBe(pha2.participant!.id);
  });
});

/** Ty le che do RANDOM — kiem o tang ham thuan (10.000 lan, khong ton do tre gia). */
describe('Ty le che do RANDOM', () => {
  it('pha 1 bam sat 70/10/10/5/5 theo cai mo hinh nhin thay', () => {
    const RUNS = 10_000;
    const dem = new Map<string, number>();
    for (let i = 0; i < RUNS; i += 1) {
      const p = drawRandomPerception();
      dem.set(p, (dem.get(p) ?? 0) + 1);
    }
    const pct = (p: string) => ((dem.get(p) ?? 0) / RUNS) * 100;
    expect(pct('MATCH')).toBeCloseTo(70, -0.5);
    expect(pct('LOW')).toBeCloseTo(10, -0.5);
    expect(pct('NONE')).toBeCloseTo(10, -0.5);
    expect(pct('MULTIPLE')).toBeCloseTo(5, -0.5);
    expect(pct('UNREGISTERED')).toBeCloseTo(5, -0.5);
    expect(RANDOM_DISTRIBUTION.reduce((t, d) => t + d.weight, 0)).toBe(100);
  });

  it('bang pha 2 cong du 100', () => {
    expect(CHALLENGE_DISTRIBUTION.reduce((t, d) => t + d.weight, 0)).toBe(100);
  });
});

