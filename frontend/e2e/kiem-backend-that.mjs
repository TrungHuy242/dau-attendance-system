// Kiem `npm run dev` mac dinh goi BACKEND THAT, khong con mock (23/10/2026).
// Can: backend dang chay o :8000 (da seed) va `npm run dev` dang chay.
// Chay: BASE=https://localhost:5173 node e2e/kiem-backend-that.mjs
import { ADMIN, BASE, chup, khang, ketThuc, moTrinhDuyet } from './lib/chung.mjs';

const browser = await moTrinhDuyet();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
const page = await ctx.newPage();
const loi = [];
page.on('console', (m) => { if (m.type() === 'error') loi.push(m.text()); });
page.on('pageerror', (e) => loi.push('[pageerror] ' + e.message));

await page.goto(`${BASE}/login`, { timeout: 60000 });
await page.waitForSelector('input[placeholder*="dau.edu.vn"]');

khang(await page.evaluate(() => window.__mock === undefined), 'Không có lớp mock trong trang (window.__mock không tồn tại)');
khang(
  await page.evaluate(async () => (await navigator.serviceWorker?.getRegistrations?.() ?? []).length === 0),
  'Không đăng ký Service Worker của MSW',
);
khang((await page.getByText('Khôi phục dữ liệu mẫu').count()) === 0, 'Không hiện bộ chuyển kịch bản mock');
await chup(page, 'THAT_dang-nhap');

// Dang nhap: phan hoi phai do backend FastAPI tra (header `server: uvicorn`), khong phai MSW.
const [res] = await Promise.all([
  page.waitForResponse((r) => r.url().endsWith('/api/auth/login') && r.request().method() === 'POST'),
  (async () => {
    await page.fill('input[placeholder*="dau.edu.vn"]', ADMIN);
    await page.fill('input[type="password"]', '123456');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  })(),
]);
khang(res.status() === 200, `Đăng nhập admin qua backend thật trả 200 (nhận ${res.status()})`);
khang((res.headers()['server'] ?? '').includes('uvicorn'), 'Phản hồi đăng nhập do backend FastAPI (uvicorn) trả, không phải MSW');

await page.waitForURL((u) => u.pathname.startsWith('/admin'));
const tongQuan = await page.waitForResponse((r) => r.url().includes('/api/admin/overview'));
khang(tongQuan.status() === 200 && (tongQuan.headers()['server'] ?? '').includes('uvicorn'), 'Màn Tổng quan lấy số liệu từ backend thật');
await page.waitForSelector('.ant-layout-content');
await page.waitForTimeout(800);
await chup(page, 'THAT_admin-tong-quan');

khang(loi.length === 0, `Console không lỗi${loi.length ? ': ' + loi.slice(0, 3).join(' | ') : ''}`);

await browser.close();
ketThuc('Kiem backend that');
