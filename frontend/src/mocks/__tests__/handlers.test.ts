import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MANUAL_REASON } from '@/shared/constants/attendance';
import {
  adminOverviewSchema,
  attendanceChangeSchema,
  attendanceRecordSchema,
  attendanceReportResponseSchema,
  auditLogSchema,
  classSectionSchema,
  enrollmentCaptureResponseSchema,
  faceProfileSchema,
  importCommitResponseSchema,
  importPreviewResponseSchema,
  paginatedSchema,
  myAttendanceRowSchema,
  presenceEventChangeSchema,
  myClassSummarySchema,
  mySessionDetailSchema,
  recognizeResponseSchema,
  roomCameraConfigSchema,
  roomSchema,
  sessionPresenceResponseSchema,
  sessionSchema,
} from '@/shared/schemas';
import { z } from 'zod';
import { handlers } from '../handlers';
import { resetDb } from '../db';
import { MOCK_DELAY_MAX_MS, MOCK_DELAY_MIN_MS } from '../utils';
import {
  CHALLENGE_DISTRIBUTION,
  ENROLLMENT_SCENARIO,
  RANDOM_DISTRIBUTION,
  SCENARIO_RANDOM,
  drawRandomPerception,
  setEnrollmentScenario,
  setScenario,
} from '../scenario';
import {
  CLASS_40_ID,
  CLASS_63_ID,
  CLASS_88_ID,
  ROOM_PRESENCE_ID,
  SESSION_OPEN_ID,
  SESSION_CLOSED_ID,
  SESSION_MANUAL_HIGH_ID,
  SESSION_PRESENCE_ID,
  studentIdOfUser,
  studentUsers,
} from '../data';
import { db } from '../db';

/** Doc thang tu db de kiem du lieu KHONG doi sau mot thao tac bi tu choi. */
const findUserTest = (id: string) => db.users.find((u) => u.id === id)!;

const server = setupServer(...handlers);
const BASE = 'http://localhost';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
beforeEach(() => {
  resetDb();
  setScenario(SCENARIO_RANDOM);
  // Kich ban chup la trang thai cap module — khong dat lai thi ca test truoc ro sang ca sau.
  setEnrollmentScenario(ENROLLMENT_SCENARIO.RANDOM);
});

const api = (path: string, init?: RequestInit) => fetch(`${BASE}/api${path}`, init);

async function login(email: string) {
  const res = await api('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: '123456' }),
  });
  const body = (await res.json()) as { accessToken: string; user: { id: string; role: string } };
  return body;
}

const withToken = (token: string, init: RequestInit = {}): RequestInit => ({
  ...init,
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...init.headers },
});

const ADMIN = 'admin@dau.edu.vn';
const GV_MAIN = 'gv.nguyen@dau.edu.vn';
const GV_OTHER = 'gv.dang@dau.edu.vn';
/** GV moi, chua duoc phan cong lop nao — de thu trang thai rong cua S-20. */
const GV_UNASSIGNED = 'gv.moi@dau.edu.vn';
const SV = 'sv.2100000001@dau.edu.vn';

// ---------------------------------------------------------------------------

describe('UC-01 — dang nhap', () => {
  it('UC-01: ba tai khoan mock dang nhap duoc, moi tai khoan dung vai tro', async () => {
    expect((await login(ADMIN)).user.role).toBe('ADMIN');
    expect((await login(GV_MAIN)).user.role).toBe('LECTURER');
    expect((await login(SV)).user.role).toBe('STUDENT');
  });

  it('UC-01: sai mat khau tra 401 va KHONG he lo email co ton tai hay khong', async () => {
    const wrongPassword = await api('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ADMIN, password: 'sai-mat-khau' }),
    });
    const unknownEmail = await api('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'khong-ton-tai@dau.edu.vn', password: '123456' }),
    });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(await wrongPassword.json()).toEqual(await unknownEmail.json());
  });

  it('UC-01: khong co token thi moi endpoint deu tra 401', async () => {
    expect((await api('/auth/me')).status).toBe(401);
    expect((await api('/lecturer/class-sections')).status).toBe(401);
    expect((await api('/audit-logs')).status).toBe(401);
  });
});

describe('RBAC — pham vi lop hoc phan (file 01 muc 4, nguyen tac "role check chua du")', () => {
  it('RBAC: GV goi lop KHONG phu trach (MMT2026.03) -> 403, khong tra du lieu', async () => {
    const { accessToken } = await login(GV_MAIN);

    const res = await api(`/class-sections/${CLASS_63_ID}/students`, withToken(accessToken));

    expect(res.status).toBe(403);
    const body = (await res.json()) as { code: string; message: string };
    expect(body.code).toBe('FORBIDDEN');
    expect(body).not.toHaveProperty('items');
  });

  it('RBAC: GV goi lop MINH phu trach (NLCB2026.01) -> 200 kem danh sach', async () => {
    const { accessToken } = await login(GV_MAIN);

    const res = await api(`/class-sections/${CLASS_88_ID}/students`, withToken(accessToken));

    expect(res.status).toBe(200);
    const body = (await res.json()) as { total: number };
    expect(body.total).toBe(88);
  });

  it('RBAC: ADMIN xem duoc moi lop, ke ca lop khong ai phu trach', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await api(`/class-sections/${CLASS_63_ID}/students`, withToken(accessToken));
    expect(res.status).toBe(200);
  });

  it('RBAC: GV khac lai xem duoc dung lop cua ho', async () => {
    const { accessToken } = await login(GV_OTHER);
    const res = await api(`/class-sections/${CLASS_63_ID}/students`, withToken(accessToken));
    expect(res.status).toBe(200);
  });

  it('RBAC: /lecturer/class-sections chi tra lop duoc phan cong', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api('/lecturer/class-sections', withToken(accessToken));
    const rows = (await res.json()) as Array<{ code: string }>;
    expect(rows.map((r) => r.code).sort()).toEqual(['NLCB2026.01', 'TTNT2026.01']);
  });

  it('RBAC 4.4: GV khong xem duoc Audit Log', async () => {
    const { accessToken } = await login(GV_MAIN);
    expect((await api('/audit-logs', withToken(accessToken))).status).toBe(403);
  });

  it('RBAC 4.3: SINH VIEN khong mo duoc buoi diem danh', async () => {
    const { accessToken } = await login(SV);
    const res = await api(
      '/sessions',
      withToken(accessToken, {
        method: 'POST',
        body: JSON.stringify({ classSectionId: CLASS_88_ID, periods: 4 }),
      }),
    );
    expect(res.status).toBe(403);
  });
});

describe('Do tre gia — 400-900ms cho MOI handler TRU recognize', () => {
  /**
   * `POST /sessions/:id/recognize` CO CHU DICH bi loai khoi quy tac 400-900ms.
   *
   * Vong nhan dien gui toi da 3 khung hinh/giay va chi cho phep MOT request chay
   * tai mot thoi diem (CLAUDE.md muc 7). Neu moi luot ngu 400-900ms thi gan nhu
   * moi khung hinh deu roi vao luc dang ban va bi bo — man hinh se khong bao gio
   * hien duoc mot ket qua nao. Nhip rieng: 150ms, xem `scenario.ts`.
   *
   * Cac endpoint con lai VAN phai cham, de con nhin thay Skeleton va nut dang xu ly.
   */
  it('moi endpoint deu tre trong khoang 400-900ms, khong rieng recognize', async () => {
    const { accessToken } = await login(GV_MAIN);

    for (const path of ['/auth/me', '/lecturer/class-sections', `/sessions/${SESSION_OPEN_ID}`]) {
      const t0 = Date.now();
      await api(path, withToken(accessToken));
      const elapsed = Date.now() - t0;
      expect(elapsed, `${path} tre ${elapsed}ms`).toBeGreaterThanOrEqual(MOCK_DELAY_MIN_MS - 50);
      expect(elapsed, `${path} tre ${elapsed}ms`).toBeLessThan(MOCK_DELAY_MAX_MS + 600);
    }
  });
});

describe('Nhip rieng cua recognize', () => {
  it('recognize tra loi duoi 400ms — duoi san cua moi handler khac', async () => {
    const { accessToken } = await login(GV_MAIN);
    setScenario('NO_FACE');

    const t0 = Date.now();
    await api(
      `/sessions/${SESSION_OPEN_ID}/recognize`,
      withToken(accessToken, { method: 'POST', body: JSON.stringify({ imageBase64: 'data:fake' }) }),
    );
    const elapsed = Date.now() - t0;

    // Che do nhanh: 150ms + chi phi MSW. Con so nay phai nam DUOI MOCK_DELAY_MIN_MS,
    // neu khong thi ai do da vo tinh dat recognize tro lai nhip chung.
    expect(elapsed, `recognize tre ${elapsed}ms`).toBeLessThan(MOCK_DELAY_MIN_MS);
  });
});

/**
 * POST /sessions/:id/recognize — HAI PHA (Phu luc A.13, dac ta S-23 muc 6, muc 12).
 */
describe('POST /sessions/:id/recognize — hai pha: so khop -> thu thach -> ghi nhan', () => {
  async function goi(token: string, body: Record<string, unknown>, sessionId = SESSION_OPEN_ID) {
    const res = await api(
      `/sessions/${sessionId}/recognize`,
      withToken(token, { method: 'POST', body: JSON.stringify({ imageBase64: 'data:fake', ...body }) }),
    );
    const tho = await res.text();
    return { status: res.status, tho, body: tho ? (JSON.parse(tho) as Record<string, unknown>) : null };
  }

  const soBanGhi = (sessionId = SESSION_OPEN_ID) =>
    db.attendance.filter((x) => x.sessionId === sessionId && x.source !== null).length;

  it.each([
    ['NO_FACE', 'NO_FACE'],
    ['MULTIPLE_FACES', 'MULTIPLE_FACES'],
    ['LOW_CONFIDENCE', 'LOW_CONFIDENCE'],
    ['NOT_IN_CLASS', 'NOT_IN_CLASS'],
    ['ALREADY_RECORDED', 'ALREADY_RECORDED'],
    ['CHAIN_ACCEPT', 'CHALLENGE_PENDING'],
    ['CHAIN_IMPOSTOR', 'CHALLENGE_PENDING'],
    ['CHAIN_TIMEOUT', 'CHALLENGE_PENDING'],
    ['OFF_CENTER', 'NO_FACE'],
  ] as const)('pha 1 — kich ban %s tra %s, dung hop dong', async (kichBan, mongDoi) => {
    setScenario(kichBan);
    const { accessToken } = await login(GV_MAIN);
    const { status, body } = await goi(accessToken, {});
    expect(status).toBe(200);
    const parsed = recognizeResponseSchema.parse(body);
    expect(parsed.outcome).toBe(mongDoi);
  });

  it('A.13: pha 1 KHONG BAO GIO tra ACCEPTED — ghi nhan chi sau thu thach', async () => {
    setScenario(SCENARIO_RANDOM);
    const { accessToken } = await login(GV_MAIN);
    for (let i = 0; i < 12; i += 1) {
      const { body } = await goi(accessToken, {});
      expect(recognizeResponseSchema.parse(body).outcome).not.toBe('ACCEPTED');
    }
  }, 30_000);

  it('BR-04: CHALLENGE_PENDING KHONG tao ban ghi', async () => {
    setScenario('CHAIN_ACCEPT');
    const { accessToken } = await login(GV_MAIN);
    const truoc = soBanGhi();

    const { body } = await goi(accessToken, {});
    const parsed = recognizeResponseSchema.parse(body);
    expect(parsed.outcome).toBe('CHALLENGE_PENDING');
    expect(parsed.record).toBeNull();
    expect(parsed.student).toBeNull();
    expect(soBanGhi()).toBe(truoc);
  });

  /**
   * Kiem theo TEN TRUONG trong JSON tho, KHONG qua schema: schema co `.strict()`
   * nen se nem loi, nhung test nay phai noi ro CAI GI bi lo, va van dung ke ca khi
   * ai do bo `.strict()` di.
   */
  it('A.13: candidate CHI co fullName + maskedCode — khong studentId, khong record', async () => {
    setScenario('CHAIN_ACCEPT');
    const { accessToken } = await login(GV_MAIN);
    const { body } = await goi(accessToken, {});
    const challenge = body!.challenge as Record<string, unknown>;
    const candidate = challenge.candidate as Record<string, unknown>;

    expect(Object.keys(candidate).sort()).toEqual(['fullName', 'maskedCode']);
    expect(String(candidate.maskedCode)).toMatch(/^\d{4}\*+\d{2}$/);
    expect(Object.keys(challenge).sort()).toEqual(['candidate', 'challengeId', 'expiresAt', 'type']);
  });

  it('A.13: luong day du — CHALLENGE_PENDING -> ACCEPTED, ban ghi nguon FACE, dung nguoi', async () => {
    setScenario('CHAIN_ACCEPT');
    const { accessToken } = await login(GV_MAIN);
    const truoc = soBanGhi();

    const pha1 = recognizeResponseSchema.parse((await goi(accessToken, {})).body);
    const pha2 = recognizeResponseSchema.parse(
      (await goi(accessToken, { challengeId: pha1.challenge!.challengeId })).body,
    );

    expect(pha2.outcome).toBe('ACCEPTED');
    expect(pha2.livenessPassed).toBe(true);
    expect(pha2.record!.source).toBe('FACE');
    expect(pha2.record!.studentId).toBe(pha2.student!.id);
    // Nguoi duoc ghi nhan chinh la ung vien da hien ten o pha 1.
    expect(pha2.student!.fullName).toBe(pha1.challenge!.candidate.fullName);
    expect(soBanGhi()).toBe(truoc + 1);
  });

  it('A.13: DOI NGUOI giua thu thach -> LIVENESS_FAILED, KHONG ghi nhan', async () => {
    setScenario('CHAIN_IMPOSTOR');
    const { accessToken } = await login(GV_MAIN);
    const truoc = soBanGhi();

    const pha1 = recognizeResponseSchema.parse((await goi(accessToken, {})).body);
    const pha2 = recognizeResponseSchema.parse(
      (await goi(accessToken, { challengeId: pha1.challenge!.challengeId })).body,
    );

    expect(pha2.outcome).toBe('LIVENESS_FAILED');
    expect(pha2.livenessPassed).toBe(false);
    expect(pha2.record).toBeNull();
    expect(pha2.student).toBeNull();
    expect(soBanGhi()).toBe(truoc);
  });

  it('A.13: thu thach HET HAN -> LIVENESS_FAILED, khong ghi nhan', async () => {
    setScenario('CHAIN_TIMEOUT');
    const { accessToken } = await login(GV_MAIN);
    const truoc = soBanGhi();

    const pha1 = recognizeResponseSchema.parse((await goi(accessToken, {})).body);
    const pha2 = recognizeResponseSchema.parse(
      (await goi(accessToken, { challengeId: pha1.challenge!.challengeId })).body,
    );

    expect(pha2.outcome).toBe('LIVENESS_FAILED');
    expect(soBanGhi()).toBe(truoc);
  });

  it('A.13: challengeId DUNG MOT LAN — gui lai sau khi da ghi nhan -> 422', async () => {
    setScenario('CHAIN_ACCEPT');
    const { accessToken } = await login(GV_MAIN);
    const pha1 = recognizeResponseSchema.parse((await goi(accessToken, {})).body);
    const id = pha1.challenge!.challengeId;

    expect(recognizeResponseSchema.parse((await goi(accessToken, { challengeId: id })).body).outcome).toBe('ACCEPTED');
    const lanHai = await goi(accessToken, { challengeId: id });
    expect(lanHai.status).toBe(422);
    expect((lanHai.body as { code: string }).code).toBe('BUSINESS_RULE_VIOLATION');
  });

  it('A.13: challengeId cua BUOI KHAC -> 422, khong ghi nhan o buoi nao', async () => {
    setScenario('CHAIN_ACCEPT');
    const { accessToken } = await login(GV_MAIN);

    // Buoi thu hai cua cung GV — mo qua API, lay id tu phan hoi.
    const mo = await api(
      '/sessions',
      withToken(accessToken, { method: 'POST', body: JSON.stringify({ classSectionId: CLASS_88_ID, periods: 3 }) }),
    );
    const buoiKhac = sessionSchema.parse(await mo.json()).id;

    const pha1 = recognizeResponseSchema.parse((await goi(accessToken, {})).body);
    const truocA = soBanGhi();
    const truocB = soBanGhi(buoiKhac);

    const res = await goi(accessToken, { challengeId: pha1.challenge!.challengeId }, buoiKhac);
    expect(res.status).toBe(422);
    expect(soBanGhi()).toBe(truocA);
    expect(soBanGhi(buoiKhac)).toBe(truocB);
  });

  /**
   * Luat 2 — mat khop SV trong lop nhung LECH TAM: phai bi loai TRUOC khi so khop,
   * tuc la khong mo thu thach, khong lo ten ung vien. Loc bang CENTER_ZONE — cung
   * hang so S-23 dung de ve khung huong dan.
   */
  it('luat 2: mat LECH TAM bi loai truoc khi so khop — NO_FACE, khong thu thach, khong ten', async () => {
    setScenario('OFF_CENTER');
    const { accessToken } = await login(GV_MAIN);
    const soThuThachTruoc = db.challenges.size;

    const parsed = recognizeResponseSchema.parse((await goi(accessToken, {})).body);
    expect(parsed.outcome).toBe('NO_FACE');
    expect(parsed.challenge).toBeNull();
    expect(parsed.student).toBeNull();
    expect(db.challenges.size).toBe(soThuThachTruoc);
  });

  it('luat 1: MULTIPLE_FACES khong so khop — khong danh tinh, khong thu thach, khong diem', async () => {
    setScenario('MULTIPLE_FACES');
    const { accessToken } = await login(GV_MAIN);
    const soThuThachTruoc = db.challenges.size;

    const parsed = recognizeResponseSchema.parse((await goi(accessToken, {})).body);
    expect(parsed.outcome).toBe('MULTIPLE_FACES');
    expect(parsed.student).toBeNull();
    expect(parsed.challenge).toBeNull();
    expect(parsed.similarityScore).toBeNull();
    expect(db.challenges.size).toBe(soThuThachTruoc);
  });

  it('RBAC 4.2: NOT_IN_CLASS KHONG noi nguoi duoc nhan ra la ai', async () => {
    setScenario('NOT_IN_CLASS');
    const { accessToken } = await login(GV_MAIN);
    const { tho } = await goi(accessToken, {});
    const parsed = recognizeResponseSchema.parse(JSON.parse(tho));
    expect(parsed.student).toBeNull();
    expect(parsed.challenge).toBeNull();
    expect(tho).not.toMatch(/\d{10}/);
  });

  it('BR-05: ALREADY_RECORDED tra ban ghi DA CO, khong mo thu thach, khong ghi them', async () => {
    setScenario('ALREADY_RECORDED');
    const { accessToken } = await login(GV_MAIN);
    const truoc = soBanGhi();

    const parsed = recognizeResponseSchema.parse((await goi(accessToken, {})).body);
    expect(parsed.challenge).toBeNull();
    expect(parsed.record!.studentId).toBe(parsed.student!.id);
    expect(soBanGhi()).toBe(truoc);
  });

  it('cac ket qua that bai o pha 1 KHONG kem ban ghi', async () => {
    const { accessToken } = await login(GV_MAIN);
    for (const k of ['NO_FACE', 'MULTIPLE_FACES', 'LOW_CONFIDENCE', 'NOT_IN_CLASS'] as const) {
      setScenario(k);
      const parsed = recognizeResponseSchema.parse((await goi(accessToken, {})).body);
      expect(parsed.record, `${k} khong duoc kem ban ghi`).toBeNull();
    }
  });

  it('che do RANDOM chay qua HTTP, ca hai pha, luon dung hop dong', async () => {
    setScenario(SCENARIO_RANDOM);
    const { accessToken } = await login(GV_MAIN);
    for (let i = 0; i < 8; i += 1) {
      const pha1 = recognizeResponseSchema.parse((await goi(accessToken, {})).body);
      if (pha1.challenge) {
        const pha2 = await goi(accessToken, { challengeId: pha1.challenge.challengeId });
        expect(pha2.status).toBe(200);
        expect(() => recognizeResponseSchema.parse(pha2.body)).not.toThrow();
      }
    }
  }, 30_000);

  it('CLAUDE.md muc 6: gui kem studentId cung KHONG anh huong danh tinh tra ve', async () => {
    setScenario('NOT_IN_CLASS');
    const { accessToken } = await login(GV_MAIN);
    // FE that khong bao gio gui truong nay; mock co tinh bo qua no.
    const { body } = await goi(accessToken, { studentId: 'st-001' });
    expect(body!.outcome).toBe('NOT_IN_CLASS');
    expect(body!.student).toBeNull();
  });

  it('BR-05: buoi da dong thi khong nhan dien them duoc nua', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api(
      `/sessions/${SESSION_MANUAL_HIGH_ID}/recognize`,
      withToken(accessToken, { method: 'POST', body: JSON.stringify({ imageBase64: 'x' }) }),
    );
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe('SESSION_CLOSED');
  });

  /**
   * CLAUDE.md muc 12 — DI DUNG DUONG man hinh di: mo buoi -> recognize bang chinh
   * id buoi vua mo -> ACCEPTED -> doc lai `GET /sessions/:id/attendance` cung id do.
   */
  it('S-23: di dung duong — mo buoi -> nhan dien -> ACCEPTED -> bang diem danh thay ban ghi FACE', async () => {
    setScenario('CHAIN_ACCEPT');
    const { accessToken } = await login(GV_MAIN);

    const mo = await api(
      '/sessions',
      withToken(accessToken, { method: 'POST', body: JSON.stringify({ classSectionId: CLASS_88_ID, periods: 4 }) }),
    );
    const buoiId = sessionSchema.parse(await mo.json()).id;

    const pha1 = recognizeResponseSchema.parse((await goi(accessToken, {}, buoiId)).body);
    const pha2 = recognizeResponseSchema.parse(
      (await goi(accessToken, { challengeId: pha1.challenge!.challengeId }, buoiId)).body,
    );
    expect(pha2.outcome).toBe('ACCEPTED');

    const bangRes = await api(`/sessions/${buoiId}/attendance`, withToken(accessToken));
    const bang = (await bangRes.json()) as { id: string; source: string | null; studentId: string }[];
    const dong = bang.find((x) => x.id === pha2.record!.id);
    expect(dong, 'ban ghi vua tao phai co trong bang diem danh cua chinh buoi do').toBeTruthy();
    expect(dong!.source).toBe('FACE');
    expect(dong!.studentId).toBe(pha2.student!.id);
  });
});

