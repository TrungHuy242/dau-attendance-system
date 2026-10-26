import axios, { type AxiosInstance } from 'axios';
import { HttpResponse, delay, http } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLE } from '@/shared/constants/roles';
import type { User } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { authHandlers } from '@/mocks/handlers/auth';
import { MOCK_PASSWORD } from '@/mocks/data';
import { resetDb } from '@/mocks/db';
import { attachAuthInterceptors, bootstrapSession } from '../authRefresh';

/**
 * Cho co che refresh + xep hang cho (docs/04 muc 6 — an toan phien dang nhap).
 *
 * Day la cho de sai nhat cua ca buoc 5: mot loi o day khong lam app hong ngay,
 * no chi lam goi refresh 5 lan thay vi 1, hoac de request treo vinh vien —
 * ca hai deu rat kho nhin thay bang mat khi bam thu tren trinh duyet.
 *
 * Test dung mot axios instance RIENG (baseURL tuyet doi, chay duoc o node) nhung
 * gan DUNG `attachAuthInterceptors` cua ban that, va mot bo handler rieng de dem
 * chinh xac so lan `/auth/refresh` duoc goi.
 */

const BASE = 'http://localhost/api';

const USER: User = {
  id: 'u-gv-01',
  fullName: 'Nguyễn Hữu Giảng',
  email: 'quanly.nguyen@dau.edu.vn',
  roles: [ROLE.PARTICIPANT, ROLE.ORGANIZER],
  organization: 'Khoa Kiến trúc',
  studentCode: null,
  emailVerified: true,
  isActive: true,
  mustChangePassword: false,
  hasPassword: true,
  isGuest: false,
  createdAt: '2026-09-01T08:00:00+07:00',
};

/** Bo dem: moi lan `/auth/refresh` duoc goi thi tang mot. */
let soLanGoiRefresh = 0;
/** Ket qua ma `/auth/refresh` se tra ve o lan goi tiep theo. */
let ketQuaRefresh: 'ok' | 'het-han' = 'ok';
/** Thu tu cac endpoint bi cham toi, de kiem chuoi goi. */
let nhatKyGoi: string[] = [];

const unauthorized = () =>
  HttpResponse.json(
    { code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.' },
    { status: 401 },
  );

const server = setupServer(
  /** Endpoint nghiep vu gia. Chi chap nhan access token con han (tien to `fresh.`). */
  http.get('*/api/probe/:n', async ({ request, params }) => {
    nhatKyGoi.push(`probe/${String(params.n)}`);
    const auth = request.headers.get('Authorization') ?? '';
    if (!auth.startsWith('Bearer fresh.')) return unauthorized();
    return HttpResponse.json({ n: Number(params.n), token: auth.slice('Bearer '.length) });
  }),

  http.post('*/api/auth/refresh', async () => {
    soLanGoiRefresh += 1;
    nhatKyGoi.push('auth/refresh');
    // Do tre that de cua so "3 request cung cho mot lan refresh" du rong.
    // Khong co do tre thi test van xanh ke ca khi ban single-flight bi hong.
    await delay(60);
    if (ketQuaRefresh === 'het-han') return unauthorized();
    return HttpResponse.json({ accessToken: `fresh.${soLanGoiRefresh}`, user: USER });
  }),

  http.post('*/api/auth/login', async () => {
    nhatKyGoi.push('auth/login');
    await delay(10);
    return unauthorized();
  }),
);

let client: AxiosInstance;

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
  // environment 'node' khong co localStorage; `hadSession()` can no de chay that.
  const kho = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => kho.get(k) ?? null,
    setItem: (k: string, v: string) => void kho.set(k, String(v)),
    removeItem: (k: string) => void kho.delete(k),
    clear: () => kho.clear(),
  });
});

afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

afterEach(() => server.resetHandlers());

beforeEach(() => {
  soLanGoiRefresh = 0;
  ketQuaRefresh = 'ok';
  nhatKyGoi = [];
  localStorage.clear();

  client = axios.create({ baseURL: BASE, withCredentials: true, timeout: 10_000 });
  attachAuthInterceptors(client);

  // Trang thai xuat phat: dang dang nhap, nhung access token DA HET HAN.
  useAuthStore.setState({ user: USER, accessToken: 'stale.0', isBootstrapping: false });
});

