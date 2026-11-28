// Thu vien chung cho bo kiem Playwright trong e2e/ (dua vao repo 30/09/2026).
//
// Thu vien `playwright` (ghim 1.62.1 trong devDependencies) — chi lay tu node_modules cua
// du an. Script la Node thuan, khong dung @playwright/test (khong can them thu vien).
// Cai lan dau: `npm install` roi `npx playwright install chromium`.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const THU_MUC = path.dirname(fileURLToPath(import.meta.url));
export const GOC_FRONTEND = path.resolve(THU_MUC, '..', '..');

function napPlaywright() {
  let pw;
  try {
    pw = require('playwright');
  } catch {
    console.error('Chua cai thu vien playwright. Chay `npm install` trong frontend/.');
    process.exit(2);
  }
  if (!existsSync(pw.chromium.executablePath())) {
    console.error('Chua tai trinh duyet cho playwright. Chay `npx playwright install chromium`.');
    process.exit(2);
  }
  return pw;
}

export const { chromium } = napPlaywright();

/** Dev server CHE DO MOCK phai dang chay (`npm run dev:mock`) — `npm run dev` mac dinh goi backend that. */
export const BASE = process.env.BASE ?? 'https://localhost:5173';
/** Anh chup: frontend/screenshots/ (nam trong .gitignore, sinh lai duoc). */
export const OUT = path.join(GOC_FRONTEND, 'screenshots');
mkdirSync(OUT, { recursive: true });

export const QL = 'quanly.nguyen@dau.edu.vn';
export const ADMIN = 'admin@dau.edu.vn';
export const SV = 'sv.2100000001@dau.edu.vn';
/** Khach ngoai truong (email ten mien khong co that, da xac nhan). */
export const KHACH_NGOAI = 'khach01@truong-ngoai.test';
/** Su kien dang dien ra cua nguoi quan ly mau, va phien dang mo cua no — dung cho moi kiem MH-23. */
export const EV_MO = 'ev-01';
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
/** Sinh vien mau `sv.<MSSV>@dau.edu.vn` CHI dang nhap bang MSSV (BR-47, docs/06); can bo, khach dung email. */
export const tenDangNhap = (email) => /^sv\.(\d{10})@dau\.edu\.vn$/i.exec(email)?.[1] ?? email;

export async function moTrang(browser, { email = QL, vao, kichBan, tocDo = 'FAST', them = [], viewport } = {}) {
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
    x.ph = Date.now(); // luc nhan phan hoi — som va sat hon `requestfinished` khi may dang ban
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
    console.error(`Khong mo duoc ${BASE} — dev server da chay chua (npm run dev:mock)? ${e.message.split('\n')[0]}`);
    process.exit(2);
  }
  if (email) {
    await page.fill('#dn-email', tenDangNhap(email));
    await page.fill('input[type="password"]', '123456');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  }
  if (vao) await page.goto(`${BASE}${vao}`);
  try {
    await page.waitForFunction(() => window.__mock !== undefined, null, { timeout: 30000 });
  } catch {
    // Dev server dang goi backend that: du lieu va kich ban cua bo kiem se khong khop, dung ngay thay vi truot lung tung.
    console.error(`${BASE} khong chay mock — bo e2e can \`npm run dev:mock\` (\`npm run dev\` mac dinh goi backend that).`);
    process.exit(2);
  }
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

/** Banner MH-23 (vung `role=status`). */
export const banner = (page) => page.locator('[role="status"]').first().innerText();
export const choBanner = (page, re, ms = 15000) =>
  page.waitForFunction(
    (src) => new RegExp(src).test(document.querySelector('[role="status"]')?.textContent ?? ''),
    re.source,
    { timeout: ms },
  );
/** Vao MH-23 va doi khung huong dan camera hien (camera gia da chay). */
export async function vaoCheckin(browser, opts = {}) {
  const t = await moTrang(browser, { vao: `/organizer/events/${EV_MO}/checkin`, ...opts });
  if (opts.choCamera !== false) await t.page.locator('[data-testid="khung-huong-dan"]').waitFor({ timeout: 20000 });
  else await t.page.locator('[role="status"]').first().waitFor({ timeout: 20000 });
  return t;
}
/**
 * Khoang cach (ms) giua cac lan GUI lien tiep — lay gio bat dau request do CHINH trinh duyet ghi
 * (`request.timing().startTime`), khong lay gio Node nhan su kien `request`: may ban thi su kien den tre vai chuc ms,
 * hai su kien sat nhau lam khoang do duoc nho hon khoang that (28/11: do ra 305ms trong khi vong gui giu >= 334ms).
 * Trinh duyet chua ghi duoc gio thi lui ve gio Node.
 */
const gioGui = (q) => {
  const t = q.r.timing?.().startTime;
  return typeof t === 'number' && t > 0 ? t : q.bd;
};
export const khoangGui = (req) => req.slice(1).map((q, i) => Math.round(gioGui(q) - gioGui(req[i])));