/** Ty le che do RANDOM — kiem o tang ham thuan (10.000 lan, khong ton do tre gia). */
describe('Ty le che do RANDOM (de xuat 24/09/2026, cho duyet)', () => {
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
    expect(pct('OTHER_CLASS')).toBeCloseTo(5, -0.5);
    expect(RANDOM_DISTRIBUTION.reduce((t, d) => t + d.weight, 0)).toBe(100);
  });

  it('bang pha 2 cong du 100', () => {
    expect(CHALLENGE_DISTRIBUTION.reduce((t, d) => t + d.weight, 0)).toBe(100);
  });
});

describe('Rang buoc nghiep vu o tang handler', () => {
  it('BR-06: diem danh thu cong thieu ly do -> 400 kem loi theo tung truong', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api(
      `/sessions/${SESSION_OPEN_ID}/attendance/manual`,
      withToken(accessToken, {
        method: 'POST',
        body: JSON.stringify({ studentId: 'st-001', manualReason: MANUAL_REASON.CAMERA_ERROR }),
      }),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { code: string; details: Record<string, string> };
    expect(body.code).toBe('VALIDATION_ERROR');
    expect(body.details.reasonNote).toBeTruthy();
  });

  it('BR-06: diem danh thu cong day du -> ghi nhan, similarityScore ve null', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api(
      `/sessions/${SESSION_OPEN_ID}/attendance/manual`,
      withToken(accessToken, {
        method: 'POST',
        body: JSON.stringify({
          studentId: 'st-030',
          manualReason: MANUAL_REASON.CAMERA_ERROR,
          reasonNote: 'Camera mất kết nối giữa buổi',
        }),
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { source: string; similarityScore: null };
    expect(body.source).toBe('MANUAL');
    expect(body.similarityScore).toBeNull();
  });

  it('BR-07: sua ket qua ma thieu ly do -> 422', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api(
      '/attendance/att-03-001',
      withToken(accessToken, { method: 'PATCH', body: JSON.stringify({ excused: true }) }),
    );
    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe('BUSINESS_RULE_VIOLATION');
  });

  it('BR-14: xac nhan ho so ma chua doi chieu the sinh vien -> 422', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api(
      '/enrollment/confirm',
      withToken(accessToken, {
        method: 'POST',
        body: JSON.stringify({ studentId: 'st-061', identityVerified: false }),
      }),
    );
    expect(res.status).toBe(422);
  });

  it('BR-11: sinh vien chua dong y thi khong kich hoat duoc ho so -> 422', async () => {
    const { accessToken } = await login(GV_MAIN);
    // st-081 nam trong nhom NO_CONSENT cua seed.
    const res = await api(
      '/enrollment/confirm',
      withToken(accessToken, {
        method: 'POST',
        body: JSON.stringify({ studentId: 'st-081', identityVerified: true }),
      }),
    );
    expect(res.status).toBe(422);
    expect((await res.json()).message).toContain('BR-11');
  });

  it('BR-13: GV khong vo hieu hoa duoc ho so khuon mat (chi ADMIN) -> 403', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api(
      '/face-profiles/st-001/disable',
      withToken(accessToken, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Thử vượt quyền' }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it('BR-02: lop dang co buoi OPEN thi khong mo them buoi moi -> 409', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api(
      '/sessions',
      withToken(accessToken, {
        method: 'POST',
        // TTNT2026.01 dang co ses-01 o trang thai OPEN.
        body: JSON.stringify({ classSectionId: 'cls-03', periods: 4 }),
      }),
    );
    expect(res.status).toBe(409);
  });
});

describe('Sinh vien chi xem duoc du lieu cua chinh minh', () => {
  it('RBAC 4.3: /me/face-profile tra ve ho so cua chinh nguoi dang nhap', async () => {
    const { accessToken } = await login(SV);
    const res = await api('/me/face-profile', withToken(accessToken));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { studentCode: string };
    expect(body.studentCode).toBe('2100000001');
  });

  it('RBAC 4.3: SV khong goi duoc endpoint cua giang vien -> 403', async () => {
    const { accessToken } = await login(SV);
    expect((await api('/lecturer/class-sections', withToken(accessToken))).status).toBe(403);
  });

  /**
   * Chan hoi quy cho mot loi ghep long da duoc sua o buoc 6.
   *
   * Truoc day `studentIdOf` tra studentId bang VI TRI trong mang:
   *   db.users.filter(role === STUDENT).findIndex(u => u.id === user.id)
   * Cach do chi dung nho `studentUsers` tinh co duoc sinh 1:1 theo index tu
   * `students`. Test nay pha chinh gia dinh do bang cach chen mot tai khoan
   * sinh vien len DAU mang, lam moi index dich mot bac.
   *
   * Ban cu: tra ve sinh vien lien ke -> SV A doc duoc diem danh cua SV B, 200 OK,
   *         khong mot thong bao loi nao.
   * Ban moi: tra bang anh xa tuong minh `studentIdOfUser`, index khong lien quan.
   */
  it('RBAC 4.3: /me/attendance bam theo DANH TINH tai khoan, khong theo vi tri trong mang', async () => {
    // Chon mot SV nam giua danh sach va thuc su co ban ghi diem danh.
    const viTri = studentUsers.findIndex((u, i) => {
      if (i === 0) return false;
      const sid = studentIdOfUser.get(u.id);
      return Boolean(sid) && db.attendance.some((r) => r.studentId === sid);
    });
    expect(viTri).toBeGreaterThan(0);

    const sv = studentUsers[viTri]!;
    const studentIdDung = studentIdOfUser.get(sv.id)!;

    // Chen them mot tai khoan SV o dau mang -> lech index cua tat ca SV phia sau.
    db.users.unshift({ ...sv, id: 'u-sv-chen-them', email: 'chen.them@dau.edu.vn' });

    const { accessToken } = await login(sv.email);
    const res = await api('/me/attendance', withToken(accessToken));
    expect(res.status).toBe(200);

    const rows = (await res.json()) as { record: { studentId: string } }[];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.record.studentId).toBe(studentIdDung);
    }
  });

  it('SV xem buoi khong phai cua minh -> 404, khong he lo buoi do ton tai', async () => {
    const { accessToken } = await login(SV);
    const res = await api(`/me/sessions/${SESSION_MANUAL_HIGH_ID}-khong-ton-tai`, withToken(accessToken));
    expect(res.status).toBe(404);
  });
});

describe('Bao cao — dung chung cho Admin va Giang vien (Phu luc A.6.3)', () => {
  it('A.6.3: giang vien KHONG truyen classSectionId -> 400', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api('/reports/attendance', withToken(accessToken));
    expect(res.status).toBe(400);
  });

  it('A.6.3: admin khong truyen classSectionId van lay duoc bao cao', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await api('/reports/attendance', withToken(accessToken));
    expect(res.status).toBe(200);
  });

  it('A.6.3: giang vien truyen lop KHONG phu trach -> 403', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api(
      `/reports/attendance?classSectionId=${CLASS_63_ID}`,
      withToken(accessToken),
    );
    expect(res.status).toBe(403);
  });

  it('BR-09: bao cao danh dau dung 3 sinh vien vuot nguong, ca 20,0% chan KHONG bi danh dau', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api(
      `/reports/attendance?classSectionId=${CLASS_88_ID}`,
      withToken(accessToken),
    );
    const body = (await res.json()) as {
      rows: Array<{ studentCode: string; absencePercent: number; exceedsThreshold: boolean }>;
    };

    const over = body.rows.filter((r) => r.exceedsThreshold);
    expect(over).toHaveLength(3);

    // Dang dung `>` nghiem ngat — xem TODO.md, cho quy che dao tao cua truong.
    const boundary = body.rows.find((r) => r.studentCode === '2100000081')!;
    expect(boundary.absencePercent).toBe(20);
    expect(boundary.exceedsThreshold).toBe(false);
  });

  it('NFR-01: bao cao tinh ty le thu cong va phan bo theo nguyen nhan', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api(
      `/reports/attendance?classSectionId=${CLASS_88_ID}`,
      withToken(accessToken),
    );
    const body = (await res.json()) as {
      summary: { manualRatePercent: number; manualByReason: Record<string, number> };
    };
    expect(body.summary.manualRatePercent).toBeGreaterThan(0);
    expect(Object.keys(body.summary.manualByReason).sort()).toEqual(
      Object.values(MANUAL_REASON).sort(),
    );
  });
});

/**
 * Hop dong ma man hinh S-20 (Lop phu trach) dua vao. Test o day kiem DUNG thu
 * man hinh do goi va DUNG cach no doc ket qua — parse qua `classSectionSchema`,
 * khong ep kieu — nen mot thay doi hinh du lieu se do o day truoc khi do o UI.
 */
describe('S-20 — GET /lecturer/class-sections', () => {
  const danhSach = z.array(classSectionSchema);

  it('S-20: tra dung cac lop duoc phan cong, khop schema hop dong', async () => {
    const { accessToken, user } = await login(GV_MAIN);
    const res = await api('/lecturer/class-sections', withToken(accessToken));
    expect(res.status).toBe(200);

    // Parse bang chinh schema man hinh dung. Sai hinh la hong ngay tai day.
    const rows = danhSach.parse(await res.json());

    expect(rows).toHaveLength(2);
    expect(rows.map((c) => c.code).sort()).toEqual(['NLCB2026.01', 'TTNT2026.01']);
    // Khong lop nao cua nguoi khac lot vao (file 01 muc 4.1).
    for (const c of rows) expect(c.lecturerId).toBe(user.id);
  });

  it('S-20: hai giang vien nhin thay hai tap lop khac nhau, khong giao nhau', async () => {
    const a = await login(GV_MAIN);
    const b = await login(GV_OTHER);

    const lopA = danhSach.parse(
      await (await api('/lecturer/class-sections', withToken(a.accessToken))).json(),
    );
    const lopB = danhSach.parse(
      await (await api('/lecturer/class-sections', withToken(b.accessToken))).json(),
    );

    const idA = new Set(lopA.map((c) => c.id));
    expect(lopB.some((c) => idA.has(c.id))).toBe(false);
  });

  /**
   * Trang thai RONG cua S-20. Phan biet ro voi 403: giang vien moi CO quyen goi
   * endpoint nay, chi la chua co lop nao — man hinh phai hien loi giai thich,
   * khong phai trang tu choi truy cap.
   */
  it('S-20: GV chua duoc phan cong lop -> mang rong, 200 chu KHONG phai 403', async () => {
    const { accessToken } = await login(GV_UNASSIGNED);
    const res = await api('/lecturer/class-sections', withToken(accessToken));

    expect(res.status).toBe(200);
    expect(danhSach.parse(await res.json())).toEqual([]);
  });

  it('S-20: lop chua phan cong giang vien khong hien o danh sach cua ai', async () => {
    const a = await login(GV_MAIN);
    const b = await login(GV_OTHER);

    const tatCa = [
      ...danhSach.parse(await (await api('/lecturer/class-sections', withToken(a.accessToken))).json()),
      ...danhSach.parse(await (await api('/lecturer/class-sections', withToken(b.accessToken))).json()),
    ];

    expect(tatCa.some((c) => c.lecturerId === null)).toBe(false);
  });
});

/**
 * S-02 Doi mat khau. Trong tam: doi mat khau phai co TAC DUNG THAT trong phien
 * dev — dang nhap lai bang mat khau cu phai that bai. Mot mock chi tra 204 ma
 * khong doi gi lam nguoi thu tuong tinh nang da chay, va loi that chi lo ra khi
 * ghep backend.
 */
describe('S-02 — POST /auth/change-password', () => {
  const MAT_KHAU_MOI = 'matkhaumoi2026';

  const doiMatKhau = (token: string, currentPassword: string, newPassword: string) =>
    api(
      '/auth/change-password',
      withToken(token, { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }),
    );

  it('S-02: doi mat khau thanh cong -> 204', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await doiMatKhau(accessToken, '123456', MAT_KHAU_MOI);
    expect(res.status).toBe(204);
  });

  it('S-02: doi xong thi mat khau CU that bai, mat khau MOI dang nhap duoc', async () => {
    const { accessToken } = await login(GV_MAIN);
    expect((await doiMatKhau(accessToken, '123456', MAT_KHAU_MOI)).status).toBe(204);

    const bangMatKhauCu = await api('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: GV_MAIN, password: '123456' }),
    });
    expect(bangMatKhauCu.status).toBe(401);

    const bangMatKhauMoi = await api('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: GV_MAIN, password: MAT_KHAU_MOI }),
    });
    expect(bangMatKhauMoi.status).toBe(200);
  });

  it('S-02: doi mat khau cua MINH khong anh huong tai khoan khac', async () => {
    const { accessToken } = await login(GV_MAIN);
    await doiMatKhau(accessToken, '123456', MAT_KHAU_MOI);

    const nguoiKhac = await api('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: GV_OTHER, password: '123456' }),
    });
    expect(nguoiKhac.status).toBe(200);
  });

  it('S-02: sai mat khau hien tai -> 422 kem details.currentPassword', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await doiMatKhau(accessToken, 'sai-bet', MAT_KHAU_MOI);

    expect(res.status).toBe(422);
    const body = (await res.json()) as {
      code: string;
      details?: Record<string, string>;
    };
    expect(body.code).toBe('BUSINESS_RULE_VIOLATION');
    // Man hinh gan loi nay dung duoi o "Mat khau hien tai" (STEP6 muc 3).
    expect(body.details?.currentPassword).toBeTruthy();
  });

  it('S-02: mat khau moi duoi 8 ky tu -> 400 kem details.newPassword', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await doiMatKhau(accessToken, '123456', 'ngan12');

    expect(res.status).toBe(400);
    const body = (await res.json()) as { details?: Record<string, string> };
    expect(body.details?.newPassword).toBeTruthy();
  });

  it('S-02: mat khau moi trung mat khau hien tai -> 400', async () => {
    const { accessToken } = await login(GV_MAIN);
    // Dat mat khau du 8 ky tu truoc, roi thu dat lai chinh no.
    await doiMatKhau(accessToken, '123456', MAT_KHAU_MOI);

    const phien = await api('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: GV_MAIN, password: MAT_KHAU_MOI }),
    });
    const { accessToken: tokenMoi } = (await phien.json()) as { accessToken: string };

    const res = await doiMatKhau(tokenMoi, MAT_KHAU_MOI, MAT_KHAU_MOI);
    expect(res.status).toBe(400);
  });

  it('S-02: doi mat khau lam refresh token mat hieu luc (file 01 muc 5)', async () => {
    const { accessToken } = await login(GV_MAIN);
    await doiMatKhau(accessToken, '123456', MAT_KHAU_MOI);

    // token_version tang -> khong the tu cuu phien, buoc dang nhap lai.
    const res = await api('/auth/refresh', { method: 'POST' });
    expect(res.status).toBe(401);
  });

  it('S-02: chua dang nhap thi khong goi duoc -> 401', async () => {
    const res = await api('/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: '123456', newPassword: MAT_KHAU_MOI }),
    });
    expect(res.status).toBe(401);
  });
});

