// Thu vien chung cho bo kiem Playwright trong e2e/ (dua vao repo 30/09/2026).
//
// VI SAO KHONG DUNG @playwright/test: CLAUDE.md muc 2 cam them thu vien khi chua hoi.
// Cac script la Node thuan, chi can goi `playwright` (thu vien trinh duyet). Tim theo
// thu tu: (1) da cai trong node_modules cua du an; (2) bien moi truong PLAYWRIGHT_MODULE
// tro toi thu muc goi playwright; (3) ban nam trong cache cua `npx` tren may nay.
// Muon chay tren may khac ma khong phu thuoc cache: them `playwright` vao devDependencies
// (can duyet — xem TODO muc "Playwright trong repo").
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const THU_MUC = path.dirname(fileURLToPath(import.meta.url));
export const GOC_FRONTEND = path.resolve(THU_MUC, '..', '..');

/** Chi nhan ban playwright DA TAI trinh duyet — cache npx co the chua nhieu ban. */
const coTrinhDuyet = (pw) => {
  try {
    return existsSync(pw.chromium.executablePath());
  } catch {
    return false;
  }
};

function timPlaywright() {
  try {
    const pw = require('playwright');
    if (coTrinhDuyet(pw)) return pw;
  } catch {
    /* chua cai trong du an */
  }
  if (process.env.PLAYWRIGHT_MODULE) return require(process.env.PLAYWRIGHT_MODULE);
  const cache = path.join(process.env.LOCALAPPDATA ?? path.join(process.env.HOME ?? '', '.npm'), 'npm-cache', '_npx');
  if (existsSync(cache)) {
    for (const ten of readdirSync(cache)) {
      const p = path.join(cache, ten, 'node_modules', 'playwright');
      if (!existsSync(path.join(p, 'package.json'))) continue;
      const pw = require(p);
      if (coTrinhDuyet(pw)) return pw;
    }
  }
  console.error(
    'Khong tim thay thu vien playwright. Chay `npx playwright --version` mot lan de tai ve cache, ' +
      'hoac dat PLAYWRIGHT_MODULE=<duong-dan>/node_modules/playwright.',
  );
  process.exit(2);
}

export const { chromium } = timPlaywright();

/** Dev server phai dang chay (`npm run dev`) — mock MSW chi co o che do dev. */
export const BASE = process.env.BASE ?? 'https://localhost:5173';
/** Anh chup: frontend/screenshots/ (nam trong .gitignore, sinh lai duoc). */
export const OUT = path.join(GOC_FRONTEND, 'screenshots');
mkdirSync(OUT, { recursive: true });

export const GV = 'gv.nguyen@dau.edu.vn';
export const ADMIN = 'admin@dau.edu.vn';
export const SV = 'sv.2100000001@dau.edu.vn';
/** Buoi dang mo cua GV mau — dung cho moi kiem S-23. */
export const SES_MO = 'ses-01';
export const REC = `/sessions/${SES_MO}/recognize`;
/** Loc dung request nhan dien — KHONG loc bang chuoi '/recognize' (trung file module recognize.ts cua Vite). */
export const laRecognize = (url) => /\/api\/sessions\/[^/]+\/recognize$/.test(new URL(url).pathname);

let dat = 0;
let truot = 0;
export function khang(dk, moTa) {
  if (dk) {
    dat += 1;
    console.log('  DAT   ' + moTa);
  } else {
    truot += 1;
    console.log('  TRUOT ' + moTa);
  }
}
export function ketThuc(ten) {
  console.log(`\n[${ten}] ${dat} dat / ${truot} truot`);
  process.exit(truot ? 1 : 0);
}

/** Loi console CO CHU DICH (ep 4xx/5xx de kiem) khong tinh la loi cua trang. */
export const loiThat = (loi) => loi.filter((x) => !/Failed to load resource|status of (40[1349]|50[0-9])/.test(x));

/** Boc getUserMedia de dem va kiem trang thai track camera. */
export const BOC_STREAM = `(() => {
  const goc = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  window.__streams = [];
  navigator.mediaDevices.getUserMedia = async (c) => { const s = await goc(c); window.__streams.push(s); return s; };
})();`;
/** Gia lap getUserMedia nem mot loi ten `ten` (NotAllowedError, NotFoundError, NotReadableError). */
export const GIA_LOI_CAMERA = (ten) =>
  `(() => { navigator.mediaDevices.getUserMedia = async () => { const e = new Error('${ten}'); e.name = '${ten}'; throw e; }; })();`;