/** Bat loi "treo vinh vien": Promise khong bao gio settle thi test do chu khong treo theo. */
const TRAN_CHO_MS = 5_000;
function khongDuocTreo<T>(p: Promise<T>, nhan: string): Promise<T> {
  let hen: ReturnType<typeof setTimeout> | undefined;
  const canhBao = new Promise<never>((_, reject) => {
    hen = setTimeout(() => reject(new Error(`Treo qua ${TRAN_CHO_MS}ms: ${nhan}`)), TRAN_CHO_MS);
  });
  return Promise.race([p, canhBao]).finally(() => clearTimeout(hen));
}

/** Ba request nghiep vu bat dau CUNG MOT LUC — dung tinh huong mo tan 3 man hinh. */
const baRequestSongSong = () => [
  client.get<{ n: number; token: string }>('/probe/1'),
  client.get<{ n: number; token: string }>('/probe/2'),
  client.get<{ n: number; token: string }>('/probe/3'),
];

// ---------------------------------------------------------------------------

describe('Interceptor 401 — xep hang cho mot lan refresh', () => {
  it('REFRESH-01: 3 request song song cung 401 -> /auth/refresh chi duoc goi DUNG 1 lan', async () => {
    await khongDuocTreo(Promise.all(baRequestSongSong()), 'ba request song song');

    expect(soLanGoiRefresh).toBe(1);
    // Tran an toan: du logic co doi the nao cung khong duoc vuot 1.
    expect(soLanGoiRefresh).toBeLessThanOrEqual(1);
  });

  it('REFRESH-02: ca 3 request deu duoc phat lai va tra ve du lieu dung', async () => {
    const ketQua = await khongDuocTreo(
      Promise.all(baRequestSongSong()),
      'ba request song song',
    );

    expect(ketQua.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(ketQua.map((r) => r.data.n)).toEqual([1, 2, 3]);
    // Phat lai phai mang access token MOI, khong phai token cu da het han.
    expect(ketQua.map((r) => r.data.token)).toEqual(['fresh.1', 'fresh.1', 'fresh.1']);
    // Store da duoc cap nhat mot lan, khong bi ghi de 3 lan bang 3 token khac nhau.
    expect(useAuthStore.getState().accessToken).toBe('fresh.1');

    // Moi probe bi goi dung 2 lan: lan dau 401, lan sau phat lai thanh cong.
    expect(nhatKyGoi.filter((x) => x === 'probe/1')).toHaveLength(2);
    expect(nhatKyGoi.filter((x) => x === 'auth/refresh')).toHaveLength(1);
  });

  it('REFRESH-03: refresh that bai -> ca 3 request bi reject, khong Promise nao treo', async () => {
    ketQuaRefresh = 'het-han';

    const ketQua = await khongDuocTreo(
      Promise.allSettled(baRequestSongSong()),
      'ba request khi refresh that bai',
    );

    // Dung "ca 3 deu settle" — day moi la phan chung minh khong treo.
    expect(ketQua).toHaveLength(3);
    expect(ketQua.every((r) => r.status === 'rejected')).toBe(true);

    for (const r of ketQua) {
      const loi = (r as PromiseRejectedResult).reason;
      expect(axios.isAxiosError(loi)).toBe(true);
      // Reject bang loi 401 GOC cua chinh request do, khong phai loi cua /auth/refresh.
      expect(loi.response?.status).toBe(401);
      expect(loi.config?.url).toMatch(/^\/probe\//);
    }

    expect(soLanGoiRefresh).toBe(1);
    // Don phien: `user` ve null -> RequireAuth se dieu huong ve /login.
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it('REFRESH-04: chinh /auth/refresh bi 401 -> khong goi refresh them lan nao (khong lap vo han)', async () => {
    ketQuaRefresh = 'het-han';

    const ketQua = await khongDuocTreo(
      client.post('/auth/refresh').then(
        () => 'khong-nen-thanh-cong' as const,
        (e: unknown) => e,
      ),
      'goi truc tiep /auth/refresh',
    );

    expect(ketQua).not.toBe('khong-nen-thanh-cong');
    expect(axios.isAxiosError(ketQua) && ketQua.response?.status).toBe(401);

    // TRAN: mot chuoi xu ly chi duoc cham /auth/refresh dung 1 lan.
    // Neu interceptor goi refresh cho chinh cai 401 cua refresh, so nay se no ra
    // (hoac test chet vi trang stack) — day la ca thu chong lap vo han.
    expect(soLanGoiRefresh).toBe(1);
    expect(nhatKyGoi).toEqual(['auth/refresh']);
    expect(useAuthStore.getState().user).toBeNull();
  });
});

describe('Interceptor 401 — cac duong bien', () => {
  it('REFRESH-05: sau mot lan refresh hong, 401 tiep theo VAN refresh lai duoc', async () => {
    ketQuaRefresh = 'het-han';
    await khongDuocTreo(Promise.allSettled(baRequestSongSong()), 'lan hong');
    expect(soLanGoiRefresh).toBe(1);

    // Nguoi dung dang nhap lai, phien moi lanh lan.
    useAuthStore.setState({ user: USER, accessToken: 'stale.1', isBootstrapping: false });
    ketQuaRefresh = 'ok';

    const res = await khongDuocTreo(client.get<{ n: number }>('/probe/9'), 'lan sau');
    expect(res.data.n).toBe(9);
    // Bo dem len 2 nghia la bien single-flight DA duoc dat lai sau lan hong.
    // Neu quen dat lai, request nay se nhan lai Promise cu da reject va hong theo.
    expect(soLanGoiRefresh).toBe(2);
  });

  it('REFRESH-06: 401 tu /auth/login la sai mat khau, KHONG duoc kich hoat refresh', async () => {
    await khongDuocTreo(
      client.post('/auth/login', { email: 'a@dau.edu.vn', password: 'sai' }).catch(() => null),
      'dang nhap sai',
    );

    expect(soLanGoiRefresh).toBe(0);
    expect(nhatKyGoi).toEqual(['auth/login']);
  });

  it('REFRESH-07: phat lai van 401 -> dung lai, khong refresh vong hai', async () => {
    // Refresh "thanh cong" nhung cap token rac: phat lai chac chan lai 401.
    server.use(
      http.post('*/api/auth/refresh', async () => {
        soLanGoiRefresh += 1;
        nhatKyGoi.push('auth/refresh');
        await delay(20);
        return HttpResponse.json({ accessToken: 'stale.rac', user: USER });
      }),
    );

    const loi = await khongDuocTreo(
      client.get('/probe/1').then(() => null, (e: unknown) => e),
      'phat lai van 401',
    );

    expect(axios.isAxiosError(loi) && loi.response?.status).toBe(401);
    expect(soLanGoiRefresh).toBe(1);
    expect(nhatKyGoi).toEqual(['probe/1', 'auth/refresh', 'probe/1']);
  });

  it('REFRESH-08: loi khac 401 (403) di thang ve noi goi, khong refresh, khong don phien', async () => {
    server.use(
      http.get('*/api/probe/:n', () =>
        HttpResponse.json({ code: 'FORBIDDEN', message: 'Không có quyền.' }, { status: 403 }),
      ),
    );

    const loi = await khongDuocTreo(
      client.get('/probe/1').then(() => null, (e: unknown) => e),
      '403',
    );

    expect(axios.isAxiosError(loi) && loi.response?.status).toBe(403);
    expect(soLanGoiRefresh).toBe(0);
    // 403 la thieu quyen, khong phai het han phien — khong duoc dang xuat nguoi dung.
    expect(useAuthStore.getState().user).not.toBeNull();
  });
});

describe('bootstrapSession — khoi phuc phien luc mo app', () => {
  beforeEach(() => {
    useAuthStore.setState({ user: null, accessToken: null, isBootstrapping: true });
  });

  it('BOOT-01: chua tung dang nhap -> khong goi /auth/refresh, thoat man hinh cho', async () => {
    localStorage.clear();

    await khongDuocTreo(bootstrapSession(client), 'bootstrap khong co phien');

    expect(soLanGoiRefresh).toBe(0);
    expect(useAuthStore.getState().isBootstrapping).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('BOOT-02: F5 khi dang dang nhap -> goi /auth/refresh, giu nguyen phien', async () => {
    localStorage.setItem('dau.hasSession', '1');

    await khongDuocTreo(bootstrapSession(client), 'bootstrap co phien');

    expect(soLanGoiRefresh).toBe(1);
    expect(useAuthStore.getState().user?.id).toBe(USER.id);
    expect(useAuthStore.getState().accessToken).toBe('fresh.1');
    expect(useAuthStore.getState().isBootstrapping).toBe(false);
  });

  it('BOOT-03: co bao con nhung refresh het han -> don phien, khong treo o man hinh cho', async () => {
    localStorage.setItem('dau.hasSession', '1');
    ketQuaRefresh = 'het-han';

    await khongDuocTreo(bootstrapSession(client), 'bootstrap khi refresh het han');

    expect(soLanGoiRefresh).toBe(1);
    expect(useAuthStore.getState().user).toBeNull();
    // Quan trong: phai thoat isBootstrapping, khong thi Spin quay mai mai.
    expect(useAuthStore.getState().isBootstrapping).toBe(false);
    expect(localStorage.getItem('dau.hasSession')).toBeNull();
  });
});

/**
 * Khep vong: interceptor THAT ghep voi handler mock THAT (`authHandlers`), khong
 * con endpoint gia nao. Day la hai dieu kien ghep voi lop mock duoc kiem
 * bang may thay vi bam tay tren trinh duyet.
 */
describe('Ghep voi lop mock that ', () => {
  const QL = 'quanly.nguyen@dau.edu.vn';

  beforeEach(() => {
    resetDb();
    server.use(...authHandlers);
    useAuthStore.setState({ user: null, accessToken: null, isBootstrapping: true });
  });

  it('E2E-01: dang nhap bang tai khoan mock -> nhan access token va dung vai tro', async () => {
    const res = await client.post('/auth/login', { email: QL, password: MOCK_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.data.user.roles).toContain(ROLE.ORGANIZER);
    expect(res.data.accessToken).toMatch(/^mock-access\./);
  });

  it('E2E-02: ep 401 bang token rac -> tu refresh mot lan, phat lai, khong lap vo han', async () => {
    const dangNhap = await client.post('/auth/login', { email: QL, password: MOCK_PASSWORD });
    useAuthStore.getState().setSession(dangNhap.data.user, dangNhap.data.accessToken);

    // Ep het han: thay access token bang mot chuoi khong giai ma duoc.
    useAuthStore.setState({ accessToken: 'mock-access.khong-ton-tai.rac' });

    const me = await khongDuocTreo(client.get('/auth/me'), 'goi /auth/me sau khi ep 401');

    expect(me.status).toBe(200);
    expect(me.data.email).toBe(QL);
    // Phien duoc cuu bang access token moi, khong phai bang token rac.
    expect(useAuthStore.getState().accessToken).not.toBe('mock-access.khong-ton-tai.rac');
    expect(useAuthStore.getState().user?.email).toBe(QL);
  });

  it('E2E-03: dang xuat roi F5 -> /auth/refresh tu choi, ve man hinh dang nhap', async () => {
    const dangNhap = await client.post('/auth/login', { email: QL, password: MOCK_PASSWORD });
    useAuthStore.getState().setSession(dangNhap.data.user, dangNhap.data.accessToken);

    await client.post('/auth/logout');
    useAuthStore.setState({ accessToken: 'mock-access.khong-ton-tai.rac' });

    const loi = await khongDuocTreo(
      client.get('/auth/me').then(() => null, (e: unknown) => e),
      'goi /auth/me sau khi dang xuat',
    );

    expect(axios.isAxiosError(loi) && loi.response?.status).toBe(401);
    expect(useAuthStore.getState().user).toBeNull();
  });
});