/** S-12 Lop hoc phan. Hai endpoint nay STEP5 muc 4 co quy dinh nhung dot 3 thieu. */
describe('S-12 — POST/PATCH /class-sections', () => {
  const lopMoi = {
    code: 'ATTT2026.09',
    name: 'An toàn thông tin',
    credits: 3,
    totalPeriods: 45,
    absenceThresholdPercent: 20,
  };

  const taoLop = (token: string, body: Record<string, unknown>) =>
    api('/class-sections', withToken(token, { method: 'POST', body: JSON.stringify(body) }));

  it('S-12: Admin tao duoc lop hoc phan moi, si so bat dau tu 0', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await taoLop(accessToken, lopMoi);

    expect(res.status).toBe(201);
    const cls = classSectionSchema.parse(await res.json());
    expect(cls.code).toBe(lopMoi.code);
    expect(cls.studentCount).toBe(0);
    expect(cls.lecturerId).toBeNull();
  });

  it('S-12: ma lop trung -> 409 kem details.code', async () => {
    const { accessToken } = await login(ADMIN);
    // NLCB2026.01 da co trong seed.
    const res = await taoLop(accessToken, { ...lopMoi, code: 'NLCB2026.01' });

    expect(res.status).toBe(409);
    const body = (await res.json()) as { code: string; details?: Record<string, string> };
    expect(body.code).toBe('CONFLICT');
    expect(body.details?.code).toBeTruthy();
  });

  it('S-12: du lieu sai -> 400 kem details cho tung truong', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await taoLop(accessToken, {
      code: '',
      name: '',
      credits: 0,
      totalPeriods: -5,
      absenceThresholdPercent: 150,
    });

    expect(res.status).toBe(400);
    const body = (await res.json()) as { details?: Record<string, string> };
    expect(Object.keys(body.details ?? {}).sort()).toEqual([
      'absenceThresholdPercent',
      'code',
      'credits',
      'name',
      'totalPeriods',
    ]);
  });

  it('BR-09: Admin sua duoc nguong vang, va viec do de lai dau vet trong Audit Log', async () => {
    const { accessToken } = await login(ADMIN);

    const res = await api(
      `/class-sections/${CLASS_88_ID}`,
      withToken(accessToken, {
        method: 'PATCH',
        body: JSON.stringify({
          code: 'NLCB2026.01',
          name: 'Nguyên lý cơ bản',
          credits: 2,
          totalPeriods: 30,
          absenceThresholdPercent: 25,
          reason: 'Dieu chinh theo quy che dao tao moi ban hanh',
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(classSectionSchema.parse(await res.json()).absenceThresholdPercent).toBe(25);

    // BR-09 quyet dinh ai bi canh bao vuot nguong — doi lang le la sau nay khong
    // ai truy duoc vi sao con so hom nay khac hom qua.
    const logs = await (await api('/audit-logs', withToken(accessToken))).json();
    const { items } = logs as { items: { action: string; targetLabel: string }[] };
    const dong = items.find((l) => l.action === 'ABSENCE_THRESHOLD_UPDATE');
    expect(dong).toBeDefined();
    expect(dong!.targetLabel).toContain('20% -> 25%');
  });

  it('BR-09 + RBAC: GIANG VIEN khong sua duoc nguong vang -> 403', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api(
      `/class-sections/${CLASS_88_ID}`,
      withToken(accessToken, {
        method: 'PATCH',
        body: JSON.stringify({
          code: 'NLCB2026.01',
          name: 'Nguyên lý cơ bản',
          credits: 2,
          totalPeriods: 30,
          absenceThresholdPercent: 5,
          reason: 'Thu ha nguong khong duoc phep',
        }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it('S-12: sua lop, giu nguyen ma cua CHINH NO thi khong bi bao trung', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await api(
      `/class-sections/${CLASS_88_ID}`,
      withToken(accessToken, {
        method: 'PATCH',
        body: JSON.stringify({
          code: 'NLCB2026.01',
          name: 'Nguyên lý cơ bản (đổi tên)',
          credits: 2,
          totalPeriods: 30,
          absenceThresholdPercent: 20,
        }),
      }),
    );
    expect(res.status).toBe(200);
  });
});

/** S-14 Phan cong giang vien. RBAC danh 📝 — bat buoc ly do. */
describe('S-14 — PUT /class-sections/:id/lecturer', () => {
  const phanCong = (token: string, id: string, body: Record<string, unknown>) =>
    api(`/class-sections/${id}/lecturer`, withToken(token, { method: 'PUT', body: JSON.stringify(body) }));

  it('S-14: gan giang vien kem ly do -> 200, ghi Audit Log', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await phanCong(accessToken, CLASS_63_ID, {
      lecturerId: 'u-gv-03',
      reason: 'Giang vien cu chuyen cong tac',
    });

    expect(res.status).toBe(200);
    expect(classSectionSchema.parse(await res.json()).lecturerId).toBe('u-gv-03');

    const logs = await (await api('/audit-logs', withToken(accessToken))).json();
    const { items } = logs as { items: { action: string; reason: string | null }[] };
    const dong = items.find((l) => l.action === 'LECTURER_ASSIGN');
    expect(dong?.reason).toBe('Giang vien cu chuyen cong tac');
  });

  /** Doc mot lop theo ma, de so sanh truoc/sau. */
  const docLop = async (token: string, ma: string) => {
    const res = await api(`/class-sections?search=${ma}`, withToken(token));
    const { items } = (await res.json()) as { items: unknown[] };
    return classSectionSchema.parse(items[0]);
  };

  it('S-14: THIEU ly do -> 400, va KHONG doi gi ca', async () => {
    const { accessToken } = await login(ADMIN);
    const truoc = await docLop(accessToken, 'MMT2026.03');

    const res = await phanCong(accessToken, CLASS_63_ID, { lecturerId: 'u-gv-03' });
    expect(res.status).toBe(400);

    // Quan trong hon ma loi: thao tac bi tu choi thi du lieu phai nguyen ven.
    const sau = await docLop(accessToken, 'MMT2026.03');
    expect(sau.lecturerId).toBe(truoc.lecturerId);
    expect(sau.lecturerName).toBe(truoc.lecturerName);
  });

  it('S-14: go phan cong bang lecturerId null', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await phanCong(accessToken, CLASS_63_ID, {
      lecturerId: null,
      reason: 'Lop tam dung trong hoc ky nay',
    });

    expect(res.status).toBe(200);
    const cls = classSectionSchema.parse(await res.json());
    expect(cls.lecturerId).toBeNull();
    expect(cls.lecturerName).toBeNull();
  });

  it('S-14: gan mot tai khoan KHONG phai giang vien -> 400', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await phanCong(accessToken, CLASS_63_ID, {
      lecturerId: 'u-admin-01',
      reason: 'Thu gan nham vai tro',
    });
    expect(res.status).toBe(400);
  });
});

/** Hai rang buoc bo sung 22/09/2026, file 01 muc 4.1. */
describe('BR-09 + BR-02 — rang buoc bo sung cho S-12 va S-14', () => {
  it('BR-09: doi nguong vang KHONG co ly do -> 400, va nguong giu nguyen', async () => {
    const { accessToken } = await login(ADMIN);

    const than = {
      code: 'NLCB2026.01',
      name: 'Nguyên lý cơ bản',
      credits: 2,
      totalPeriods: 30,
      absenceThresholdPercent: 10,
    };
    const res = await api(
      `/class-sections/${CLASS_88_ID}`,
      withToken(accessToken, { method: 'PATCH', body: JSON.stringify(than) }),
    );

    expect(res.status).toBe(400);
    expect(((await res.json()) as { details?: Record<string, string> }).details?.reason).toBeTruthy();

    // Bi tu choi thi du lieu phai nguyen ven.
    const sau = await api(`/class-sections?search=NLCB2026.01`, withToken(accessToken));
    const { items } = (await sau.json()) as { items: { absenceThresholdPercent: number }[] };
    expect(items[0]!.absenceThresholdPercent).toBe(20);
  });

  it('BR-09: sua ten lop ma KHONG doi nguong thi khong can ly do', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await api(
      `/class-sections/${CLASS_88_ID}`,
      withToken(accessToken, {
        method: 'PATCH',
        body: JSON.stringify({
          code: 'NLCB2026.01',
          name: 'Nguyên lý cơ bản của chủ nghĩa Mác',
          credits: 2,
          totalPeriods: 30,
          absenceThresholdPercent: 20,
        }),
      }),
    );
    expect(res.status).toBe(200);
  });

  it('BR-02: lop dang co buoi OPEN -> khong doi duoc phan cong, tra 409', async () => {
    const { accessToken } = await login(ADMIN);
    const buoiMo = db.sessions.find((s) => s.status === 'OPEN')!;

    const res = await api(
      `/class-sections/${buoiMo.classSectionId}/lecturer`,
      withToken(accessToken, {
        method: 'PUT',
        body: JSON.stringify({ lecturerId: 'u-gv-03', reason: 'Thu doi giua buoi dang mo' }),
      }),
    );

    expect(res.status).toBe(409);
    const body = (await res.json()) as { code: string; message: string };
    expect(body.code).toBe('CONFLICT');
    expect(body.message).toContain('đóng buổi');
  });

  it('BR-02: go phan cong khi dang co buoi OPEN cung bi chan', async () => {
    const { accessToken } = await login(ADMIN);
    const buoiMo = db.sessions.find((s) => s.status === 'OPEN')!;

    const res = await api(
      `/class-sections/${buoiMo.classSectionId}/lecturer`,
      withToken(accessToken, {
        method: 'PUT',
        body: JSON.stringify({ lecturerId: null, reason: 'Thu go giua buoi dang mo' }),
      }),
    );
    expect(res.status).toBe(409);
  });

  it('Lich su: doi phan cong KHONG ghi de ten GV cua buoi da xac nhan', async () => {
    const { accessToken } = await login(ADMIN);

    // Lop 88 co buoi da CONFIRMED va khong co buoi nao dang mo.
    const truoc = db.sessions
      .filter((s) => s.classSectionId === CLASS_88_ID && s.status !== 'OPEN')
      .map((s) => ({ id: s.id, ten: s.lecturerName }));
    expect(truoc.length).toBeGreaterThan(0);

    const res = await api(
      `/class-sections/${CLASS_88_ID}/lecturer`,
      withToken(accessToken, {
        method: 'PUT',
        body: JSON.stringify({ lecturerId: 'u-gv-03', reason: 'Giang vien cu nghi thai san' }),
      }),
    );
    expect(res.status).toBe(200);

    // Phan cong doi, nhung buoi DA DIEN RA van ghi nguoi that su day hom do.
    for (const buoi of truoc) {
      expect(db.sessions.find((s) => s.id === buoi.id)!.lecturerName).toBe(buoi.ten);
    }
    expect(truoc[0]!.ten).not.toBe('Võ Thị Mỹ Duyên');
  });
});

/**
 * Mat khau tam + vo hieu phien cu. Ba rang buoc chot 22/09/2026.
 * Trong tam: CHAN O SERVER. Guard cua React chi la giao dien — nguoi co mat
 * khau tam mo DevTools goi thang API van phai bi tu choi (CLAUDE.md muc 6).
 */
describe('S-11 — reset mat khau va co mustChangePassword', () => {
  const GV_ID = 'u-gv-01';

  const reset = (token: string, userId: string, reason: string) =>
    api(`/users/${userId}/reset-password`, withToken(token, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }));

  const dangNhap = (email: string, password: string) =>
    api('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

  it('S-11: reset tra ve mat khau tam, va mat khau cu that bai', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await reset(accessToken, GV_ID, 'Giang vien bao quen mat khau');

    expect(res.status).toBe(200);
    const { temporaryPassword } = (await res.json()) as { temporaryPassword: string };
    expect(temporaryPassword).toHaveLength(12);

    expect((await dangNhap(GV_MAIN, '123456')).status).toBe(401);
    expect((await dangNhap(GV_MAIN, temporaryPassword)).status).toBe(200);
  });

  it('S-11: mat khau tam KHONG bao gio xuat hien lai o GET /users', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await reset(accessToken, GV_ID, 'Giang vien bao quen mat khau');
    const { temporaryPassword } = (await res.json()) as { temporaryPassword: string };

    const ds = await api('/users?pageSize=200', withToken(accessToken));
    expect(JSON.stringify(await ds.json())).not.toContain(temporaryPassword);
  });

  it('SERVER chan: dang nhap bang mat khau tam -> /lecturer/class-sections tra 403', async () => {
    const { accessToken: adminToken } = await login(ADMIN);
    const res = await reset(adminToken, GV_ID, 'Giang vien bao quen mat khau');
    const { temporaryPassword } = (await res.json()) as { temporaryPassword: string };

    const phien = await dangNhap(GV_MAIN, temporaryPassword);
    const { accessToken, user } = (await phien.json()) as {
      accessToken: string;
      user: { mustChangePassword: boolean };
    };
    expect(user.mustChangePassword).toBe(true);

    // Day la cho chan THAT. Guard cua router khong lien quan.
    const chan = await api('/lecturer/class-sections', withToken(accessToken));
    expect(chan.status).toBe(403);
    expect(((await chan.json()) as { code: string }).code).toBe('PASSWORD_CHANGE_REQUIRED');
  });

  it('SERVER chan: van di duoc 4 duong toi thieu de doi mat khau', async () => {
    const { accessToken: adminToken } = await login(ADMIN);
    const res = await reset(adminToken, GV_ID, 'Giang vien bao quen mat khau');
    const { temporaryPassword } = (await res.json()) as { temporaryPassword: string };
    const phien = await dangNhap(GV_MAIN, temporaryPassword);
    const { accessToken } = (await phien.json()) as { accessToken: string };

    expect((await api('/auth/me', withToken(accessToken))).status).toBe(200);
    expect((await api('/auth/refresh', { method: 'POST' })).status).toBe(200);

    const doi = await api('/auth/change-password', withToken(accessToken, {
      method: 'POST',
      body: JSON.stringify({ currentPassword: temporaryPassword, newPassword: 'matkhaumoi2026' }),
    }));
    expect(doi.status).toBe(204);
  });

  it('S-11: doi mat khau xong thi co duoc go, di lai binh thuong', async () => {
    const { accessToken: adminToken } = await login(ADMIN);
    const res = await reset(adminToken, GV_ID, 'Giang vien bao quen mat khau');
    const { temporaryPassword } = (await res.json()) as { temporaryPassword: string };

    const phien1 = await dangNhap(GV_MAIN, temporaryPassword);
    const { accessToken: token1 } = (await phien1.json()) as { accessToken: string };
    await api('/auth/change-password', withToken(token1, {
      method: 'POST',
      body: JSON.stringify({ currentPassword: temporaryPassword, newPassword: 'matkhaumoi2026' }),
    }));

    const phien2 = await dangNhap(GV_MAIN, 'matkhaumoi2026');
    const { accessToken: token2, user } = (await phien2.json()) as {
      accessToken: string;
      user: { mustChangePassword: boolean };
    };
    expect(user.mustChangePassword).toBe(false);
    expect((await api('/lecturer/class-sections', withToken(token2))).status).toBe(200);
  });

  it('S-11: reset VO HIEU phien dang mo cua nguoi bi reset (token_version)', async () => {
    // Giang vien dang lam viec o may van phong khoa.
    const { accessToken: tokenGV } = await login(GV_MAIN);
    expect((await api('/lecturer/class-sections', withToken(tokenGV))).status).toBe(200);

    /**
     * Refresh token cua CHINH giang vien do, phien ban 1.
     * Gui tuong minh qua header Cookie: lop mock chi co mot o nho refresh dung
     * chung, nen neu de mac dinh thi lan dang nhap cua Admin ngay sau day se ghi
     * de va test do nham nguoi.
     */
    const refreshCuaGV = { Cookie: 'dau_refresh=u-gv-01~1' };
    expect((await api('/auth/refresh', { method: 'POST', headers: refreshCuaGV })).status).toBe(200);

    // Admin cap lai mat khau cho giang vien do.
    const { accessToken: adminToken } = await login(ADMIN);
    await reset(adminToken, GV_ID, 'Nghi ngo tai khoan bi lo');

    // Phien tren may van phong chet ngay o access token...
    expect((await api('/lecturer/class-sections', withToken(tokenGV))).status).toBe(401);
    // ...va KHONG tu cuu duoc bang refresh token cu.
    expect((await api('/auth/refresh', { method: 'POST', headers: refreshCuaGV })).status).toBe(401);
  });

  it('S-11: reset KHONG dung cho chinh minh -> 422', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await reset(accessToken, 'u-admin-01', 'Thu tu cap lai cho minh');

    expect(res.status).toBe(422);
    expect(((await res.json()) as { code: string }).code).toBe('BUSINESS_RULE_VIOLATION');
  });

  it('S-11: reset THIEU ly do -> 400, mat khau khong doi', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await api(`/users/${GV_ID}/reset-password`, withToken(accessToken, {
      method: 'POST',
      body: JSON.stringify({}),
    }));
    expect(res.status).toBe(400);
    expect((await dangNhap(GV_MAIN, '123456')).status).toBe(200);
  });
});

/** RBAC 4.1 danh 📝 cho ca ba thao tac tai khoan, va ba ranh gioi "chinh minh". */
describe('S-11 — tao / khoa / doi vai tro', () => {
  it('S-11: tao tai khoan THIEU ly do -> 400, khong tao gi ca', async () => {
    const { accessToken } = await login(ADMIN);
    const truoc = db.users.length;

    const res = await api('/users', withToken(accessToken, {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Le Van Moi', email: 'moi@dau.edu.vn', role: 'LECTURER' }),
    }));

    expect(res.status).toBe(400);
    expect(((await res.json()) as { details?: Record<string, string> }).details?.reason).toBeTruthy();
    expect(db.users.length).toBe(truoc);
  });

  it('S-11: tao tai khoan kem ly do -> 201, ly do vao Audit Log', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await api('/users', withToken(accessToken, {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Lê Văn Mới',
        email: 'moi@dau.edu.vn',
        role: 'LECTURER',
        reason: 'Giang vien moi nhan cong tac tu thang 10',
      }),
    }));
    expect(res.status).toBe(201);

    const logs = await (await api('/audit-logs', withToken(accessToken))).json();
    const { items } = logs as { items: { action: string; reason: string | null }[] };
    expect(items.find((l) => l.action === 'USER_CREATE')?.reason).toBe(
      'Giang vien moi nhan cong tac tu thang 10',
    );
  });

  it('S-11: Admin KHONG tu khoa tai khoan cua chinh minh -> 422', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await api('/users/u-admin-01/lock', withToken(accessToken, {
      method: 'POST',
      body: JSON.stringify({ isActive: false, reason: 'Thu tu khoa chinh minh' }),
    }));

    expect(res.status).toBe(422);
    expect(findUserTest('u-admin-01').isActive).toBe(true);
  });

  it('S-11: Admin KHONG tu doi vai tro cua chinh minh -> 422', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await api('/users/u-admin-01', withToken(accessToken, {
      method: 'PATCH',
      body: JSON.stringify({ role: 'STUDENT' }),
    }));

    expect(res.status).toBe(422);
    expect(findUserTest('u-admin-01').role).toBe('ADMIN');
  });

  it('S-11: Admin VAN doi duoc ten cua chinh minh', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await api('/users/u-admin-01', withToken(accessToken, {
      method: 'PATCH',
      body: JSON.stringify({ fullName: 'Nguyễn Thị Quản Trị (đã đổi)' }),
    }));
    expect(res.status).toBe(200);
  });

  it('S-11: Admin khoa duoc tai khoan NGUOI KHAC', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await api('/users/u-gv-02/lock', withToken(accessToken, {
      method: 'POST',
      body: JSON.stringify({ isActive: false, reason: 'Giang vien nghi viec tu thang 10' }),
    }));
    expect(res.status).toBe(200);
    expect(findUserTest('u-gv-02').isActive).toBe(false);
  });
});

