import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest';
import { handlers } from '../handlers';
import { resetDb } from '../db';
import { ENROLL_SCENARIO, SCENARIO_RANDOM, UPLOAD_SCENARIO, setEnrollScenario, setScenario, setUploadScenario } from '../scenario';

/**
 * Khung chung cho cac file test handler: MSW chay trong node, moi ca test bat dau tu
 * seed sach. Goi `dungMayChu()` o dau moi file test.
 */
export function dungMayChu() {
  const server = setupServer(...handlers);
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
  beforeEach(() => {
    resetDb();
    setScenario(SCENARIO_RANDOM);
    setEnrollScenario(ENROLL_SCENARIO.OK);
    setUploadScenario(UPLOAD_SCENARIO.OK);
  });
}

const BASE = 'http://localhost';

export const api = (path: string, init?: RequestInit) => fetch(`${BASE}/api${path}`, init);

export const MAT_KHAU = '123456';

/**
 * Sinh vien mau co email `sv.<MSSV>@dau.edu.vn` va CHI dang nhap duoc bang MSSV (BR-47) — helper doi sang
 * MSSV de cac test cu van goi `login(SV)`. Can bo, khach (khong co MSSV) dang nhap bang email nhu cu.
 */
export const tenDangNhap = (email: string) => /^sv\.(\d{10})@dau\.edu\.vn$/i.exec(email)?.[1] ?? email;

export async function login(email: string, password = MAT_KHAU) {
  const res = await api('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: tenDangNhap(email), password }),
  });
  return (await res.json()) as { accessToken: string; user: { id: string; roles: string[]; mustChangePassword: boolean } };
}

export const withToken = (token: string, init: RequestInit = {}): RequestInit => ({
  ...init,
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...init.headers },
});

/** Goi kem token, body la object (tu JSON.stringify). */
export const goi = (token: string, path: string, method = 'GET', body?: unknown) =>
  api(path, withToken(token, { method, body: body === undefined ? undefined : JSON.stringify(body) }));

export const ADMIN = 'admin@dau.edu.vn';
/** Nguoi quan ly chinh — quan ly ev-01..05, 07, 08, 09, 11; dang ky ev-01 va ev-06. */
export const QL_CHINH = 'quanly.nguyen@dau.edu.vn';
/** Nguoi quan ly khac — quan ly ev-06, ev-10. */
export const QL_KHAC = 'quanly.dang@dau.edu.vn';
/** Nguoi quan ly chua co su kien nao — thu trang thai rong cua MH-20. */
export const QL_MOI = 'quanly.moi@dau.edu.vn';
/** Sinh vien DAU, chi so 0 trong pool. */
export const SV = 'sv.2100000001@dau.edu.vn';
/** Sinh vien chi so 20 — khong dang ky ev-08 (chi so 0..11). */
export const SV_20 = 'sv.2100000021@dau.edu.vn';
/** Sinh vien chi so 79 — email CHUA xac nhan. */
export const SV_CHUA_XAC_NHAN = 'sv.2100000080@dau.edu.vn';
/** Khach ngoai truong, chi so 80. */
export const KHACH = 'khach01@truong-ngoai.test';
/** Khach chi so 93 — email chua xac nhan. */
export const KHACH_CHUA_XAC_NHAN = 'khach14@truong-ngoai.test';
