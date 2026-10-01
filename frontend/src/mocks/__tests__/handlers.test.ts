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
  paginatedSchema,
  myAttendanceRowSchema,
  myClassSummarySchema,
  mySessionDetailSchema,
  recognizeResponseSchema,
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
  SESSION_OPEN_ID,
  SESSION_CLOSED_ID,
  SESSION_MANUAL_HIGH_ID,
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
  const body = (await res.json()) as { accessToken: string; user: { id: string; roles: string[] } };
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
    // Vai tro cong don (docs/04 muc 1): nguoi quan ly su kien CUNG la nguoi tham gia.
    expect((await login(ADMIN)).user.roles).toEqual(['ADMIN']);
    expect((await login(GV_MAIN)).user.roles).toEqual(['PARTICIPANT', 'ORGANIZER']);
    expect((await login(SV)).user.roles).toEqual(['PARTICIPANT']);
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
        body: JSON.stringify({ classSectionId: CLASS_88_ID }),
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
      withToken(accessToken, { method: 'POST', body: JSON.stringify({ classSectionId: CLASS_88_ID }) }),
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
      withToken(accessToken, { method: 'POST', body: JSON.stringify({ classSectionId: CLASS_88_ID }) }),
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
      withToken(accessToken, { method: 'PATCH', body: JSON.stringify({ status: 'PRESENT' }) }),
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
        body: JSON.stringify({ classSectionId: 'cls-03' }),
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
    });

    expect(res.status).toBe(400);
    const body = (await res.json()) as { details?: Record<string, string> };
    expect(Object.keys(body.details ?? {}).sort()).toEqual(['code', 'credits', 'name']);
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
        }),
      }),
    );
    expect(res.status).toBe(200);
  });
});

/** S-14 Phan cong giang vien. RBAC danh 📝 — bat buoc ly do. */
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

  it('S-11: loc "chua doi mat khau lan dau" tra dung nhung tai khoan vua reset', async () => {
    const { accessToken } = await login(ADMIN);
    expect((await reset(accessToken, GV_ID, 'Giang vien bao quen mat khau')).status).toBe(200);

    const res = await api('/users?mustChangePassword=true&pageSize=200', withToken(accessToken));
    const { items } = (await res.json()) as { items: { id: string; mustChangePassword: boolean }[] };

    expect(items.map((u) => u.id)).toContain(GV_ID);
    expect(items.every((u) => u.mustChangePassword)).toBe(true);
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
      body: JSON.stringify({ fullName: 'Le Van Moi', email: 'moi@dau.edu.vn', roles: ['PARTICIPANT', 'ORGANIZER'] }),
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
        roles: ['PARTICIPANT', 'ORGANIZER'],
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
      body: JSON.stringify({ roles: ['PARTICIPANT'] }),
    }));

    expect(res.status).toBe(422);
    expect(findUserTest('u-admin-01').roles).toEqual(['ADMIN']);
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

describe('S-16 — Audit Log', () => {
  it('S-16: loc theo vai tro, hanh dong va doi tuong', async () => {
    const { accessToken } = await login(ADMIN);

    const theoVaiTro = await api('/audit-logs?actorRole=ORGANIZER&pageSize=200', withToken(accessToken));
    const a = (await theoVaiTro.json()) as { items: { actorRole: string }[] };
    expect(a.items.length).toBeGreaterThan(0);
    expect(a.items.every((l) => l.actorRole === 'ORGANIZER')).toBe(true);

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

    const res = await moBuoi(accessToken, { classSectionId: CLASS_88_ID });
    expect(res.status).toBe(201);
    const buoi = sessionSchema.parse(await res.json());

    expect(buoi.status).toBe('OPEN');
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

    const res = await moBuoi(accessToken, { classSectionId: CLASS_40_ID });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe('CONFLICT');
    expect(db.sessions.length, 'da tao buoi du bi tu choi').toBe(truoc);
  });

  it('BR-01: GV mo buoi cho lop KHONG phu trach -> 403', async () => {
    const { accessToken } = await login(GV_OTHER);
    const res = await moBuoi(accessToken, { classSectionId: CLASS_88_ID });
    expect(res.status).toBe(403);
  });

  /**
   * A.11 — bat theo doi ra/vao ma phong chua cau hinh vach ao thi module ra/vao
   * khong co gi de chay. Chan tai day, luc mo buoi, thay vi de GV phat hien khi
   * buoi da chay va man hinh S-27 mo ra mot timeline rong.
   */
});