/** S-15 Ho so khuon mat. BR-13: man hinh CHI hien trang thai. */
describe('S-15 — ho so khuon mat', () => {
  it('BR-13: phan hoi KHONG chua anh, duong dan anh hay embedding', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await api('/face-profiles?pageSize=200', withToken(accessToken));
    expect(res.status).toBe(200);

    const tho = await res.text();
    for (const cam of ['imageUrl', 'photoUrl', 'avatar', 'thumbnail', 'embedding', 'vector']) {
      expect(tho).not.toContain(cam);
    }

    // Va parse qua chinh schema man hinh dung: truong la se bi loai o day.
    const { items } = JSON.parse(tho) as { items: unknown[] };
    expect(() => items.forEach((p) => faceProfileSchema.parse(p))).not.toThrow();
  });

  it('S-15: loc theo lop va theo trang thai', async () => {
    const { accessToken } = await login(ADMIN);

    const theoLop = await api(`/face-profiles?classSectionId=${CLASS_88_ID}&pageSize=200`, withToken(accessToken));
    const a = (await theoLop.json()) as { items: { studentId: string }[]; total: number };
    expect(a.total).toBeGreaterThan(0);

    const theoTrangThai = await api('/face-profiles?status=ACTIVE&pageSize=200', withToken(accessToken));
    const b = (await theoTrangThai.json()) as { items: { status: string }[] };
    expect(b.items.every((p) => p.status === 'ACTIVE')).toBe(true);
  });

  it('S-15: vo hieu hoa BAT BUOC ly do; thieu -> 400 va trang thai giu nguyen', async () => {
    const { accessToken } = await login(ADMIN);
    const hoSo = db.faceProfiles.find((p) => p.status === 'ACTIVE')!;

    const thieu = await api(`/face-profiles/${hoSo.studentId}/disable`, withToken(accessToken, {
      method: 'POST',
      body: JSON.stringify({}),
    }));
    expect(thieu.status).toBe(400);
    expect(db.faceProfiles.find((p) => p.studentId === hoSo.studentId)!.status).toBe('ACTIVE');

    const du = await api(`/face-profiles/${hoSo.studentId}/disable`, withToken(accessToken, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Anh dang ky khong dat chat luong' }),
    }));
    expect(du.status).toBe(200);
    expect(faceProfileSchema.parse(await du.json()).status).toBe('DISABLED');
  });

  it('S-15: xoa du lieu -> trang thai ve NOT_ENROLLED, mat luon dong y', async () => {
    const { accessToken } = await login(ADMIN);
    const hoSo = db.faceProfiles.find((p) => p.status === 'ACTIVE')!;

    const res = await api(`/face-profiles/${hoSo.studentId}`, withToken(accessToken, {
      method: 'DELETE',
      body: JSON.stringify({ reason: 'Sinh vien rut lai dong y theo yeu cau' }),
    }));

    expect(res.status).toBe(200);
    const sau = faceProfileSchema.parse(await res.json());
    expect(sau.status).toBe('NOT_ENROLLED');
    // BR-11: rut dong y -> xoa embedding -> khong the ACTIVE lai ma khong dang ky moi.
    expect(sau.hasConsent).toBe(false);
    expect(sau.version).toBe(0);
    expect(sau.verifiedByName).toBeNull();
  });

  it('RBAC 4.2: GIANG VIEN khong xoa duoc du lieu khuon mat -> 403', async () => {
    const { accessToken } = await login(GV_MAIN);
    const hoSo = db.faceProfiles.find((p) => p.status === 'ACTIVE')!;

    const res = await api(`/face-profiles/${hoSo.studentId}`, withToken(accessToken, {
      method: 'DELETE',
      body: JSON.stringify({ reason: 'Giang vien thu xoa du lieu' }),
    }));
    expect(res.status).toBe(403);
    expect(db.faceProfiles.find((p) => p.studentId === hoSo.studentId)!.status).toBe('ACTIVE');
  });
});

/** S-13 Import sinh vien. Trong tam: khong nhap mot phan, khong nhan doi du lieu. */
describe('S-13 — import sinh vien', () => {
  /** File .xlsx gia: lop mock khong doc noi dung, chi kiem duoi file va dung luong. */
  const fileGia = (ten = 'danh-sach.xlsx', bytes = 1024) =>
    new File([new Uint8Array(bytes)], ten, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

  const xemTruoc = async (token: string, classSectionId: string, file: File) => {
    const form = new FormData();
    form.append('classSectionId', classSectionId);
    form.append('file', file);
    return api('/imports/students/preview', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
  };

  const nhap = (token: string, previewToken: string) =>
    api('/imports/students/commit', withToken(token, {
      method: 'POST',
      body: JSON.stringify({ previewToken }),
    }));

  it('S-13: xem truoc tra du ba loai dong va ca ca ho ten lech', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await xemTruoc(accessToken, CLASS_40_ID, fileGia());

    expect(res.status).toBe(200);
    const ban = importPreviewResponseSchema.parse(await res.json());

    expect(ban.newCount).toBeGreaterThan(0);
    expect(ban.existingCount).toBeGreaterThan(0);
    expect(ban.errorCount).toBeGreaterThan(0);
    expect(ban.newCount + ban.existingCount + ban.errorCount).toBe(ban.totalRows);

    // Ca ho ten lech: co `existingFullName` va van la dong DA CO (khong phai LOI).
    const lech = ban.rows.find((r) => r.existingFullName !== null);
    expect(lech).toBeDefined();
    expect(lech!.kind).toBe('EXISTING');
  });

  it('S-13: chi nhan .xlsx -> file khac bi tu choi 400', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await xemTruoc(accessToken, CLASS_40_ID, fileGia('danh-sach.csv'));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { details?: Record<string, string> }).details?.file).toBeTruthy();
  });

  it('S-13: file qua 2 MB bi tu choi 400', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await xemTruoc(accessToken, CLASS_40_ID, fileGia('to.xlsx', 3 * 1024 * 1024));
    expect(res.status).toBe(400);
  });

  it('S-13: CON DONG LOI thi khong nhap gi ca -> 422, si so khong doi', async () => {
    const { accessToken } = await login(ADMIN);
    const truoc = db.enrollments.get(CLASS_40_ID)!.length;

    const ban = importPreviewResponseSchema.parse(
      await (await xemTruoc(accessToken, CLASS_40_ID, fileGia())).json(),
    );
    expect(ban.errorCount).toBeGreaterThan(0);

    const res = await nhap(accessToken, ban.previewToken);
    expect(res.status).toBe(422);
    // Khong nhap mot phan: si so phai y nguyen.
    expect(db.enrollments.get(CLASS_40_ID)!.length).toBe(truoc);
  });

  it('S-13: file sach -> nhap duoc, chi THEM, khong xoa ai', async () => {
    const { accessToken } = await login(ADMIN);
    const truoc = [...db.enrollments.get(CLASS_40_ID)!];

    const ban = importPreviewResponseSchema.parse(
      await (await xemTruoc(accessToken, CLASS_40_ID, fileGia())).json(),
    );
    // Bo cac dong loi khoi ban xem truoc de mo phong file da duoc sua.
    const luu = db.importPreviews.get(ban.previewToken)!;
    luu.rows = luu.rows.filter((r) => r.kind !== 'ERROR');

    const res = await nhap(accessToken, ban.previewToken);
    expect(res.status).toBe(200);
    const kq = importCommitResponseSchema.parse(await res.json());
    expect(kq.insertedCount).toBeGreaterThan(0);
    expect(kq.linkedCount).toBeGreaterThan(0);

    const sau = db.enrollments.get(CLASS_40_ID)!;
    // MOI sinh vien co truoc do van con trong lop.
    for (const id of truoc) expect(sau).toContain(id);
    expect(sau.length).toBe(kq.classStudentCount);
  });

  it('S-13: DA CO thi khong sua thong tin cu', async () => {
    const { accessToken } = await login(ADMIN);
    const ban = importPreviewResponseSchema.parse(
      await (await xemTruoc(accessToken, CLASS_40_ID, fileGia())).json(),
    );
    const lech = ban.rows.find((r) => r.existingFullName !== null)!;
    const tenCu = db.students.find((x) => x.studentCode === lech.studentCode)!.fullName;

    const luu = db.importPreviews.get(ban.previewToken)!;
    luu.rows = luu.rows.filter((r) => r.kind !== 'ERROR');
    await nhap(accessToken, ban.previewToken);

    // File ghi ten sai, he thong canh bao nhung KHONG ghi de.
    expect(db.students.find((x) => x.studentCode === lech.studentCode)!.fullName).toBe(tenCu);
  });

  it('S-13: bam xac nhan HAI LAN khong nhan doi du lieu -> lan hai 409', async () => {
    const { accessToken } = await login(ADMIN);
    const ban = importPreviewResponseSchema.parse(
      await (await xemTruoc(accessToken, CLASS_40_ID, fileGia())).json(),
    );
    const luu = db.importPreviews.get(ban.previewToken)!;
    luu.rows = luu.rows.filter((r) => r.kind !== 'ERROR');

    expect((await nhap(accessToken, ban.previewToken)).status).toBe(200);
    const siSo = db.enrollments.get(CLASS_40_ID)!.length;

    const lanHai = await nhap(accessToken, ban.previewToken);
    expect(lanHai.status).toBe(409);
    expect(db.enrollments.get(CLASS_40_ID)!.length).toBe(siSo);
  });

  it('S-13: ban xem truoc HET HAN -> 409', async () => {
    const { accessToken } = await login(ADMIN);
    const ban = importPreviewResponseSchema.parse(
      await (await xemTruoc(accessToken, CLASS_40_ID, fileGia())).json(),
    );
    const luu = db.importPreviews.get(ban.previewToken)!;
    luu.rows = luu.rows.filter((r) => r.kind !== 'ERROR');
    luu.expiresAt = Date.now() - 1000;

    expect((await nhap(accessToken, ban.previewToken)).status).toBe(409);
  });

  it('S-13: Audit Log ghi SO LUONG, KHONG ghi ten hay MSSV', async () => {
    const { accessToken } = await login(ADMIN);
    const ban = importPreviewResponseSchema.parse(
      await (await xemTruoc(accessToken, CLASS_40_ID, fileGia())).json(),
    );
    const luu = db.importPreviews.get(ban.previewToken)!;
    luu.rows = luu.rows.filter((r) => r.kind !== 'ERROR');
    const cacMssv = luu.rows.map((r) => r.studentCode!);
    const cacTen = luu.rows.map((r) => r.fullName!);

    await nhap(accessToken, ban.previewToken);

    const logs = await (await api('/audit-logs', withToken(accessToken))).json();
    const { items } = logs as { items: { action: string; targetLabel: string }[] };
    const dong = items.find((l) => l.action === 'STUDENT_IMPORT')!;

    expect(dong.targetLabel).toContain('tổng');
    // Log la noi nhieu nguoi doc duoc va giu lau — khong nhet danh sach lop vao.
    for (const x of [...cacMssv, ...cacTen]) expect(dong.targetLabel).not.toContain(x);
  });

  it('RBAC: GIANG VIEN khong import duoc -> 403', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await xemTruoc(accessToken, CLASS_40_ID, fileGia());
    expect(res.status).toBe(403);
  });
});

/**
 * Tai khoan sinh vien tao tu import. Chot huong 2: mat khau ban dau = MSSV,
 * kem `mustChangePassword`. Cua so rui ro chi keo dai toi lan dang nhap dau —
 * chuoi test nay canh dung dieu do.
 */
describe('S-13 → S-02 — tai khoan tao tu import', () => {
  const fileGia = () =>
    new File([new Uint8Array(1024)], 'ds.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

  const nhapSach = async (token: string) => {
    const form = new FormData();
    form.append('classSectionId', CLASS_40_ID);
    form.append('file', fileGia());
    const ban = importPreviewResponseSchema.parse(
      await (
        await api('/imports/students/preview', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: form,
        })
      ).json(),
    );
    const luu = db.importPreviews.get(ban.previewToken)!;
    luu.rows = luu.rows.filter((r) => r.kind !== 'ERROR');
    const res = await api('/imports/students/commit', withToken(token, {
      method: 'POST',
      body: JSON.stringify({ previewToken: ban.previewToken }),
    }));
    return { ban, kq: importCommitResponseSchema.parse(await res.json()), rows: luu.rows };
  };

  it('S-13: SV loai MOI duoc tao tai khoan, mat khau ban dau = MSSV', async () => {
    const { accessToken } = await login(ADMIN);
    const { kq, rows } = await nhapSach(accessToken);

    expect(kq.accountCount).toBeGreaterThan(0);

    const moi = rows.find((r) => r.kind === 'NEW')!;
    const tk = db.users.find((u) => u.email === moi.email)!;
    expect(tk.role).toBe('STUDENT');
    expect(tk.mustChangePassword).toBe(true);

    // Dang nhap duoc bang chinh MSSV.
    const res = await api('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: moi.email, password: moi.studentCode }),
    });
    expect(res.status).toBe(200);
  });

  it('CHUOI DAY DU: import -> dang nhap bang MSSV -> bi ep doi -> API khac 403', async () => {
    const { accessToken: adminToken } = await login(ADMIN);
    const { rows } = await nhapSach(adminToken);
    const moi = rows.find((r) => r.kind === 'NEW')!;

    const phien = await api('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: moi.email, password: moi.studentCode }),
    });
    const { accessToken, user } = (await phien.json()) as {
      accessToken: string;
      user: { mustChangePassword: boolean };
    };

    // 1. Co ep doi mat khau bat len ngay tu phan hoi dang nhap.
    expect(user.mustChangePassword).toBe(true);

    // 2. Goi API khac bi chan O SERVER, khong phu thuoc guard cua React.
    const chan = await api('/me/attendance', withToken(accessToken));
    expect(chan.status).toBe(403);
    expect(((await chan.json()) as { code: string }).code).toBe('PASSWORD_CHANGE_REQUIRED');

    // 3. Doi mat khau xong thi di lai binh thuong.
    const doi = await api('/auth/change-password', withToken(accessToken, {
      method: 'POST',
      body: JSON.stringify({ currentPassword: moi.studentCode, newPassword: 'matkhaumoi2026' }),
    }));
    expect(doi.status).toBe(204);

    const lai = await api('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: moi.email, password: 'matkhaumoi2026' }),
    });
    const { accessToken: tokenMoi } = (await lai.json()) as { accessToken: string };
    expect((await api('/me/attendance', withToken(tokenMoi))).status).toBe(200);
  });

  it('S-13: SV DA CO va DA CO tai khoan thi KHONG tao trung', async () => {
    const { accessToken } = await login(ADMIN);
    const truoc = db.users.length;
    const { kq, rows } = await nhapSach(accessToken);

    const daCo = rows.filter((r) => r.kind === 'EXISTING');
    expect(daCo.length).toBeGreaterThan(0);
    // Sinh vien trong seed deu da co tai khoan -> chi tao cho dong MOI.
    expect(kq.accountCount).toBe(rows.filter((r) => r.kind === 'NEW').length);
    expect(db.users.length).toBe(truoc + kq.accountCount);
  });

  it('S-11: loc "chua doi mat khau lan dau" tra dung nhung tai khoan do', async () => {
    const { accessToken } = await login(ADMIN);
    await nhapSach(accessToken);

    const res = await api('/users?mustChangePassword=true&pageSize=200', withToken(accessToken));
    const { items } = (await res.json()) as { items: { mustChangePassword: boolean }[] };

    expect(items.length).toBeGreaterThan(0);
    expect(items.every((u) => u.mustChangePassword)).toBe(true);
  });

  it('S-13: Audit Log ghi CA so tai khoan, van khong ghi ten hay MSSV', async () => {
    const { accessToken } = await login(ADMIN);
    const { rows } = await nhapSach(accessToken);

    const logs = await (await api('/audit-logs', withToken(accessToken))).json();
    const { items } = logs as { items: { action: string; targetLabel: string }[] };
    const dong = items.find((l) => l.action === 'STUDENT_IMPORT')!;

    expect(dong.targetLabel).toContain('tài khoản');
    for (const r of rows) {
      expect(dong.targetLabel).not.toContain(r.studentCode!);
      expect(dong.targetLabel).not.toContain(r.fullName!);
    }
  });
});

/** S-16 Audit Log — chi doc, loc va phan trang o phia may chu. */
describe('S-16 — Audit Log', () => {
  it('S-16: loc theo vai tro, hanh dong va doi tuong', async () => {
    const { accessToken } = await login(ADMIN);

    const theoVaiTro = await api('/audit-logs?actorRole=LECTURER&pageSize=200', withToken(accessToken));
    const a = (await theoVaiTro.json()) as { items: { actorRole: string }[] };
    expect(a.items.length).toBeGreaterThan(0);
    expect(a.items.every((l) => l.actorRole === 'LECTURER')).toBe(true);

    const theoHanhDong = await api('/audit-logs?action=SESSION_CONFIRM&pageSize=200', withToken(accessToken));
    const b = (await theoHanhDong.json()) as { items: { action: string }[] };
    expect(b.items.every((l) => l.action === 'SESSION_CONFIRM')).toBe(true);

    const theoDoiTuong = await api('/audit-logs?targetType=FaceProfile&pageSize=200', withToken(accessToken));
    const c = (await theoDoiTuong.json()) as { items: { targetType: string }[] };
    expect(c.items.length).toBeGreaterThan(0);
    expect(c.items.every((l) => l.targetType === 'FaceProfile')).toBe(true);
  });

  it('S-16: phan trang o PHIA MAY CHU — trang 2 khac trang 1', async () => {
    const { accessToken } = await login(ADMIN);
    const t1 = await (await api('/audit-logs?page=1&pageSize=5', withToken(accessToken))).json();
    const t2 = await (await api('/audit-logs?page=2&pageSize=5', withToken(accessToken))).json();
    const a = t1 as { items: { id: string }[]; total: number; page: number };
    const b = t2 as { items: { id: string }[]; page: number };

    expect(a.items).toHaveLength(5);
    expect(a.page).toBe(1);
    expect(b.page).toBe(2);
    // Khong trung dong nao giua hai trang.
    const idTrang1 = new Set(a.items.map((l) => l.id));
    expect(b.items.some((l) => idTrang1.has(l.id))).toBe(false);
    expect(a.total).toBeGreaterThan(5);
  });

  it('S-16: moi dong khop schema, khong co TRUONG anh hay embedding', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await api('/audit-logs?pageSize=200', withToken(accessToken));
    const { items } = (await res.json()) as { items: Record<string, unknown>[] };

    /**
     * Kiem TEN TRUONG, khong quet chuoi tho.
     *
     * Quet chuoi tho bat nham: mot ly do do nguoi viet — "xoa embedding theo
     * BR-11" — la van xuoi hop le, khong phai du lieu sinh trac bi ro. Cai
     * phai chan la mot TRUONG ten `embedding` hay `imageUrl` trong phan hoi.
     */
    const CAM = ['imageUrl', 'photoUrl', 'avatar', 'thumbnail', 'embedding', 'vector'];
    for (const dong of items) {
      for (const ten of Object.keys(dong)) {
        expect(CAM.map((c) => c.toLowerCase())).not.toContain(ten.toLowerCase());
      }
    }

    expect(() => items.forEach((l) => auditLogSchema.parse(l))).not.toThrow();
  });

  it('S-16: lich su sua diem danh co gia tri CU -> MOI', async () => {
    const { accessToken } = await login(ADMIN);
    const doi = db.attendanceChanges[0]!;

    const res = await api(`/attendance/${doi.recordId}/changes`, withToken(accessToken));
    expect(res.status).toBe(200);

    const rows = (await res.json()) as { field: string; oldValue: string | null; newValue: string | null }[];
    expect(rows.length).toBeGreaterThan(0);
    // Doc log ma khong biet sua TU GI SANG GI thi khong dung lai duoc chuyen da xay ra.
    expect(rows[0]!.field).toBeTruthy();
    expect(rows[0]!.oldValue).not.toBe(rows[0]!.newValue);
  });

  it('S-16: targetId cua dong "sua diem danh" tro DUNG toi ban ghi co lich su', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await api('/audit-logs?action=ATTENDANCE_UPDATE&pageSize=50', withToken(accessToken));
    const { items } = (await res.json()) as { items: { targetId: string; targetType: string }[] };

    expect(items.length).toBeGreaterThan(0);

    /**
     * Man hinh S-16 bam vao dong nay roi goi `/attendance/{targetId}/changes`.
     * Neu `targetId` tro nham loai doi tuong thi Drawer nhan 404 — da tung bi
     * dung the: seed lay id SINH VIEN cho ca dong co targetType la ban ghi
     * diem danh.
     */
    for (const dong of items) {
      expect(dong.targetType).toBe('AttendanceRecord');
      const lichSu = await api(`/attendance/${dong.targetId}/changes`, withToken(accessToken));
      expect(lichSu.status).toBe(200);
      const rows = (await lichSu.json()) as unknown[];
      expect(rows.length).toBeGreaterThan(0);
    }
  });

  it('RBAC 4.4: GIANG VIEN khong xem duoc Audit Log -> 403', async () => {
    const { accessToken } = await login(GV_MAIN);
    expect((await api('/audit-logs', withToken(accessToken))).status).toBe(403);
  });

  it('S-16: khong co endpoint sua hay xoa nhat ky', async () => {
    const { accessToken } = await login(ADMIN);
    const mot = db.auditLogs[0]!;

    // Khong handler nao khop -> MSW tra loi "unhandled", nen day la 500 hoac
    // loi mang. Quan trong la KHONG phai 200/204.
    for (const method of ['PATCH', 'DELETE', 'PUT']) {
      const res = await api(`/audit-logs/${mot.id}`, withToken(accessToken, { method })).catch(
        () => null,
      );
      if (res) expect([200, 201, 204]).not.toContain(res.status);
    }
  });
});