export async function moTrinhDuyet() {
  return chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
}

/**
 * Mo mot phien moi (context rieng — khong dung chung dang nhap giua cac vai), dang nhap,
 * roi di toi `vao`. `kichBan`/`tocDo`: kich ban nhan dien mock (localStorage dev).
 * Tra ve { ctx, page, loi, req, refresh }: `req` ghi moi request nhan dien kem thoi diem.
 */
export async function moTrang(browser, { email = GV, vao, kichBan, tocDo = 'FAST', them = [], viewport } = {}) {
  const ctx = await browser.newContext({ viewport: viewport ?? { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  if (kichBan) {
    await ctx.addInitScript(
      `try { localStorage.setItem('dau.mock.recognitionScenario', '${kichBan}'); localStorage.setItem('dau.mock.recognitionSpeed', '${tocDo}'); } catch (e) {}`,
    );
  }
  for (const s of them) await ctx.addInitScript(s);
  const page = await ctx.newPage();
  const loi = [];
  page.on('console', (m) => { if (m.type() === 'error') loi.push(m.text()); });
  page.on('pageerror', (e) => loi.push('[pageerror] ' + e.message));
  const req = [];
  page.on('request', (r) => { if (laRecognize(r.url())) req.push({ r, bd: Date.now(), kt: null, hong: null, ma: null }); });
  page.on('response', async (res) => {
    const x = req.find((q) => q.r === res.request());
    if (!x) return;
    x.ma = res.status();
    try { x.outcome = (await res.json()).outcome ?? null; } catch { x.outcome = null; }
  });
  page.on('requestfinished', (r) => { const x = req.find((q) => q.r === r); if (x) x.kt = Date.now(); });
  page.on('requestfailed', (r) => { const x = req.find((q) => q.r === r); if (x) { x.kt = Date.now(); x.hong = r.failure()?.errorText ?? '?'; } });
  const refresh = [];
  page.on('request', (r) => { if (r.url().includes('/api/auth/refresh')) refresh.push(Date.now()); });

  try {
    await page.goto(`${BASE}/login`, { timeout: 60000 });
  } catch (e) {
    console.error(`Khong mo duoc ${BASE} — dev server da chay chua (npm run dev)? ${e.message.split('\n')[0]}`);
    process.exit(2);
  }
  if (email) {
    await page.fill('input[placeholder*="dau.edu.vn"]', email);
    await page.fill('input[type="password"]', '123456');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  }
  if (vao) await page.goto(`${BASE}${vao}`);
  await page.waitForFunction(() => window.__mock !== undefined, null, { timeout: 30000 });
  return { ctx, page, loi, req, refresh };
}

export const chu = (page) => page.evaluate(() => document.body.innerText);
export const mau = (page, sel, prop) => page.locator(sel).first().evaluate((el, p) => getComputedStyle(el)[p], prop);
export const choBang = (page) =>
  page.locator('.ant-table-row:not([data-row-key^="dang-tai"]):visible').first().waitFor({ timeout: 15000 });
export const chup = async (page, ten, fullPage = false) => {
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(OUT, `${ten}.png`), fullPage });
};

/** Banner S-23 (vung `role=status`). */
export const banner = (page) => page.locator('[role="status"]').first().innerText();
export const choBanner = (page, re, ms = 15000) =>
  page.waitForFunction(
    (src) => new RegExp(src).test(document.querySelector('[role="status"]')?.textContent ?? ''),
    re.source,
    { timeout: ms },
  );
/** Vao S-23 va doi khung huong dan camera hien (camera gia da chay). */
export async function vaoS23(browser, opts = {}) {
  const t = await moTrang(browser, { vao: `/lecturer/session/${SES_MO}/recognition`, ...opts });
  if (opts.choCamera !== false) await t.page.locator('[data-testid="khung-huong-dan"]').waitFor({ timeout: 20000 });
  else await t.page.locator('[role="status"]').first().waitFor({ timeout: 20000 });
  return t;
}
/** Khoang cach (ms) giua cac lan GUI lien tiep. */
export const khoangGui = (req) => req.slice(1).map((q, i) => q.bd - req[i].bd);