/**
 * A.11 bo sung — bat/tat theo doi ra/vao GIUA BUOI.
 *
 * Can cu (file 02 muc 3.3): thoi luong co mat la tong cac khoang INSIDE, va he
 * thong chi duoc ghi nhan thu no thuc su quan sat duoc. Tinh nguoc la bia du lieu.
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
  const xacNhan = (token: string, sessionId: string) =>
    api(`/sessions/${sessionId}/confirm`, withToken(token, { method: 'POST' }));
  const sua = (token: string, recordId: string, body: Record<string, unknown>) =>
    api(`/attendance/${recordId}`, withToken(token, { method: 'PATCH', body: JSON.stringify(body) }));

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

    const res = await xacNhan(accessToken, buoi!.id);
    expect(res.status).toBe(200);
    expect(sessionSchema.parse(await res.json()).status).toBe('CONFIRMED');

    // Doc lai qua endpoint, khong qua db: xac nhan khong doi ket qua cua ai.
    const sau = await docBang(accessToken, buoi!.id);
    expect(sau.find((r) => r.id === vang!.id)!.status).toBe('ABSENT');

    // Sua sau xac nhan: vang -> co mat, id lay tu bang vua doc.
    const suaRes = await sua(accessToken, vang!.id, {
      status: 'PRESENT',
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
    expect(ls.map((c) => c.field).sort()).toEqual(['manualReason', 'source', 'status']);
    expect(ls.every((c) => c.faceCorrectionKind === null)).toBe(true);
    expect(ls.every((c) => c.reason === 'Sinh viên có mặt, camera không nhận ra')).toBe(true);
    expect(ls.find((c) => c.field === 'status')).toMatchObject({ oldValue: 'ABSENT', newValue: 'PRESENT' });
  });

  it('chi xac nhan buoi CLOSED: OPEN -> 409, CONFIRMED -> 409', async () => {
    const { accessToken } = await login(GV_MAIN);
    expect((await xacNhan(accessToken, SESSION_OPEN_ID)).status).toBe(409);
    expect((await xacNhan(accessToken, SESSION_CLOSED_ID)).status).toBe(200);
    expect((await xacNhan(accessToken, SESSION_CLOSED_ID)).status).toBe(409);
  });

  it('RBAC: GV khong phu trach -> 403 o xac nhan, sua va lich su', async () => {
    const chu = await login(GV_MAIN);
    const bang = await docBang(chu.accessToken, SESSION_CLOSED_ID);
    const { accessToken } = await login(GV_OTHER);

    expect((await xacNhan(accessToken, SESSION_CLOSED_ID)).status).toBe(403);
    expect((await sua(accessToken, bang[0]!.id, { status: 'PRESENT', reason: 'Thử sửa lớp khác' })).status).toBe(403);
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

    expect((await xacNhan(accessToken, SESSION_CLOSED_ID)).status).toBe(200);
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

    // "Vi sao sua" tren lan sua khong doi trang thai.
    expect(
      (await sua(accessToken, mat.id, { status: 'PRESENT', faceCorrectionKind: 'MISIDENTIFIED', reason: 'Thử bịa số' })).status,
    ).toBe(400);
    // "Vi sao sua" tren ban ghi THU CONG Co mat -> Vang.
    expect(
      (await sua(accessToken, thuCong.id, { status: 'ABSENT', faceCorrectionKind: 'MISIDENTIFIED', reason: 'Thử bịa số' }))
        .status,
    ).toBe(400);
    // Nguyen nhan thu cong tren ban ghi da co nguon.
    expect(
      (await sua(accessToken, mat.id, { status: 'PRESENT', manualReason: 'CAMERA_ERROR', reason: 'Đến muộn một tiết' })).status,
    ).toBe(400);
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
      expect(lop.sessionsConfirmed).toBe(dong.sessionsTotal);
      expect(lop.presentCount).toBe(dong.presentCount);
      expect(lop.absentCount).toBe(dong.absentCount);
    }
  });

  it('Vai tro cong don: nguoi quan ly goi /me/class-sections -> 200 rong; SV mo buoi KHONG co ban ghi cua minh -> 404', async () => {
    const gv = await login(GV_MAIN);
    // Nguoi quan ly su kien cung la nguoi tham gia — khong bi chan, chi chua co lop nao cua chinh minh.
    const cuaGv = await api('/me/class-sections', withToken(gv.accessToken));
    expect(cuaGv.status).toBe(200);
    expect(await cuaGv.json()).toEqual([]);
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

describe('S-42 — Chi tiet buoi Sinh vien', () => {
  /** CLAUDE.md muc 12 — tu lich su S-41 lay id buoi, mo chi tiet bang chinh id do. */
  it('duong man hinh: /me/attendance -> id -> /me/sessions/:id; dung ban ghi cua minh', async () => {
    const sv = await login(SV);
    const ds = z.array(myAttendanceRowSchema).parse(await (await api('/me/attendance', withToken(sv.accessToken))).json());
    expect(ds.length).toBeGreaterThan(0);
    for (const d of ds) {
      const ct = mySessionDetailSchema.parse(
        await (await api(`/me/sessions/${d.session.id}`, withToken(sv.accessToken))).json(),
      );
      expect(ct.session.id).toBe(d.session.id);
      expect(ct.record.id).toBe(d.record.id);
    }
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