/** S-10 Tong quan — mot lan goi, may chu da cong san (Phu luc A.7). */
describe('S-10 — GET /admin/overview', () => {
  it('S-10: tra ve so lieu khop schema va khop du lieu that', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await api('/admin/overview', withToken(accessToken));
    expect(res.status).toBe(200);

    const so = adminOverviewSchema.parse(await res.json());

    // So lieu phai khop du lieu goc, khong phai con so go tay.
    expect(so.classSectionCount).toBe(db.classSections.length);
    expect(so.studentCount).toBe(db.students.length);
    expect(so.faceProfileActiveCount).toBe(
      db.faceProfiles.filter((p) => p.status === 'ACTIVE').length,
    );
    expect(so.openSessionCount).toBe(db.sessions.filter((s) => s.status === 'OPEN').length);
  });

  it('NFR-01: ty le thu cong toan truong khop cong thuc, SV vang hoan toan khong vao mau so', async () => {
    const { accessToken } = await login(ADMIN);
    const so = adminOverviewSchema.parse(
      await (await api('/admin/overview', withToken(accessToken))).json(),
    );

    const idDaXacNhan = new Set(
      db.sessions.filter((s) => s.status === 'CONFIRMED').map((s) => s.id),
    );
    const thamGia = db.attendance.filter(
      (r) => idDaXacNhan.has(r.sessionId) && r.status === 'PRESENT',
    );
    const thuCong = thamGia.filter((r) => r.source === 'MANUAL');

    expect(so.totalStudentSessions).toBe(thamGia.length);
    expect(so.manualStudentSessions).toBe(thuCong.length);
    expect(so.manualRatePercent).toBeCloseTo((thuCong.length / thamGia.length) * 100, 1);

    // SV vang hoan toan KHONG vao mau so — mau so nho hon tong so ban ghi.
    const tatCaBanGhi = db.attendance.filter((r) => idDaXacNhan.has(r.sessionId)).length;
    expect(so.totalStudentSessions).toBeLessThan(tatCaBanGhi);
  });

  it('BR-09: dem sinh vien vuot nguong, dung phep so sanh nghiem ngat', async () => {
    const { accessToken } = await login(ADMIN);
    const so = adminOverviewSchema.parse(
      await (await api('/admin/overview', withToken(accessToken))).json(),
    );

    // Seed co SV 2100000081 vang DUNG 20,0% — voi `>` thi KHONG duoc dem.
    // Doi sang `>=` la con so nay tang len (xem TODO.md, BR-09 nhan [XM]).
    expect(so.overThresholdCount).toBeGreaterThan(0);

    const idDaXacNhan = new Set(
      db.sessions.filter((s) => s.status === 'CONFIRMED').map((s) => s.id),
    );
    let demNghiemNgat = 0;
    for (const cls of db.classSections) {
      if (!cls.totalPeriods) continue;
      for (const studentId of db.enrollments.get(cls.id) ?? []) {
        const tietVang = db.attendance
          .filter((r) => r.studentId === studentId && idDaXacNhan.has(r.sessionId))
          .reduce((t, r) => t + r.absentPeriods, 0);
        if ((tietVang / cls.totalPeriods) * 100 > cls.absenceThresholdPercent) demNghiemNgat += 1;
      }
    }
    expect(so.overThresholdCount).toBe(demNghiemNgat);
  });

  it('RBAC: GIANG VIEN khong xem duoc tong quan toan truong -> 403', async () => {
    const { accessToken } = await login(GV_MAIN);
    expect((await api('/admin/overview', withToken(accessToken))).status).toBe(403);
  });
});

/**
 * S-21 va S-22 — khoi Giang vien, buoc 8.
 *
 * CLAUDE.md muc 12: moi man hinh phai co it nhat mot test DI DUNG DUONG man hinh
 * di — tu endpoint danh sach, lay id TU PHAN HOI, roi goi endpoint chi tiet bang
 * chinh id do. Lay id thang tu `db` la bo qua dung doan co the sai: doan noi
 * giua hai bang (xem TEST-01 trong TODO.md).
 */
describe('S-21 — Chi tiet lop hoc phan', () => {
  it('S-21: di dung duong man hinh di — danh sach lop -> id -> ba endpoint chi tiet', async () => {
    const { accessToken } = await login(GV_MAIN);

    // Buoc 1: dung nguon ma man hinh dung, khong doc db.
    const dsRes = await api('/lecturer/class-sections', withToken(accessToken));
    expect(dsRes.status).toBe(200);
    const dsLop = z.array(classSectionSchema).parse(await dsRes.json());
    expect(dsLop.length).toBeGreaterThan(0);

    for (const lop of dsLop) {
      // Buoc 2: id den TU PHAN HOI o tren.
      const sv = await api(`/class-sections/${lop.id}/students?pageSize=200`, withToken(accessToken));
      expect(sv.status, `students cua ${lop.code}`).toBe(200);
      const trang = (await sv.json()) as { items: { id: string }[]; total: number };
      // Si so tren the lop phai khop so dong that su tra ve — neu lech thi bang
      // sinh vien va dong "Si so" tren dau trang noi hai chuyen khac nhau.
      expect(trang.total, `si so cua ${lop.code}`).toBe(lop.studentCount);

      const hs = await api(
        `/face-profiles?classSectionId=${lop.id}&pageSize=200`,
        withToken(accessToken),
      );
      expect(hs.status, `face-profiles cua ${lop.code}`).toBe(200);
      // Endpoint nay tra PHAN TRANG, khong phai mang tran — chinh cho da lam
      // tang api cua man hinh parse sai o lan viet dau.
      const hoSo = paginatedSchema(faceProfileSchema).parse(await hs.json()).items;

      // Man hinh ghep hai bang theo `studentId`. Moi ho so tra ve PHAI thuoc ve
      // mot sinh vien trong lop, neu khong thi cot trang thai gan nham nguoi.
      const idTrongLop = new Set(trang.items.map((x) => x.id));
      for (const p of hoSo) {
        expect(idTrongLop.has(p.studentId), `ho so ${p.studentCode} khong thuoc ${lop.code}`).toBe(true);
      }

      const buoi = await api(`/class-sections/${lop.id}/sessions`, withToken(accessToken));
      expect(buoi.status, `sessions cua ${lop.code}`).toBe(200);
      const dsBuoi = z.array(sessionSchema).parse(await buoi.json());
      for (const b of dsBuoi) {
        expect(b.classSectionId, 'buoi cua lop khac lot vao').toBe(lop.id);
      }
    }
  }, 60_000);

  it('A.10: lich su buoi sap xep MOI NHAT TRUOC', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api(`/class-sections/${CLASS_40_ID}/sessions`, withToken(accessToken));
    const rows = z.array(sessionSchema).parse(await res.json());

    expect(rows.length).toBeGreaterThan(1);
    for (let i = 1; i < rows.length; i += 1) {
      expect(rows[i - 1]!.openedAt >= rows[i]!.openedAt, 'thu tu khong giam dan').toBe(true);
    }
  });

  // cls-04 (CLASS_63_ID) thuoc GV_OTHER, khong phai GV_MAIN.
  it('RBAC 4.1: GV goi lich su buoi cua lop KHONG phu trach -> 403', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api(`/class-sections/${CLASS_63_ID}/sessions`, withToken(accessToken));
    expect(res.status).toBe(403);
  });

  it('RBAC 4.1: SINH VIEN khong goi duoc lich su buoi cua lop -> 403', async () => {
    const { accessToken } = await login(studentUsers[0]!.email);
    const res = await api(`/class-sections/${CLASS_40_ID}/sessions`, withToken(accessToken));
    expect(res.status).toBe(403);
  });

  /**
   * BR-13 — man hinh chi hien TRANG THAI ho so. Kiem theo TEN TRUONG chu khong
   * quet chuoi tho: chu "embedding" co the nam hop le trong mot ly do do nguoi
   * viet ra ("xoa embedding theo BR-11").
   */
  it('BR-13: ho so khuon mat cua lop khong co truong anh hay embedding', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api(
      `/face-profiles?classSectionId=${CLASS_40_ID}&pageSize=200`,
      withToken(accessToken),
    );
    const { items: rows } = (await res.json()) as { items: Record<string, unknown>[] };

    expect(rows.length).toBeGreaterThan(0);
    const CAM = ['imageUrl', 'photoUrl', 'imagePath', 'embedding', 'vector', 'descriptor'];
    for (const row of rows) {
      for (const truong of Object.keys(row)) {
        expect(CAM, `truong bi cam: ${truong}`).not.toContain(truong);
      }
    }
  });
});

describe('S-22 — Mo buoi diem danh', () => {
  /** Lop CLASS_88_ID chua co buoi OPEN nao trong seed. */
  const moBuoi = (token: string, body: Record<string, unknown>) =>
    api('/sessions', withToken(token, { method: 'POST', body: JSON.stringify(body) }));

  it('S-22: mo buoi thanh cong -> buoi moi nam dau danh sach cua chinh lop do', async () => {
    const { accessToken } = await login(GV_MAIN);

    const res = await moBuoi(accessToken, { classSectionId: CLASS_88_ID, periods: 4 });
    expect(res.status).toBe(201);
    const buoi = sessionSchema.parse(await res.json());

    expect(buoi.status).toBe('OPEN');
    expect(buoi.periods).toBe(4);
    // BR-25 — theo doi ra/vao mac dinh TAT.
    expect(buoi.presenceTrackingEnabled).toBe(false);
    expect(buoi.roomId).toBeNull();
    // Chup lai nguoi mo buoi, khong doc qua phan cong hien tai.
    expect(buoi.lecturerId).toBe('u-gv-01');

    // Di dung duong S-21 di: doc lai qua endpoint danh sach, khong qua db.
    const ds = await api(`/class-sections/${CLASS_88_ID}/sessions`, withToken(accessToken));
    const rows = z.array(sessionSchema).parse(await ds.json());
    expect(rows[0]!.id).toBe(buoi.id);

    // Moi sinh vien mot ban ghi rong, cho duoc diem danh (BR-05).
    const bangRes = await api(`/sessions/${buoi.id}/attendance`, withToken(accessToken));
    const bang = (await bangRes.json()) as { source: string | null }[];
    expect(bang).toHaveLength(buoi.stats.total);
    expect(bang.every((r) => r.source === null)).toBe(true);
  });

  it('BR-02: lop dang co buoi OPEN -> 409, va KHONG tao them buoi nao', async () => {
    const { accessToken } = await login(GV_MAIN);
    const truoc = db.sessions.length;

    const res = await moBuoi(accessToken, { classSectionId: CLASS_40_ID, periods: 3 });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe('CONFLICT');
    expect(db.sessions.length, 'da tao buoi du bi tu choi').toBe(truoc);
  });

  it('BR-01: GV mo buoi cho lop KHONG phu trach -> 403', async () => {
    const { accessToken } = await login(GV_OTHER);
    const res = await moBuoi(accessToken, { classSectionId: CLASS_88_ID, periods: 3 });
    expect(res.status).toBe(403);
  });

  it('BR-08: so tiet ngoai khoang 3-5 -> 400 kem loi gan dung o `periods`', async () => {
    const { accessToken } = await login(GV_MAIN);

    for (const periods of [0, 2, 6, 3.5]) {
      const res = await moBuoi(accessToken, { classSectionId: CLASS_88_ID, periods });
      expect(res.status, `periods = ${periods}`).toBe(400);
      const body = (await res.json()) as { details?: Record<string, string> };
      expect(body.details?.periods, `periods = ${periods}`).toBeTruthy();
    }
  });

  /**
   * A.11 — bat theo doi ra/vao ma phong chua cau hinh vach ao thi module ra/vao
   * khong co gi de chay. Chan tai day, luc mo buoi, thay vi de GV phat hien khi
   * buoi da chay va man hinh S-27 mo ra mot timeline rong.
   */
  it('A.11: bat theo doi ra/vao ma THIEU phong -> 400', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await moBuoi(accessToken, {
      classSectionId: CLASS_88_ID,
      periods: 3,
      presenceTrackingEnabled: true,
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { details?: Record<string, string> };
    expect(body.details?.roomId).toBeTruthy();
  });

  it('A.11: phong CHUA cau hinh vach ao -> 422, khong tao buoi', async () => {
    const { accessToken } = await login(GV_MAIN);
    const truoc = db.sessions.length;

    const res = await moBuoi(accessToken, {
      classSectionId: CLASS_88_ID,
      periods: 3,
      presenceTrackingEnabled: true,
      roomId: 'room-KHONG-CO-THAT',
    });
    expect(res.status).toBe(422);
    expect(((await res.json()) as { code: string }).code).toBe('BUSINESS_RULE_VIOLATION');
    expect(db.sessions.length).toBe(truoc);
  });

  it('A.11: phong DA cau hinh -> mo duoc, buoi giu dung roomId', async () => {
    const { accessToken } = await login(GV_MAIN);

    const res = await moBuoi(accessToken, {
      classSectionId: CLASS_88_ID,
      periods: 5,
      presenceTrackingEnabled: true,
      roomId: ROOM_PRESENCE_ID,
    });
    expect(res.status).toBe(201);
    const buoi = sessionSchema.parse(await res.json());
    expect(buoi.presenceTrackingEnabled).toBe(true);
    expect(buoi.roomId).toBe(ROOM_PRESENCE_ID);

    // Phong da co cau hinh that su — S-27 se co cai de ve.
    const cfg = await api(`/rooms/${buoi.roomId}/camera-config`, withToken(accessToken));
    expect(cfg.status).toBe(200);
  });

  it('S-22: tat theo doi ra/vao thi roomId gui kem cung bi BO', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await moBuoi(accessToken, {
      classSectionId: CLASS_88_ID,
      periods: 3,
      presenceTrackingEnabled: false,
      roomId: ROOM_PRESENCE_ID,
    });
    expect(res.status).toBe(201);
    const buoi = sessionSchema.parse(await res.json());
    // Luu mot phong khong he duoc dung la de danh mot cai bay cho nguoi doc sau.
    expect(buoi.roomId).toBeNull();
  });
});

/**
 * A.11 bo sung — bat/tat theo doi ra/vao GIUA BUOI.
 *
 * Can cu (file 02 muc 3.3): thoi luong co mat la tong cac khoang INSIDE, va he
 * thong chi duoc ghi nhan thu no thuc su quan sat duoc. Tinh nguoc la bia du lieu.
 */
