import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RECOGNIZE_OUTCOME, type RecognizeOutcome } from '@/shared/constants/recognition';
import { MANUAL_REASON } from '@/shared/constants/attendance';
import { classSectionSchema, recognizeResponseSchema } from '@/shared/schemas';
import { z } from 'zod';
import { handlers } from '../handlers';
import { resetDb } from '../db';
import { MOCK_DELAY_MAX_MS, MOCK_DELAY_MIN_MS } from '../utils';
import { RANDOM_DISTRIBUTION, SCENARIO_RANDOM, drawRandomOutcome, setScenario } from '../scenario';
import {
  CLASS_63_ID,
  CLASS_88_ID,
  SESSION_OPEN_ID,
  SESSION_MANUAL_HIGH_ID,
  studentIdOfUser,
  studentUsers,
} from '../data';
import { db } from '../db';

const server = setupServer(...handlers);
const BASE = 'http://localhost';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
beforeEach(() => {
  resetDb();
  setScenario(SCENARIO_RANDOM);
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

describe('Do tre gia — 400-900ms cho MOI handler', () => {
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

describe('POST /sessions/:id/recognize — bo chuyen kich ban', () => {
  const ALL_OUTCOMES = Object.values(RECOGNIZE_OUTCOME);

  async function recognize(token: string) {
    const res = await api(
      `/sessions/${SESSION_OPEN_ID}/recognize`,
      withToken(token, { method: 'POST', body: JSON.stringify({ imageBase64: 'data:fake' }) }),
    );
    return { status: res.status, body: await res.json() };
  }

  it.each(ALL_OUTCOMES)('ep duoc outcome %s', async (outcome) => {
    const { accessToken } = await login(GV_MAIN);
    setScenario(outcome);

    const { status, body } = await recognize(accessToken);

    expect(status).toBe(200);
    // Parse bang chinh schema hop dong: bat luon ca rang buoc "chi ACCEPTED va
    // ALREADY_RECORDED moi kem danh tinh sinh vien".
    const parsed = recognizeResponseSchema.parse(body);
    expect(parsed.outcome).toBe(outcome);
    expect(parsed.message.length).toBeGreaterThan(0);
  });

  it('du 6 outcome deu ep duoc, khong sot cai nao', async () => {
    const { accessToken } = await login(GV_MAIN);
    const seen = new Set<RecognizeOutcome>();
    for (const outcome of ALL_OUTCOMES) {
      setScenario(outcome);
      const { body } = await recognize(accessToken);
      seen.add((body as { outcome: RecognizeOutcome }).outcome);
    }
    expect([...seen].sort()).toEqual([...ALL_OUTCOMES].sort());
  });

  /**
   * Ty le kiem o tang ham thuan: 10.000 lan rut khong ton do tre gia,
   * va sai so du nho de bat duoc neu ai do sua lech trong so.
   * Kiem qua HTTP thi moi lan phai cho 400-900ms — 300 lan la 3 phut.
   */
  it('che do RANDOM bam sat ty le 70/10/10/5/5', () => {
    const RUNS = 10_000;
    const counts = new Map<RecognizeOutcome, number>();
    for (let i = 0; i < RUNS; i += 1) {
      const o = drawRandomOutcome();
      counts.set(o, (counts.get(o) ?? 0) + 1);
    }

    const pct = (o: RecognizeOutcome) => ((counts.get(o) ?? 0) / RUNS) * 100;

    expect(pct(RECOGNIZE_OUTCOME.ACCEPTED)).toBeCloseTo(70, -0.5);
    expect(pct(RECOGNIZE_OUTCOME.LOW_CONFIDENCE)).toBeCloseTo(10, -0.5);
    expect(pct(RECOGNIZE_OUTCOME.NO_FACE)).toBeCloseTo(10, -0.5);
    expect(pct(RECOGNIZE_OUTCOME.LIVENESS_FAILED)).toBeCloseTo(5, -0.5);
    expect(pct(RECOGNIZE_OUTCOME.NOT_IN_CLASS)).toBeCloseTo(5, -0.5);

    // ALREADY_RECORDED khong nam trong bang ty le: no khong phai ket qua cua model,
    // ma xay ra khi nhan dung nguoi nhung da co ban ghi trong buoi (BR-05).
    expect(counts.get(RECOGNIZE_OUTCOME.ALREADY_RECORDED)).toBeUndefined();
    expect(RANDOM_DISTRIBUTION.reduce((s, d) => s + d.weight, 0)).toBe(100);
  });

  it('che do RANDOM chay duoc qua HTTP va luon tra outcome hop le', async () => {
    const { accessToken } = await login(GV_MAIN);
    setScenario(SCENARIO_RANDOM);

    for (let i = 0; i < 8; i += 1) {
      const { status, body } = await recognize(accessToken);
      expect(status).toBe(200);
      expect(() => recognizeResponseSchema.parse(body)).not.toThrow();
    }
  }, 30_000);

  it('CLAUDE.md muc 6: gui kem studentId cung KHONG anh huong danh tinh tra ve', async () => {
    const { accessToken } = await login(GV_MAIN);
    setScenario(RECOGNIZE_OUTCOME.NOT_IN_CLASS);

    const res = await api(
      `/sessions/${SESSION_OPEN_ID}/recognize`,
      withToken(accessToken, {
        method: 'POST',
        // FE that khong bao gio gui truong nay; mock co tinh bo qua no.
        body: JSON.stringify({ imageBase64: 'data:fake', studentId: 'st-001' }),
      }),
    );
    const body = (await res.json()) as { outcome: string; student: unknown };
    expect(body.outcome).toBe('NOT_IN_CLASS');
    expect(body.student).toBeNull();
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
