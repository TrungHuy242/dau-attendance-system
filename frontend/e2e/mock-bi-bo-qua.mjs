// Loi dang nhap 502 (30/09/2026): trinh duyet BO QUA Service Worker cua MSW (Ctrl+F5 hoac
// DevTools "Bypass for network") -> request ra proxy toi backend that. Kiem: binh thuong
// dang nhap duoc; bi bo qua thi hien dai canh bao ro nguyen nhan. Chay: node e2e/mock-bi-bo-qua.mjs
import { ADMIN, BASE, chup, khang, ketThuc, moTrang, moTrinhDuyet } from './lib/chung.mjs';

const browser = await moTrinhDuyet();

console.log('Binh thuong: MSW chan, dang nhap duoc');
{
  const { ctx, page } = await moTrang(browser, { email: ADMIN });
  khang(page.url().includes('/admin'), `dang nhap vao ${new URL(page.url()).pathname}`);
  await ctx.close();
}

console.log('Bi bo qua Service Worker: hien dai canh bao');
{
  const { ctx, page } = await moTrang(browser, { email: null });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setBypassServiceWorker', { bypass: true }); // = "Bypass for network"
  await page.reload();
  const dai = page.locator('[role="alert"]', { hasText: 'API giả (MSW) đang bị trình duyệt bỏ qua' });
  await dai.waitFor({ timeout: 15000 });
  khang(true, 'dai canh bao noi ro MSW bi bo qua va cach sua');
  await chup(page, 'MOCK_canh-bao-bo-qua-sw');
  await ctx.close();
}

void BASE;
await browser.close();
ketThuc('MSW bi bo qua');