describe('A.11 — bat/tat theo doi ra/vao giua buoi', () => {
  /** Mo mot buoi moi va diem danh thu cong vai sinh vien, tra ve id buoi. */
  async function moBuoiVaDiemDanh(token: string, soSinhVien: number) {
    const tao = await api(
      '/sessions',
      withToken(token, {
        method: 'POST',
        body: JSON.stringify({ classSectionId: CLASS_88_ID, periods: 3 }),
      }),
    );
    const buoi = sessionSchema.parse(await tao.json());

    // Lay danh sach qua endpoint ma man hinh dung, khong doc thang tu db.
    const bangRes = await api(`/sessions/${buoi.id}/attendance`, withToken(token));
    const bang = (await bangRes.json()) as { studentId: string }[];

    for (const dong of bang.slice(0, soSinhVien)) {
      const res = await api(
        `/sessions/${buoi.id}/attendance/manual`,
        withToken(token, {
          method: 'POST',
          body: JSON.stringify({
            studentId: dong.studentId,
            manualReason: MANUAL_REASON.MANUAL_CHOICE,
            reasonNote: 'Diem danh thu cong de dung du lieu cho test ra/vao.',
          }),
        }),
      );
      expect(res.status).toBe(200);
    }
    return { buoiId: buoi.id, daDiemDanh: bang.slice(0, soSinhVien).map((d) => d.studentId) };
  }

  const batTat = (token: string, buoiId: string, body: Record<string, unknown>) =>
    api(
      `/sessions/${buoiId}/presence-tracking`,
      withToken(token, { method: 'PATCH', body: JSON.stringify(body) }),
    );

  const khoangCua = (buoiId: string) => db.presenceIntervals.filter((k) => k.sessionId === buoiId);

  it('A.11: BAT giua buoi mo khoang moi tu THOI DIEM BAT, khong tinh nguoc ve dau buoi', async () => {
    const { accessToken } = await login(GV_MAIN);
    const { buoiId, daDiemDanh } = await moBuoiVaDiemDanh(accessToken, 3);

    const mocBat = Date.now();
    const res = await batTat(accessToken, buoiId, { enabled: true, roomId: ROOM_PRESENCE_ID });
    expect(res.status).toBe(200);
    const buoi = sessionSchema.parse(await res.json());
    expect(buoi.presenceTrackingEnabled).toBe(true);
    expect(buoi.roomId).toBe(ROOM_PRESENCE_ID);

    const khoang = khoangCua(buoiId);
    // Dung mot khoang cho moi SV DA duoc diem danh, khong hon.
    expect(khoang).toHaveLength(daDiemDanh.length);
    expect(new Set(khoang.map((k) => k.studentId))).toEqual(new Set(daDiemDanh));

    for (const k of khoang) {
      expect(k.endedAt, 'khoang vua mo phai con dang mo').toBeNull();
      expect(k.durationSeconds).toBeNull();
      expect(k.closedBy).toBeNull();
      /**
       * Day la phan quan trong nhat cua test: `startedAt` phai la thoi diem BAT,
       * khong phai `openedAt` cua buoi. Tinh nguoc ve dau buoi se lam moc nay
       * som hon `mocBat` vai giay (thoi gian chay cac buoc diem danh o tren).
       */
      expect(new Date(k.startedAt).getTime()).toBeGreaterThanOrEqual(mocBat - 1500);
    }
  }, 60_000);

  it('A.11: TAT giua buoi dong moi khoang dang mo NGAY, closedBy = TRACKING_OFF', async () => {
    const { accessToken } = await login(GV_MAIN);
    const { buoiId, daDiemDanh } = await moBuoiVaDiemDanh(accessToken, 2);

    await batTat(accessToken, buoiId, { enabled: true, roomId: ROOM_PRESENCE_ID });
    expect(khoangCua(buoiId).every((k) => k.endedAt === null)).toBe(true);

    const res = await batTat(accessToken, buoiId, { enabled: false });
    expect(res.status).toBe(200);
    const buoi = sessionSchema.parse(await res.json());
    expect(buoi.presenceTrackingEnabled).toBe(false);
    // Khong xoa roomId: cac khoang da ghi thuoc ve phong do.
    expect(buoi.roomId).toBe(ROOM_PRESENCE_ID);
    // Buoi VAN dang mo — day la ly do khong duoc ghi closedBy = SESSION_CLOSE.
    expect(buoi.status).toBe('OPEN');

    const khoang = khoangCua(buoiId);
    expect(khoang).toHaveLength(daDiemDanh.length);
    for (const k of khoang) {
      expect(k.endedAt, 'khoang bi treo sau khi tat theo doi').not.toBeNull();
      expect(k.closedBy).toBe('TRACKING_OFF');
      expect(k.durationSeconds).not.toBeNull();
      expect(k.durationSeconds!).toBeGreaterThanOrEqual(0);
    }
  }, 60_000);

  it('A.11: bat lai sau khi tat mo khoang MOI, khong hoi sinh khoang cu', async () => {
    const { accessToken } = await login(GV_MAIN);
    const { buoiId, daDiemDanh } = await moBuoiVaDiemDanh(accessToken, 2);

    await batTat(accessToken, buoiId, { enabled: true, roomId: ROOM_PRESENCE_ID });
    await batTat(accessToken, buoiId, { enabled: false });
    await batTat(accessToken, buoiId, { enabled: true });

    const khoang = khoangCua(buoiId);
    // Moi SV hai khoang: mot da dong (luot truoc), mot dang mo (luot nay).
    expect(khoang).toHaveLength(daDiemDanh.length * 2);
    expect(khoang.filter((k) => k.endedAt === null)).toHaveLength(daDiemDanh.length);
    expect(khoang.filter((k) => k.closedBy === 'TRACKING_OFF')).toHaveLength(daDiemDanh.length);
  }, 60_000);

  it('A.11: dong buoi dong not cac khoang con mo, closedBy = SESSION_CLOSE', async () => {
    const { accessToken } = await login(GV_MAIN);
    const { buoiId, daDiemDanh } = await moBuoiVaDiemDanh(accessToken, 2);

    await batTat(accessToken, buoiId, { enabled: true, roomId: ROOM_PRESENCE_ID });
    const dong = await api(`/sessions/${buoiId}/close`, withToken(accessToken, { method: 'POST' }));
    expect(dong.status).toBe(200);

    const khoang = khoangCua(buoiId);
    expect(khoang).toHaveLength(daDiemDanh.length);
    // File 02 muc 3.3 — khong con khoang nao treo sau khi buoi da dong.
    expect(khoang.filter((k) => k.endedAt === null)).toHaveLength(0);
    expect(khoang.every((k) => k.closedBy === 'SESSION_CLOSE')).toBe(true);
  }, 60_000);

  it('A.11: SV CHUA diem danh thi khong duoc mo khoang nao', async () => {
    const { accessToken } = await login(GV_MAIN);
    const { buoiId, daDiemDanh } = await moBuoiVaDiemDanh(accessToken, 2);

    const bang = (await (
      await api(`/sessions/${buoiId}/attendance`, withToken(accessToken))
    ).json()) as { studentId: string; source: string | null }[];
    const chuaDiemDanh = bang.filter((r) => r.source === null).map((r) => r.studentId);
    expect(chuaDiemDanh.length).toBeGreaterThan(0);

    await batTat(accessToken, buoiId, { enabled: true, roomId: ROOM_PRESENCE_ID });

    const coKhoang = new Set(khoangCua(buoiId).map((k) => k.studentId));
    expect(coKhoang.size).toBe(daDiemDanh.length);
    for (const id of chuaDiemDanh) {
      expect(coKhoang.has(id), `SV chua diem danh ${id} khong duoc co khoang`).toBe(false);
    }
  }, 60_000);

  it('A.11: bat giua buoi ma buoi khong co phong va khong gui kem -> 400', async () => {
    const { accessToken } = await login(GV_MAIN);
    const { buoiId } = await moBuoiVaDiemDanh(accessToken, 1);

    const res = await batTat(accessToken, buoiId, { enabled: true });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { details?: Record<string, string> }).details?.roomId).toBeTruthy();
    expect(khoangCua(buoiId)).toHaveLength(0);
  }, 60_000);

  it('A.11: bat giua buoi voi phong CHUA cau hinh -> 422, khong mo khoang nao', async () => {
    const { accessToken } = await login(GV_MAIN);
    const { buoiId } = await moBuoiVaDiemDanh(accessToken, 1);

    const res = await batTat(accessToken, buoiId, { enabled: true, roomId: 'room-KHONG-CO-THAT' });
    expect(res.status).toBe(422);
    expect(((await res.json()) as { code: string }).code).toBe('BUSINESS_RULE_VIOLATION');
    expect(khoangCua(buoiId)).toHaveLength(0);
  }, 60_000);
});

/**
 * S-29 — Dang ky khuon mat (UC-14, UC-18, BR-11, BR-14, BR-18, BR-20, RBAC 4.2).
 * Moi id sinh vien deu lay TU PHAN HOI cua endpoint danh sach, khong doc db
 * (CLAUDE.md muc 12).
 */
describe('S-29 — Dang ky khuon mat', () => {
  type HoSo = { studentId: string; studentCode: string; status: string; hasConsent: boolean; version: number };

  /** Duong man hinh di: lop cua minh -> ho so cua lop do. */
  async function hoSoCuaLop(token: string) {
    const lopRes = await api('/lecturer/class-sections', withToken(token));
    const cacLop = (await lopRes.json()) as { id: string }[];
    const tatCa: (HoSo & { classId: string })[] = [];
    for (const lop of cacLop) {
      const res = await api(`/face-profiles?classSectionId=${lop.id}&pageSize=200`, withToken(token));
      const { items } = paginatedSchema(faceProfileSchema).parse(await res.json());
      tatCa.push(...items.map((p) => ({ ...p, classId: lop.id })));
    }
    return tatCa;
  }

  const chup = (token: string, studentId: string) =>
    api(
      '/enrollment/capture',
      withToken(token, {
        method: 'POST',
        body: JSON.stringify({ studentId, imageBase64: 'data:image/jpeg;base64,/9j/fake' }),
      }),
    );

  const xacNhan = (token: string, studentId: string, identityVerified = true) =>
    api(
      '/enrollment/confirm',
      withToken(token, { method: 'POST', body: JSON.stringify({ studentId, identityVerified }) }),
    );

  it('S-29: di dung duong — lop -> ho so -> chup -> xac nhan -> ACTIVE', async () => {
    setEnrollmentScenario(ENROLLMENT_SCENARIO.PASS);
    const { accessToken } = await login(GV_MAIN);
    const sv = (await hoSoCuaLop(accessToken)).find((p) => p.status === 'NOT_ENROLLED' && p.hasConsent);
    expect(sv, 'seed can mot SV NOT_ENROLLED da dong y trong lop GV_MAIN').toBeTruthy();

    const c = await chup(accessToken, sv!.studentId);
    expect(c.status).toBe(200);
    const ketQua = enrollmentCaptureResponseSchema.parse(await c.json());
    expect(ketQua.quality).toBeGreaterThanOrEqual(0.65);

    // UC-14 buoc 5 — anh dat thi ho so sang PENDING, doc lai qua endpoint danh sach.
    const sauChup = (await hoSoCuaLop(accessToken)).find((p) => p.studentId === sv!.studentId)!;
    expect(sauChup.status).toBe('PENDING');

    const x = await xacNhan(accessToken, sv!.studentId);
    expect(x.status).toBe(200);
    const hoSo = faceProfileSchema.parse(await x.json());
    expect(hoSo.status).toBe('ACTIVE');
    expect(hoSo.verifiedByName).toBeTruthy();
  }, 60_000);

  it('BR-14: xac nhan khi CHUA chup lan nao -> 422, ho so khong doi', async () => {
    const { accessToken } = await login(GV_MAIN);
    const sv = (await hoSoCuaLop(accessToken)).find((p) => p.status === 'NOT_ENROLLED' && p.hasConsent)!;

    const res = await xacNhan(accessToken, sv.studentId);
    expect(res.status).toBe(422);
    expect(((await res.json()) as { message: string }).message).toContain('BR-14');

    const sau = (await hoSoCuaLop(accessToken)).find((p) => p.studentId === sv.studentId)!;
    expect(sau.status).toBe('NOT_ENROLLED');
  }, 60_000);

  it('BR-14: ho so PENDING co san trong seed van phai chup lai moi xac nhan duoc', async () => {
    const { accessToken } = await login(GV_MAIN);
    const sv = (await hoSoCuaLop(accessToken)).find((p) => p.status === 'PENDING' && p.hasConsent);
    expect(sv, 'seed can mot SV PENDING trong lop GV_MAIN').toBeTruthy();
    expect((await xacNhan(accessToken, sv!.studentId)).status).toBe(422);
  }, 60_000);

  it('UC-14: anh KHONG DAT -> khong sang PENDING, xac nhan bi tu choi', async () => {
    setEnrollmentScenario(ENROLLMENT_SCENARIO.LOW_QUALITY);
    const { accessToken } = await login(GV_MAIN);
    const sv = (await hoSoCuaLop(accessToken)).find((p) => p.status === 'NOT_ENROLLED' && p.hasConsent)!;

    const c = await chup(accessToken, sv.studentId);
    expect(c.status).toBe(200);
    expect(enrollmentCaptureResponseSchema.parse(await c.json()).quality).toBeLessThan(0.65);

    const sau = (await hoSoCuaLop(accessToken)).find((p) => p.studentId === sv.studentId)!;
    expect(sau.status).toBe('NOT_ENROLLED');
    expect((await xacNhan(accessToken, sv.studentId)).status).toBe(422);
  }, 60_000);

  it('BR-14: anh truot SAU mot anh dat -> xoa anh dat cu, khong xac nhan duoc nua', async () => {
    const { accessToken } = await login(GV_MAIN);
    const sv = (await hoSoCuaLop(accessToken)).find((p) => p.status === 'NOT_ENROLLED' && p.hasConsent)!;

    setEnrollmentScenario(ENROLLMENT_SCENARIO.PASS);
    await chup(accessToken, sv.studentId);
    setEnrollmentScenario(ENROLLMENT_SCENARIO.LOW_QUALITY);
    await chup(accessToken, sv.studentId);

    // Xac nhan phai gan voi lan chup GAN NHAT — nguoi truoc camera co the da doi.
    expect((await xacNhan(accessToken, sv.studentId)).status).toBe(422);
  }, 60_000);

  it('BR-11: SV chua dong y -> KHONG nhan anh (422), ho so khong doi', async () => {
    setEnrollmentScenario(ENROLLMENT_SCENARIO.PASS);
    const { accessToken } = await login(GV_MAIN);
    const sv = (await hoSoCuaLop(accessToken)).find((p) => !p.hasConsent);
    expect(sv, 'seed can mot SV chua dong y trong lop GV_MAIN').toBeTruthy();

    const res = await chup(accessToken, sv!.studentId);
    expect(res.status).toBe(422);
    expect(((await res.json()) as { message: string }).message).toContain('BR-11');

    const sau = (await hoSoCuaLop(accessToken)).find((p) => p.studentId === sv!.studentId)!;
    expect(sau.status).toBe(sv!.status);
  }, 60_000);

  it('BR-13: ho so DISABLED -> GV khong dang ky lai duoc (422)', async () => {
    setEnrollmentScenario(ENROLLMENT_SCENARIO.PASS);
    const { accessToken } = await login(GV_MAIN);
    const sv = (await hoSoCuaLop(accessToken)).find((p) => p.status === 'DISABLED');
    expect(sv, 'seed can mot SV DISABLED trong lop GV_MAIN').toBeTruthy();
    expect((await chup(accessToken, sv!.studentId)).status).toBe(422);
  }, 60_000);

  it('RBAC 4.2: GV chup/xac nhan SV lop KHONG phu trach -> 403', async () => {
    setEnrollmentScenario(ENROLLMENT_SCENARIO.PASS);
    /**
     * Trong seed, moi SV cua GV_OTHER deu cung hoc mot lop cua GV_MAIN, nen dao
     * vai: GV_OTHER thu dang ky mot SV CHI thuoc lop cua GV_MAIN. Ca hai danh
     * sach deu lay qua API cua chinh nguoi do, khong doc db.
     */
    const { accessToken: tokenKhac } = await login(GV_OTHER);
    const idCuaKhac = new Set((await hoSoCuaLop(tokenKhac)).map((p) => p.studentId));
    const { accessToken: tokenChinh } = await login(GV_MAIN);
    const svNgoaiPhamVi = (await hoSoCuaLop(tokenChinh)).find(
      (p) => !idCuaKhac.has(p.studentId) && p.hasConsent,
    );
    expect(svNgoaiPhamVi, 'can mot SV chi thuoc lop cua GV_MAIN').toBeTruthy();

    const { accessToken } = await login(GV_OTHER);
    expect((await chup(accessToken, svNgoaiPhamVi!.studentId)).status).toBe(403);
    expect((await xacNhan(accessToken, svNgoaiPhamVi!.studentId)).status).toBe(403);
  }, 60_000);

  it('BR-20: trung CUNG LOP — nguoi duoc neu ten THAT SU hoc cung lop', async () => {
    setEnrollmentScenario(ENROLLMENT_SCENARIO.DUPLICATE_SAME_CLASS);
    const { accessToken } = await login(GV_MAIN);
    const hoSo = await hoSoCuaLop(accessToken);
    const sv = hoSo.find((p) => p.status === 'NOT_ENROLLED' && p.hasConsent)!;

    const kq = enrollmentCaptureResponseSchema.parse(await (await chup(accessToken, sv.studentId)).json());
    const trung = kq.duplicateWarning!;
    expect(trung.sameClass).toBe(true);
    // Doi chieu voi danh sach lop cua chinh SV do, lay qua API.
    const cungLop = new Set(hoSo.filter((p) => p.classId === sv.classId).map((p) => p.studentCode));
    expect(cungLop.has(trung.studentCode!), `${trung.studentCode} khong hoc cung lop`).toBe(true);
    expect(trung.studentCode).not.toBe(sv.studentCode);
  }, 60_000);

  it('BR-20 + RBAC 4.2: trung LOP KHAC — khong lo MSSV, khong lo ho ten', async () => {
    setEnrollmentScenario(ENROLLMENT_SCENARIO.DUPLICATE_OTHER_CLASS);
    const { accessToken } = await login(GV_MAIN);
    const sv = (await hoSoCuaLop(accessToken)).find((p) => p.status === 'NOT_ENROLLED' && p.hasConsent)!;

    const kq = enrollmentCaptureResponseSchema.parse(await (await chup(accessToken, sv.studentId)).json());
    expect(kq.duplicateWarning!.sameClass).toBe(false);
    expect(kq.duplicateWarning!.studentCode).toBeNull();
    expect(kq.duplicateWarning!.fullName).toBeNull();
  }, 60_000);

  it('UC-18: dang ky LAI SV dang ACTIVE — ho so cu giu ACTIVE toi luc xac nhan, roi len version', async () => {
    setEnrollmentScenario(ENROLLMENT_SCENARIO.PASS);
    const { accessToken } = await login(GV_MAIN);
    const sv = (await hoSoCuaLop(accessToken)).find((p) => p.status === 'ACTIVE')!;

    await chup(accessToken, sv.studentId);
    // "Khong ghi de im lang" — chua xac nhan thi ho so cu van dung.
    const giua = (await hoSoCuaLop(accessToken)).find((p) => p.studentId === sv.studentId)!;
    expect(giua.status).toBe('ACTIVE');
    expect(giua.version).toBe(sv.version);

    const hoSo = faceProfileSchema.parse(await (await xacNhan(accessToken, sv.studentId)).json());
    expect(hoSo.status).toBe('ACTIVE');
    expect(hoSo.version).toBe(sv.version + 1);
  }, 60_000);

  it('BR-18: khong co endpoint nao nhan tep tai len cho ho so khuon mat', async () => {
    const { accessToken } = await login(GV_MAIN);
    for (const duong of ['/enrollment/upload', '/face-profiles/upload', '/enrollment/image']) {
      const res = await api(duong, withToken(accessToken, { method: 'POST', body: '{}' })).catch(() => null);
      if (res) expect([200, 201, 204], duong).not.toContain(res.status);
    }
  });
});

describe('S-25 — Dong & xac nhan buoi (UC-11, UC-12, BR-07, BR-08)', () => {
  type Rec = z.infer<typeof attendanceRecordSchema>;
  const docBang = async (token: string, sessionId: string): Promise<Rec[]> => {
    const res = await api(`/sessions/${sessionId}/attendance`, withToken(token));
    return z.array(attendanceRecordSchema).parse(await res.json());
  };
  const xacNhan = (token: string, sessionId: string, records: unknown[]) =>
    api(`/sessions/${sessionId}/confirm`, withToken(token, { method: 'POST', body: JSON.stringify({ records }) }));
  const sua = (token: string, recordId: string, body: Record<string, unknown>) =>
    api(`/attendance/${recordId}`, withToken(token, { method: 'PATCH', body: JSON.stringify(body) }));
  /** Du lieu dien san cua man hinh: vang -> du so tiet, co mat -> 0. */
  const dienSan = (bang: Rec[], periods: number) =>
    bang.map((r) => ({
      studentId: r.studentId,
      absentPeriods: r.status === 'ABSENT' ? periods : 0,
      excused: false,
    }));
  const soTiet = (sessionId: string) => db.sessions.find((s) => s.id === sessionId)!.periods;

  /**
   * CLAUDE.md muc 12 — di DUNG duong man hinh di: danh sach buoi cua lop -> id tu
   * phan hoi -> bang diem danh -> xac nhan bang chinh cac dong do -> sua mot ban
   * ghi lay id tu bang -> lich su bang chinh id do. Khong doc id nao tu `db`.
   */
  it('duong man hinh: S-21 -> S-25 xac nhan -> sua -> lich su', async () => {
    const { accessToken } = await login(GV_MAIN);

    const dsRes = await api(`/class-sections/${CLASS_88_ID}/sessions`, withToken(accessToken));
    const ds = z.array(sessionSchema).parse(await dsRes.json());
    const buoi = ds.find((s) => s.status === 'CLOSED');
    expect(buoi, 'lop 88 phai co mot buoi CLOSED de demo S-25').toBeDefined();

    const bang = await docBang(accessToken, buoi!.id);
    expect(bang.length).toBe(buoi!.stats.total);
    const vang = bang.find((r) => r.status === 'ABSENT');
    expect(vang, 'buoi demo phai co it nhat mot SV vang').toBeDefined();

    const res = await xacNhan(accessToken, buoi!.id, dienSan(bang, buoi!.periods));
    expect(res.status).toBe(200);
    expect(sessionSchema.parse(await res.json()).status).toBe('CONFIRMED');

    // Doc lai qua endpoint, khong qua db: so tiet vang da duoc ghi dung.
    const sau = await docBang(accessToken, buoi!.id);
    expect(sau.find((r) => r.id === vang!.id)!.absentPeriods).toBe(buoi!.periods);

    // Sua sau xac nhan: vang -> co mat, id lay tu bang vua doc.
    const suaRes = await sua(accessToken, vang!.id, {
      status: 'PRESENT',
      absentPeriods: 0,
      manualReason: MANUAL_REASON.CAMERA_ERROR,
      reason: 'Sinh viên có mặt, camera không nhận ra',
    });
    expect(suaRes.status).toBe(200);
    const moi = attendanceRecordSchema.parse(await suaRes.json());
    expect(moi.status).toBe('PRESENT');
    // Co mat ma khong co nguon la trai CLAUDE.md muc 8 -> thanh THU CONG, voi DUNG
    // nguyen nhan GV chon (A.14) — khong tu gan MANUAL_CHOICE.
    expect(moi.source).toBe('MANUAL');
    expect(moi.manualReason).toBe(MANUAL_REASON.CAMERA_ERROR);
    expect(moi.hasCorrections).toBe(true);

    const lsRes = await api(`/attendance/${moi.id}/changes`, withToken(accessToken));
    const ls = z.array(attendanceChangeSchema).parse(await lsRes.json());
    expect(ls.map((c) => c.field).sort()).toEqual(['absentPeriods', 'manualReason', 'source', 'status']);
    expect(ls.every((c) => c.faceCorrectionKind === null)).toBe(true);
    expect(ls.every((c) => c.reason === 'Sinh viên có mặt, camera không nhận ra')).toBe(true);
    expect(ls.find((c) => c.field === 'status')).toMatchObject({ oldValue: 'ABSENT', newValue: 'PRESENT' });
  });

  it('UC-11: gui THIEU mot SV -> 400, buoi van CLOSED', async () => {
    const { accessToken } = await login(GV_MAIN);
    const bang = await docBang(accessToken, SESSION_CLOSED_ID);
    const res = await xacNhan(accessToken, SESSION_CLOSED_ID, dienSan(bang, soTiet(SESSION_CLOSED_ID)).slice(1));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { message: string }).message).toMatch(/thiếu 1/);
    expect(db.sessions.find((s) => s.id === SESSION_CLOSED_ID)!.status).toBe('CLOSED');
  });

  it('UC-11: SV khong thuoc buoi, hoac mot SV hai dong -> 400', async () => {
    const { accessToken } = await login(GV_MAIN);
    const bang = await docBang(accessToken, SESSION_CLOSED_ID);
    const du = dienSan(bang, soTiet(SESSION_CLOSED_ID));

    const la = await xacNhan(accessToken, SESSION_CLOSED_ID, [
      ...du,
      { studentId: 'st-khong-co', absentPeriods: 0, excused: false },
    ]);
    expect(la.status).toBe(400);

    const trung = await xacNhan(accessToken, SESSION_CLOSED_ID, [...du, du[0]]);
    expect(trung.status).toBe(400);
  });

  it('BR-08: so tiet vang vuot so tiet cua buoi -> 422, KHONG ghi dong nao', async () => {
    const { accessToken } = await login(GV_MAIN);
    const bang = await docBang(accessToken, SESSION_CLOSED_ID);
    const periods = soTiet(SESSION_CLOSED_ID);
    const rows = dienSan(bang, periods);
    rows[rows.length - 1] = { ...rows[rows.length - 1]!, absentPeriods: periods + 1 };

    const res = await xacNhan(accessToken, SESSION_CLOSED_ID, rows);
    expect(res.status).toBe(422);
    const sau = await docBang(accessToken, SESSION_CLOSED_ID);
    expect(sau.map((r) => r.absentPeriods)).toEqual(bang.map((r) => r.absentPeriods));
  });

  it('chi xac nhan buoi CLOSED: OPEN -> 409, CONFIRMED -> 409', async () => {
    const { accessToken } = await login(GV_MAIN);
    const mo = await docBang(accessToken, SESSION_OPEN_ID);
    expect((await xacNhan(accessToken, SESSION_OPEN_ID, dienSan(mo, soTiet(SESSION_OPEN_ID)))).status).toBe(409);

    const bang = await docBang(accessToken, SESSION_CLOSED_ID);
    const rows = dienSan(bang, soTiet(SESSION_CLOSED_ID));
    expect((await xacNhan(accessToken, SESSION_CLOSED_ID, rows)).status).toBe(200);
    expect((await xacNhan(accessToken, SESSION_CLOSED_ID, rows)).status).toBe(409);
  });

  it('RBAC: GV khong phu trach -> 403 o xac nhan, sua va lich su', async () => {
    const chu = await login(GV_MAIN);
    const bang = await docBang(chu.accessToken, SESSION_CLOSED_ID);
    const { accessToken } = await login(GV_OTHER);

    const rows = dienSan(bang, soTiet(SESSION_CLOSED_ID));
    expect((await xacNhan(accessToken, SESSION_CLOSED_ID, rows)).status).toBe(403);
    expect((await sua(accessToken, bang[0]!.id, { excused: true, reason: 'Thử sửa lớp khác' })).status).toBe(403);
    expect((await api(`/attendance/${bang[0]!.id}/changes`, withToken(accessToken))).status).toBe(403);
  });

  it('Co mat -> Vang: GIU nguon cu (dau vet he thong da ghi roi GV sua lai)', async () => {
    const { accessToken } = await login(GV_MAIN);
    const bang = await docBang(accessToken, SESSION_CLOSED_ID);
    const mat = bang.find((r) => r.source === 'FACE');
    expect(mat).toBeDefined();

    const res = await sua(accessToken, mat!.id, {
      status: 'ABSENT',
      faceCorrectionKind: 'LEFT_AFTER_CHECKIN',
      reason: 'Rời lớp sau khi điểm danh, đối chiếu lại',
    });
    const moi = attendanceRecordSchema.parse(await res.json());
    expect(moi.status).toBe('ABSENT');
    expect(moi.source).toBe('FACE');
  });

  it('PATCH bi tu choi o absentPeriods thi status CUNG khong bi ghi', async () => {
    const { accessToken } = await login(GV_MAIN);
    const bang = await docBang(accessToken, SESSION_CLOSED_ID);
    const vang = bang.find((r) => r.status === 'ABSENT')!;

    const res = await sua(accessToken, vang.id, {
      status: 'PRESENT',
      absentPeriods: 99,
      manualReason: MANUAL_REASON.CAMERA_ERROR,
      reason: 'Sửa sai số tiết',
    });
    expect(res.status).toBe(422);
    const sau = (await docBang(accessToken, SESSION_CLOSED_ID)).find((r) => r.id === vang.id)!;
    expect(sau.status).toBe('ABSENT');
    expect(sau.source).toBeNull();
    const ls = await api(`/attendance/${vang.id}/changes`, withToken(accessToken));
    expect(await ls.json()).toEqual([]);
  });

  it('PATCH trang thai la -> 400', async () => {
    const { accessToken } = await login(GV_MAIN);
    const bang = await docBang(accessToken, SESSION_CLOSED_ID);
    const res = await sua(accessToken, bang[0]!.id, { status: 'LATE', reason: 'Trạng thái không có' });
    expect(res.status).toBe(400);
  });

  it('diem danh thu cong: CLOSED van duoc (SV den muon), CONFIRMED thi 409', async () => {
    const { accessToken } = await login(GV_MAIN);
    const bang = await docBang(accessToken, SESSION_CLOSED_ID);
    const vang = bang.filter((r) => r.status === 'ABSENT');
    expect(vang.length).toBeGreaterThanOrEqual(2);
    const thuCong = (studentId: string) =>
      api(
        `/sessions/${SESSION_CLOSED_ID}/attendance/manual`,
        withToken(accessToken, {
          method: 'POST',
          body: JSON.stringify({
            studentId,
            manualReason: MANUAL_REASON.MANUAL_CHOICE,
            reasonNote: 'Đến muộn sau khi kết thúc',
          }),
        }),
      );

    expect((await thuCong(vang[0]!.studentId)).status).toBe(200);

    const bang2 = await docBang(accessToken, SESSION_CLOSED_ID);
    expect((await xacNhan(accessToken, SESSION_CLOSED_ID, dienSan(bang2, soTiet(SESSION_CLOSED_ID)))).status).toBe(200);
    expect((await thuCong(vang[1]!.studentId)).status).toBe(409);
  });
});

describe('Phu luc A.14 — sua sau xac nhan: nguyen nhan thu cong va "Vi sao sua?"', () => {
  type Rec = z.infer<typeof attendanceRecordSchema>;
  const docBang = async (token: string, sessionId: string): Promise<Rec[]> => {
    const res = await api(`/sessions/${sessionId}/attendance`, withToken(token));
    return z.array(attendanceRecordSchema).parse(await res.json());
  };
  const sua = (token: string, recordId: string, body: Record<string, unknown>) =>
    api(`/attendance/${recordId}`, withToken(token, { method: 'PATCH', body: JSON.stringify(body) }));
  const lichSu = async (token: string, recordId: string) => {
    const res = await api(`/attendance/${recordId}/changes`, withToken(token));
    return z.array(attendanceChangeSchema).parse(await res.json());
  };
  const baoCao = async (token: string) => {
    const res = await api(`/reports/attendance?classSectionId=${CLASS_88_ID}`, withToken(token));
    return attendanceReportResponseSchema.parse(await res.json()).summary;
  };
  /** Buoi DA XAC NHAN cua lop 88, lay tu danh sach buoi — dung duong S-21 -> S-25. */
  const buoiDaXacNhan = async (token: string) => {
    const res = await api(`/class-sections/${CLASS_88_ID}/sessions`, withToken(token));
    const ds = z.array(sessionSchema).parse(await res.json());
    return ds.find((s) => s.status === 'CONFIRMED')!;
  };

  it('Vang -> Co mat, chua co nguon, THIEU nguyen nhan -> 400, ban ghi nguyen ven', async () => {
    const { accessToken } = await login(GV_MAIN);
    const bang = await docBang(accessToken, SESSION_CLOSED_ID);
    const vang = bang.find((r) => r.status === 'ABSENT' && r.source === null)!;

    const res = await sua(accessToken, vang.id, { status: 'PRESENT', reason: 'Có mặt, camera không nhận' });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { details: Record<string, string> }).details.manualReason).toBeTruthy();
    const sau = (await docBang(accessToken, SESSION_CLOSED_ID)).find((r) => r.id === vang.id)!;
    expect(sau.status).toBe('ABSENT');
    expect(sau.source).toBeNull();
    expect(await lichSu(accessToken, vang.id)).toEqual([]);
  });

  it('Co mat (FACE) -> Vang, THIEU "Vi sao sua?" -> 400', async () => {
    const { accessToken } = await login(GV_MAIN);
    const buoi = await buoiDaXacNhan(accessToken);
    const mat = (await docBang(accessToken, buoi.id)).find((r) => r.source === 'FACE' && r.status === 'PRESENT')!;

    const res = await sua(accessToken, mat.id, { status: 'ABSENT', reason: 'Sửa lại kết quả' });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { details: Record<string, string> }).details.faceCorrectionKind).toBeTruthy();
  });

  /**
   * Duong man hinh (muc 12): danh sach buoi -> bang -> id tu bang -> sua -> lich su
   * -> bao cao. "Nhan nham nguoi" la TRUONG RIENG tren dong status, va dem dung 1.
   */
  it('MISIDENTIFIED: luu tren dong status, faceFalseAcceptCount tang dung 1', async () => {
    const { accessToken } = await login(GV_MAIN);
    const truoc = await baoCao(accessToken);
    const buoi = await buoiDaXacNhan(accessToken);
    const mat = (await docBang(accessToken, buoi.id)).find((r) => r.source === 'FACE' && r.status === 'PRESENT')!;

    const res = await sua(accessToken, mat.id, {
      status: 'ABSENT',
      absentPeriods: buoi.periods,
      faceCorrectionKind: 'MISIDENTIFIED',
      reason: 'Hệ thống ghi nhận sinh viên khác, đối chiếu ảnh thẻ',
    });
    expect(res.status).toBe(200);
    // Giu nguon FACE — dau vet he thong da ghi roi GV sua lai.
    expect(attendanceRecordSchema.parse(await res.json()).source).toBe('FACE');

    const ls = await lichSu(accessToken, mat.id);
    const dongStatus = ls.find((c) => c.field === 'status')!;
    expect(dongStatus.faceCorrectionKind).toBe('MISIDENTIFIED');
    // Chi dong status mang loai sua — dong so tiet khong, de khong dem trung.
    expect(ls.filter((c) => c.faceCorrectionKind !== null)).toHaveLength(1);

    const sau = await baoCao(accessToken);
    expect(sau.faceFalseAcceptCount).toBe(truoc.faceFalseAcceptCount + 1);
  });

  it('Loai sua KHAC "nhan nham" khong vao faceFalseAcceptCount', async () => {
    const { accessToken } = await login(GV_MAIN);
    const truoc = await baoCao(accessToken);
    const buoi = await buoiDaXacNhan(accessToken);
    const mat = (await docBang(accessToken, buoi.id)).find((r) => r.source === 'FACE' && r.status === 'PRESENT')!;

    await sua(accessToken, mat.id, {
      status: 'ABSENT',
      faceCorrectionKind: 'LEFT_AFTER_CHECKIN',
      reason: 'Rời lớp sau tiết 1',
    });
    expect((await baoCao(accessToken)).faceFalseAcceptCount).toBe(truoc.faceFalseAcceptCount);
  });

  it('gui truong KHONG thuoc ca cua no -> 400 (khong de bia so FA)', async () => {
    const { accessToken } = await login(GV_MAIN);
    const buoi = await buoiDaXacNhan(accessToken);
    const bang = await docBang(accessToken, buoi.id);
    const mat = bang.find((r) => r.source === 'FACE' && r.status === 'PRESENT')!;
    const thuCong = bang.find((r) => r.source === 'MANUAL' && r.status === 'PRESENT')!;

    // "Vi sao sua" tren lan sua chi doi co phep.
    expect(
      (await sua(accessToken, mat.id, { excused: true, faceCorrectionKind: 'MISIDENTIFIED', reason: 'Thử bịa số' })).status,
    ).toBe(400);
    // "Vi sao sua" tren ban ghi THU CONG Co mat -> Vang.
    expect(
      (await sua(accessToken, thuCong.id, { status: 'ABSENT', faceCorrectionKind: 'MISIDENTIFIED', reason: 'Thử bịa số' }))
        .status,
    ).toBe(400);
    // Nguyen nhan thu cong tren ban ghi da co nguon.
    expect(
      (await sua(accessToken, mat.id, { absentPeriods: 1, manualReason: 'CAMERA_ERROR', reason: 'Đến muộn một tiết' })).status,
    ).toBe(400);
  });
});

describe('BR-29 — tong ket ra/vao tinh tu db, theo dung buoi', () => {
  it('hieu chinh mot su kien -> correctedEventCount cua SV do tang', async () => {
    const { accessToken } = await login(GV_MAIN);
    const doc = async () => {
      const res = await api(`/sessions/${SESSION_PRESENCE_ID}/presence`, withToken(accessToken));
      return sessionPresenceResponseSchema.parse(await res.json());
    };
    const truoc = await doc();
    const suKien = truoc.events.find((e) => e.studentId !== null && !e.corrected)!;
    const dem = (r: typeof truoc) => r.summary.find((s) => s.studentId === suKien.studentId)!.correctedEventCount;
    const demTruoc = dem(truoc);

    const res = await api(
      `/presence-events/${suKien.id}`,
      withToken(accessToken, {
        method: 'PATCH',
        // Phai THAT SU doi (A.17: sua khong doi gi -> 400).
        body: JSON.stringify({
          occurredAt: new Date(Date.parse(suKien.occurredAt) + 60_000).toISOString(),
          reason: 'Đối chiếu lại giờ vào',
        }),
      }),
    );
    expect(res.status).toBe(200);
    expect(dem(await doc())).toBe(demTruoc + 1);
    expect((await doc()).summary.every((s) => s.isEstimated)).toBe(true);
  });

  it('buoi khong co su kien ra/vao -> summary rong', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api(`/sessions/${SESSION_CLOSED_ID}/presence`, withToken(accessToken));
    expect(sessionPresenceResponseSchema.parse(await res.json()).summary).toEqual([]);
  });
});

describe('S-30 — GET/PUT /rooms/:roomId/camera-config (UC-20, Phu luc A.15)', () => {
  const doc = (token: string, roomId: string) => api(`/rooms/${roomId}/camera-config`, withToken(token));
  const ghi = (token: string, roomId: string, body: unknown) =>
    api(`/rooms/${roomId}/camera-config`, withToken(token, { method: 'PUT', body: JSON.stringify(body) }));
  const hopLe = {
    cameraSource: 'rtsp://192.168.1.60:8554/door',
    linePoints: [
      { x: 0.1, y: 0.6 },
      { x: 0.9, y: 0.55 },
    ],
    insideSide: 'BELOW',
    awayAlertMinutes: null,
  };

  /**
   * CLAUDE.md muc 12 — duong man hinh: buoi co theo doi ra/vao mang `roomId` trong
   * danh sach buoi cua lop -> lay dung roomId do -> doc cau hinh phong. Khong lay
   * roomId tu `db` hay hang so seed.
   */
  it('duong man hinh: danh sach buoi -> roomId tu phan hoi -> cau hinh phong', async () => {
    const { accessToken } = await login(GV_MAIN);
    const ds = await api(`/class-sections/${CLASS_40_ID}/sessions`, withToken(accessToken));
    const buoi = z.array(sessionSchema).parse(await ds.json()).find((s) => s.roomId !== null);
    expect(buoi, 'lop 40 phai co buoi bat ra/vao').toBeDefined();

    const res = await doc(accessToken, buoi!.roomId!);
    expect(res.status).toBe(200);
    const cfg = roomCameraConfigSchema.parse(await res.json());
    expect(cfg.roomId).toBe(buoi!.roomId);
  });

  it('phong chua co cau hinh -> 404 (trang thai RONG cua man hinh, khong phai loi)', async () => {
    const { accessToken } = await login(GV_MAIN);
    expect((await doc(accessToken, 'room-B101')).status).toBe(404);
  });

  it('A.11 + UC-20: tao cau hinh xong moi mo duoc buoi co ra/vao o phong do', async () => {
    const { accessToken } = await login(GV_MAIN);
    const moBuoi = () =>
      api(
        '/sessions',
        withToken(accessToken, {
          method: 'POST',
          body: JSON.stringify({ classSectionId: CLASS_88_ID, periods: 3, presenceTrackingEnabled: true, roomId: 'room-B101' }),
        }),
      );
    expect((await moBuoi()).status).toBe(422);

    const res = await ghi(accessToken, 'room-B101', hopLe);
    expect(res.status).toBe(200);
    const cfg = roomCameraConfigSchema.parse(await res.json());
    // createdBy do MAY CHU gan tu nguoi dang nhap, khong tu body.
    expect(cfg.createdBy).toBe(db.users.find((u) => u.email === GV_MAIN)!.fullName);
    expect((await doc(accessToken, 'room-B101')).status).toBe(200);
    expect((await moBuoi()).status).toBe(201);
  });

  it('body KHONG ghi de duoc createdBy hay roomId (.strict -> 400)', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await ghi(accessToken, 'room-B101', { ...hopLe, createdBy: 'Người khác', roomId: 'room-X' });
    expect(res.status).toBe(400);
    expect((await doc(accessToken, 'room-B101')).status).toBe(404);
  });

  it.each([
    ['vach qua ngan', { linePoints: [{ x: 0.5, y: 0.5 }, { x: 0.55, y: 0.5 }] }, 'linePoints', 'TOO_SHORT'],
    ['vach doc hon 45 do', { linePoints: [{ x: 0.5, y: 0.1 }, { x: 0.52, y: 0.9 }] }, 'linePoints', 'TOO_STEEP'],
    ['toa do ngoai 0..1', { linePoints: [{ x: -0.1, y: 0.5 }, { x: 0.9, y: 0.5 }] }, 'linePoints', null],
    ['thieu nguon camera', { cameraSource: '   ' }, 'cameraSource', null],
    ['phia trong la', { insideSide: 'LEFT' }, 'insideSide', null],
    ['canh bao 0 phut', { awayAlertMinutes: 0 }, 'awayAlertMinutes', null],
    ['canh bao le phut', { awayAlertMinutes: 2.5 }, 'awayAlertMinutes', null],
  ] as const)('%s -> 400 kem loi o `%s`', async (_ten, sai, truong, ma) => {
    const { accessToken } = await login(GV_MAIN);
    const res = await ghi(accessToken, 'room-B101', { ...hopLe, ...sai });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { details: Record<string, string> };
    expect(body.details[truong]).toBeTruthy();
    if (ma) expect(body.details[truong]).toBe(ma);
  });

  it('ghi de phong da co: giu roomId tu duong dan, ghi Audit Log', async () => {
    const { accessToken } = await login(GV_MAIN);
    const truoc = db.auditLogs.length;
    const res = await ghi(accessToken, ROOM_PRESENCE_ID, { ...hopLe, awayAlertMinutes: 20 });
    expect(res.status).toBe(200);
    const cfg = roomCameraConfigSchema.parse(await (await doc(accessToken, ROOM_PRESENCE_ID)).json());
    expect(cfg).toMatchObject({ roomId: ROOM_PRESENCE_ID, awayAlertMinutes: 20, insideSide: 'BELOW' });
    expect(db.auditLogs.length).toBe(truoc + 1);
  });

  it('GET /rooms: danh sach phong kem co da cau hinh — lay roomId TU DAY roi doc cau hinh', async () => {
    const { accessToken } = await login(GV_MAIN);
    const res = await api('/rooms', withToken(accessToken));
    const rooms = z.array(roomSchema).parse(await res.json());
    const coCauHinh = rooms.find((r) => r.hasCameraConfig)!;
    const chuaCo = rooms.find((r) => !r.hasCameraConfig)!;
    expect((await doc(accessToken, coCauHinh.roomId)).status).toBe(200);
    expect((await doc(accessToken, chuaCo.roomId)).status).toBe(404);

    // Luu cau hinh -> co trong danh sach chuyen sang true.
    await ghi(accessToken, chuaCo.roomId, hopLe);
    const sau = z.array(roomSchema).parse(await (await api('/rooms', withToken(accessToken))).json());
    expect(sau.find((r) => r.roomId === chuaCo.roomId)!.hasCameraConfig).toBe(true);
  });

  it('PUT phong khong co trong danh sach -> 404', async () => {
    const { accessToken } = await login(GV_MAIN);
    expect((await ghi(accessToken, 'room-khong-co', hopLe)).status).toBe(404);
  });

  it('A.15: phong dang duoc theo doi trong mot buoi OPEN -> 409, cau hinh giu nguyen', async () => {
    const { accessToken } = await login(GV_MAIN);
    const bat = await api(
      `/sessions/${SESSION_OPEN_ID}/presence-tracking`,
      withToken(accessToken, { method: 'PATCH', body: JSON.stringify({ enabled: true, roomId: ROOM_PRESENCE_ID }) }),
    );
    expect(bat.status).toBe(200);
    const truoc = roomCameraConfigSchema.parse(await (await doc(accessToken, ROOM_PRESENCE_ID)).json());

    const res = await ghi(accessToken, ROOM_PRESENCE_ID, hopLe);
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe('CONFLICT');
    const sau = roomCameraConfigSchema.parse(await (await doc(accessToken, ROOM_PRESENCE_ID)).json());
    expect(sau).toEqual(truoc);

    // Tat theo doi -> sua duoc.
    await api(
      `/sessions/${SESSION_OPEN_ID}/presence-tracking`,
      withToken(accessToken, { method: 'PATCH', body: JSON.stringify({ enabled: false }) }),
    );
    expect((await ghi(accessToken, ROOM_PRESENCE_ID, hopLe)).status).toBe(200);
  });

  it('RBAC: Admin doc duoc nhung KHONG ghi; Sinh vien khong doc', async () => {
    const admin = await login(ADMIN);
    expect((await doc(admin.accessToken, ROOM_PRESENCE_ID)).status).toBe(200);
    expect((await ghi(admin.accessToken, ROOM_PRESENCE_ID, hopLe)).status).toBe(403);
    const sv = await login(SV);
    expect((await doc(sv.accessToken, ROOM_PRESENCE_ID)).status).toBe(403);
  });
});

describe('S-40 — Trang chinh Sinh vien (Phu luc A.16)', () => {
  /** CLAUDE.md muc 12 — "Buoi gan day" -> id tu phan hoi -> chi tiet S-42. */
  it('duong man hinh: /me/attendance -> session.id tu phan hoi -> /me/sessions/:id', async () => {
    const { accessToken } = await login(SV);
    const ds = z.array(myAttendanceRowSchema).parse(await (await api('/me/attendance', withToken(accessToken))).json());
    expect(ds.length).toBeGreaterThan(0);
    const dong = ds[0]!;

    const res = await api(`/me/sessions/${dong.session.id}`, withToken(accessToken));
    expect(res.status).toBe(200);
    const ct = mySessionDetailSchema.parse(await res.json());
    expect(ct.record.id).toBe(dong.record.id);
    expect(ct.session.classSectionId).toBe(dong.session.classSectionId);
  });

  it('/me/class-sections khop DUNG dong cua SV trong bao cao GV (mot cong thuc)', async () => {
    const sv = await login(SV);
    const cacLop = z.array(myClassSummarySchema).parse(await (await api('/me/class-sections', withToken(sv.accessToken))).json());
    expect(cacLop.length).toBeGreaterThan(0);

    const admin = await login(ADMIN);
    for (const lop of cacLop) {
      const bc = attendanceReportResponseSchema.parse(
        await (await api(`/reports/attendance?classSectionId=${lop.classSectionId}`, withToken(admin.accessToken))).json(),
      );
      const dong = bc.rows.find((r) => r.studentId === studentIdOfUser.get(sv.user.id))!;
      expect(lop.absentPeriods).toBe(dong.absentPeriods);
      expect(lop.absencePercent).toBe(dong.absencePercent);
      expect(lop.exceedsThreshold).toBe(dong.exceedsThreshold);
    }
  });

  it('muc canh bao: vuot nguong -> OVER, tu 75% nguong -> NEAR', async () => {
    // SV 2100000081 vang dung 6/30 = 20,0% (bien cua BR-09, xem reports.ts).
    const { accessToken } = await login('sv.2100000081@dau.edu.vn');
    const cacLop = z.array(myClassSummarySchema).parse(await (await api('/me/class-sections', withToken(accessToken))).json());
    for (const l of cacLop) {
      const mong =
        l.absencePercent > l.absenceThresholdPercent ? 'OVER' : l.absencePercent >= l.absenceThresholdPercent * 0.75 ? 'NEAR' : 'SAFE';
      expect(l.absenceLevel, l.code).toBe(mong);
    }
  });

  it('RBAC 4.3: GV goi /me/class-sections -> 403; SV mo buoi KHONG co ban ghi cua minh -> 404', async () => {
    const gv = await login(GV_MAIN);
    expect((await api('/me/class-sections', withToken(gv.accessToken))).status).toBe(403);
    const { accessToken } = await login(SV);
    expect((await api('/me/sessions/ses-khong-co', withToken(accessToken))).status).toBe(404);
  });
});

describe('S-41 — Lich su diem danh Sinh vien', () => {
  /** CLAUDE.md muc 12 — o loc lay lop tu /me/class-sections, roi hoi lich su cua dung lop do. */
  it('duong man hinh: /me/class-sections -> id tu phan hoi -> /me/attendance?classSectionId', async () => {
    const { accessToken } = await login(SV);
    const cacLop = z.array(myClassSummarySchema).parse(await (await api('/me/class-sections', withToken(accessToken))).json());
    const tatCa = z.array(myAttendanceRowSchema).parse(await (await api('/me/attendance', withToken(accessToken))).json());

    let tong = 0;
    for (const lop of cacLop) {
      const res = await api(`/me/attendance?classSectionId=${lop.classSectionId}`, withToken(accessToken));
      const dong = z.array(myAttendanceRowSchema).parse(await res.json());
      expect(dong.every((d) => d.session.classSectionId === lop.classSectionId)).toBe(true);
      // So buoi da xac nhan o S-40 khop so dong CONFIRMED o S-41.
      expect(dong.filter((d) => d.session.status === 'CONFIRMED').length).toBe(lop.sessionsConfirmed);
      tong += dong.length;
    }
    expect(tong).toBe(tatCa.length);
  });

  it('chi buoi da ket thuc, va chi cua CHINH SV (khong buoi OPEN, khong ban ghi nguoi khac)', async () => {
    const { accessToken, user } = await login(SV);
    const dong = z.array(myAttendanceRowSchema).parse(await (await api('/me/attendance', withToken(accessToken))).json());
    expect(dong.every((d) => d.session.status !== 'OPEN')).toBe(true);
    expect(dong.every((d) => d.record.studentId === studentIdOfUser.get(user.id))).toBe(true);
  });
});

describe('S-42 — Chi tiet buoi Sinh vien (BR-29)', () => {
  /**
   * CLAUDE.md muc 12 — tu lich su S-41 lay id buoi, mo chi tiet; buoi bat ra/vao thi
   * so su kien hieu chinh SV thay phai KHOP voi tong ket GV thay cho dung SV do.
   */
  it('duong man hinh: /me/attendance -> id -> /me/sessions/:id; so hieu chinh khop GV', async () => {
    const sv = await login(SV);
    const ds = z.array(myAttendanceRowSchema).parse(await (await api('/me/attendance', withToken(sv.accessToken))).json());
    const gv = await login(GV_MAIN);

    let coRaVao = 0;
    for (const d of ds) {
      const ct = mySessionDetailSchema.parse(
        await (await api(`/me/sessions/${d.session.id}`, withToken(sv.accessToken))).json(),
      );
      expect(ct.isEstimated).toBe(true);
      if (!ct.session.presenceTrackingEnabled) continue;
      coRaVao += 1;
      const raVao = sessionPresenceResponseSchema.parse(
        await (await api(`/sessions/${d.session.id}/presence`, withToken(gv.accessToken))).json(),
      );
      const cuaGv = raVao.summary.find((s) => s.studentId === d.record.studentId);
      expect(ct.correctedEventCount).toBe(cuaGv?.correctedEventCount ?? 0);
    }
    expect(coRaVao, 'SV mau phai co it nhat mot buoi bat ra/vao').toBeGreaterThan(0);
  });

  it('SV KHONG mo duoc buoi cua lop minh khong hoc -> 404 (khong lo buoi ton tai)', async () => {
    const { accessToken } = await login(SV);
    const ds = z.array(myAttendanceRowSchema).parse(await (await api('/me/attendance', withToken(accessToken))).json());
    const cuaMinh = new Set(ds.map((d) => d.session.id));
    const khac = db.sessions.find((s) => !cuaMinh.has(s.id) && !db.attendance.some((r) => r.sessionId === s.id && r.studentId === 'st-001'));
    if (khac) expect((await api(`/me/sessions/${khac.id}`, withToken(accessToken))).status).toBe(404);
  });
});

describe('S-31 — Thong ke & bao cao Giang vien', () => {
  /** CLAUDE.md muc 12 — o chon lop lay tu /lecturer/class-sections, roi bao cao + xuat file cua dung lop. */
  it('duong man hinh: lop phu trach -> id tu phan hoi -> bao cao + xuat file cung lop', async () => {
    const { accessToken } = await login(GV_MAIN);
    const cacLop = z.array(classSectionSchema).parse(await (await api('/lecturer/class-sections', withToken(accessToken))).json());
    expect(cacLop.length).toBeGreaterThan(0);

    for (const lop of cacLop) {
      const res = await api(`/reports/attendance?classSectionId=${lop.id}`, withToken(accessToken));
      expect(res.status).toBe(200);
      const bc = attendanceReportResponseSchema.parse(await res.json());
      expect(bc.summary.classSectionCode).toBe(lop.code);
      expect(bc.rows).toHaveLength(lop.studentCount);

      const xuat = await api(`/reports/attendance/export?classSectionId=${lop.id}`, withToken(accessToken));
      expect(xuat.status).toBe(200);
      // Moi dong du lieu (tru tieu de) la mot SV cua lop.
      const dong = (await xuat.text()).trim().split('\n').slice(1);
      expect(dong).toHaveLength(lop.studentCount);
    }
  });

  it('RBAC: GV xem bao cao lop KHONG phu trach -> 403; SV -> 403', async () => {
    const khac = await login(GV_OTHER);
    expect((await api(`/reports/attendance?classSectionId=${CLASS_88_ID}`, withToken(khac.accessToken))).status).toBe(403);
    expect((await api(`/reports/attendance/export?classSectionId=${CLASS_88_ID}`, withToken(khac.accessToken))).status).toBe(403);
    const sv = await login(SV);
    expect((await api(`/reports/attendance?classSectionId=${CLASS_88_ID}`, withToken(sv.accessToken))).status).toBe(403);
  });
});

describe('S-27 — Timeline ra/vao (UC-22, UC-23, Phu luc A.17)', () => {
  const doc = async (token: string, sessionId: string) =>
    sessionPresenceResponseSchema.parse(await (await api(`/sessions/${sessionId}/presence`, withToken(token))).json());
  const suaSk = (token: string, id: string, body: Record<string, unknown>) =>
    api(`/presence-events/${id}`, withToken(token, { method: 'PATCH', body: JSON.stringify(body) }));

  /**
   * CLAUDE.md muc 12 — danh sach buoi cua lop -> buoi bat ra/vao -> timeline -> id su
   * kien tu phan hoi -> sua -> timeline doc lai: khoang tinh lai, so hieu chinh tang.
   */
  it('duong man hinh: buoi -> timeline -> sua su kien -> khoang va tong ket tinh lai', async () => {
    const { accessToken } = await login(GV_MAIN);
    const ds = z.array(sessionSchema).parse(await (await api(`/class-sections/${CLASS_40_ID}/sessions`, withToken(accessToken))).json());
    const buoi = ds.find((s) => s.presenceTrackingEnabled)!;
    const truoc = await doc(accessToken, buoi.id);

    // Lay mot su kien EXIT co dinh danh, doi thanh muon hon 10 phut -> khoang truoc do dai them ~10 phut.
    const ra = truoc.events.find((e) => e.eventType === 'EXIT' && e.studentId !== null && !e.corrected)!;
    const phutTruoc = truoc.summary.find((s) => s.studentId === ra.studentId)!;
    const muonHon = new Date(Date.parse(ra.occurredAt) + 10 * 60_000).toISOString();
    const res = await suaSk(accessToken, ra.id, { occurredAt: muonHon, reason: 'Đối chiếu camera, ra muộn hơn 10 phút' });
    expect(res.status).toBe(200);

    const sau = await doc(accessToken, buoi.id);
    const phutSau = sau.summary.find((s) => s.studentId === ra.studentId)!;
    expect(phutSau.correctedEventCount).toBe(phutTruoc.correctedEventCount + 1);
    expect(phutSau.presenceMinutes).toBe(phutTruoc.presenceMinutes + 10);
    expect(sau.events.find((e) => e.id === ra.id)).toMatchObject({ corrected: true, origin: 'MANUAL' });

    const ls = z.array(presenceEventChangeSchema).parse(await (await api(`/presence-events/${ra.id}/changes`, withToken(accessToken))).json());
    expect(ls.map((c) => c.field)).toEqual(['occurredAt']);
  });

  it('A.17: sua ca loai va gio -> HAI dong lich su', async () => {
    const { accessToken } = await login(GV_MAIN);
    const truoc = await doc(accessToken, SESSION_PRESENCE_ID);
    const ev = truoc.events.find((e) => !e.corrected)!;
    const res = await suaSk(accessToken, ev.id, {
      eventType: ev.eventType === 'ENTER' ? 'EXIT' : 'ENTER',
      occurredAt: new Date(Date.parse(ev.occurredAt) + 60_000).toISOString(),
      reason: 'Sửa cả loại và giờ',
    });
    expect(res.status).toBe(200);
    const ls = z.array(presenceEventChangeSchema).parse(await (await api(`/presence-events/${ev.id}/changes`, withToken(accessToken))).json());
    expect(ls.map((c) => c.field).sort()).toEqual(['eventType', 'occurredAt']);
  });

  it.each([
    ['gio ngoai buoi', { occurredAt: '2020-01-01T00:00:00+00:00' }, 'occurredAt'],
    ['loai la', { eventType: 'LEFT' }, 'eventType'],
    ['gan lai sinh vien', { studentId: 'st-002' }, 'studentId'],
  ] as const)('A.17: %s -> 400, su kien nguyen ven', async (_ten, sai, truong) => {
    const { accessToken } = await login(GV_MAIN);
    const ev = (await doc(accessToken, SESSION_PRESENCE_ID)).events[0]!;
    const res = await suaSk(accessToken, ev.id, { ...sai, reason: 'Thử dữ liệu sai' });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { details: Record<string, string> }).details[truong]).toBeTruthy();
    expect((await doc(accessToken, SESSION_PRESENCE_ID)).events[0]).toEqual(ev);
  });

  it('RBAC: GV khong phu trach -> 403 o timeline va o sua su kien', async () => {
    const chu = await login(GV_MAIN);
    const ev = (await doc(chu.accessToken, SESSION_PRESENCE_ID)).events[0]!;
    const { accessToken } = await login(GV_OTHER);
    expect((await api(`/sessions/${SESSION_PRESENCE_ID}/presence`, withToken(accessToken))).status).toBe(403);
    expect((await suaSk(accessToken, ev.id, { eventType: 'ENTER', reason: 'Thử lớp khác' })).status).toBe(403);
  });
});
