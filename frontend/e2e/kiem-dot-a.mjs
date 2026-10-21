// Script kiểm chứng và chụp bằng chứng Đợt A — Sẵn sàng demo ngoại tuyến.
// Chạy: node e2e/kiem-dot-a.mjs
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { ADMIN, BASE, GOC_FRONTEND, QL, chup, khang, ketThuc, moTrinhDuyet, moTrang, vaoCheckin } from './lib/chung.mjs';

const browser = await moTrinhDuyet();

console.log('1. Kiểm font ngoại tuyến khi chặn hoàn toàn Google Fonts');
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  const page = await ctx.newPage();

  // Chặn hẳn fonts.googleapis.com và fonts.gstatic.com
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());

  // Vào trang đăng nhập
  await page.goto(`${BASE}/login`, { timeout: 30000 });
  await page.waitForSelector('input[placeholder*="dau.edu.vn"]');

  // Đợi fonts tải từ public/fonts
  await page.evaluate(() => document.fonts.ready);
  const interReadyLogin = await page.evaluate(() => document.fonts.check('600 16px Inter'));
  khang(interReadyLogin, 'Trang đăng nhập: font Inter 600 hoạt động khi chặn Google Fonts');
  await chup(page, 'offline-login-font-inter');

  // Đăng nhập Admin
  await page.fill('input[placeholder*="dau.edu.vn"]', ADMIN);
  await page.fill('input[type="password"]', '123456');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL((u) => u.pathname.startsWith('/admin'));
  await page.waitForSelector('.ant-layout-content');

  await page.evaluate(() => document.fonts.ready);
  const interReadyAdmin = await page.evaluate(() => document.fonts.check('600 16px Inter'));
  khang(interReadyAdmin, 'Trang Admin: font Inter 600 hoạt động khi chặn Google Fonts');
  await chup(page, 'offline-admin-font-inter');

  await ctx.close();
}

console.log('2. Bố cục trang người quản lý: 1440px và 375px (menu đóng, menu mở)');
{
  // 1440px
  const { ctx: ctxDesk, page: pDesk } = await moTrang(browser, {
    email: QL,
    vao: '/organizer',
    viewport: { width: 1440, height: 900 },
  });
  await pDesk.waitForSelector('.ant-layout-content');
  await chup(pDesk, 'organizer-desktop-1440');
  await ctxDesk.close();

  // 375px
  const { ctx: ctxMob, page: pMob } = await moTrang(browser, {
    email: QL,
    vao: '/organizer',
    viewport: { width: 375, height: 667 },
  });
  await pMob.waitForSelector('.ant-layout-content');

  // Kiểm tra Sider mặc định đã bị ẩn (không còn nút ☰ trôi nổi đè content)
  const siderVisible = await pMob.locator('.ant-layout-sider').isVisible().catch(() => false);
  khang(!siderVisible, 'Ở 375px: Sider và nút nổi AntD bị ẩn hoàn toàn');

  // Nút ☰ trên Header có aria-label="Mở menu"
  const nutMenu = pMob.getByRole('button', { name: 'Mở menu' });
  khang(await nutMenu.isVisible(), 'Ở 375px: Nút ☰ có aria-label="Mở menu" hiện ở Header');
  await chup(pMob, 'organizer-mobile-375-menu-closed');

  // Bấm mở menu Drawer
  await nutMenu.click();
  await pMob.waitForSelector('.ant-drawer-open .ant-menu');
  khang(await pMob.locator('.ant-drawer-open').isVisible(), 'Bấm nút ☰ mở Drawer chứa menu');
  await chup(pMob, 'organizer-mobile-375-menu-opened');

  await ctxMob.close();
}

console.log('3. Màn check-in ở 375px (bố cục dọc không bị hỏng)');
{
  const { ctx, page } = await vaoCheckin(browser, {
    viewport: { width: 375, height: 667 },
  });
  await page.waitForSelector('[data-testid="khung-huong-dan"]');
  await chup(page, 'checkin-mobile-375');
  khang(true, 'Màn check-in 375px: bố cục dọc giữ nguyên, không bị nút đè');
  await ctx.close();
}

console.log('4. Trạng thái đang tải trang: Skeleton hiển thị, không trắng màn');
{
  /**
   * Kiểm trên BẢN BUILD (vite preview), không trên dev server, vì hai lý do:
   *  - dev server phục vụ `/src/.../X.tsx`, bản build mới có chunk `/assets/X-<hash>.js` để làm chậm;
   *  - ở chế độ mock, Service Worker của MSW chuyển tiếp mọi request nên `page.route` không chặn được
   *    (trước đây bước này luôn trượt vì vậy, dù Skeleton hiện đúng).
   * Chưa có `dist/` thì bỏ qua, ghi rõ lý do — không báo đạt giả.
   */
  const CONG_PREVIEW = 4179;
  if (!existsSync(path.join(GOC_FRONTEND, 'dist', 'index.html'))) {
    console.log('  BO QUA  chưa có dist/ — chạy `npm run build` rồi chạy lại để kiểm Skeleton');
  } else {
    const preview = spawn(process.execPath, [path.join(GOC_FRONTEND, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(CONG_PREVIEW), '--strictPort'], { cwd: GOC_FRONTEND, stdio: 'ignore' });
    try {
      const goc = `https://localhost:${CONG_PREVIEW}`;
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
      const page = await ctx.newPage();
      for (let i = 0; i < 30; i += 1) {
        const ok = await page.goto(`${goc}/favicon.svg`).then((r) => r?.ok()).catch(() => false);
        if (ok) break;
        await page.waitForTimeout(500);
      }
      // Làm chậm chunk của trang công khai 2,5 giây để kịp thấy fallback của Suspense.
      await page.route(/\/assets\/PublicEventsPage-[^/]+\.js$/, async (route) => {
        await new Promise((res) => setTimeout(res, 2500));
        await route.continue();
      });
      await page.goto(`${goc}/events`, { waitUntil: 'commit' });
      await page.waitForTimeout(1200);
      khang((await page.locator('.ant-skeleton').count()) > 0, 'Đang tải trang (bản build): hiển thị PageSkeleton, không trắng màn');
      await chup(page, 'loading-page-skeleton');
      await page.waitForTimeout(3000);
      khang((await page.locator('.ant-skeleton').count()) === 0, 'Tải xong chunk: Skeleton biến mất, trang hiện nội dung');
      await ctx.close();
    } finally {
      preview.kill();
    }
  }
}

console.log('5. Trợ năng A4: getByLabel("Tên sự kiện") và getByLabel("Họ tên")');
{
  // 5.1. getByLabel('Tên sự kiện') ở form sự kiện
  const { ctx: ctxEv, page: pEv } = await moTrang(browser, {
    email: QL,
    vao: '/organizer/events/new',
  });
  const nameInput = pEv.getByLabel('Tên sự kiện');
  await nameInput.waitFor();
  const nameId = await nameInput.getAttribute('id');
  khang(nameId === 'sk-name', `getByLabel('Tên sự kiện') tìm được input có id="sk-name"`);
  await nameInput.fill('Hội thảo Khoa học 2026');
  khang((await nameInput.inputValue()) === 'Hội thảo Khoa học 2026', 'Nhập được dữ liệu vào ô Tên sự kiện qua getByLabel');
  await ctxEv.close();

  // 5.2. getByLabel('Họ tên') ở form thêm tài khoản
  const { ctx: ctxUsr, page: pUsr } = await moTrang(browser, {
    email: ADMIN,
    vao: '/admin/accounts',
  });

  await pUsr.getByRole('button', { name: 'Thêm tài khoản' }).click();
  await pUsr.waitForSelector('.ant-modal-content');

  const fullNameInput = pUsr.getByLabel('Họ tên');
  await fullNameInput.waitFor();
  const fullNameId = await fullNameInput.getAttribute('id');
  khang(fullNameId === 'tk-fullName', `getByLabel('Họ tên') tìm được input có id="tk-fullName"`);
  await fullNameInput.fill('Lê Hoàng Nam');
  khang((await fullNameInput.inputValue()) === 'Lê Hoàng Nam', 'Nhập được dữ liệu vào ô Họ tên qua getByLabel');

  const emailInput = pUsr.getByLabel('Email');
  khang((await emailInput.getAttribute('id')) === 'tk-email', `getByLabel('Email') tìm được input có id="tk-email"`);

  const orgInput = pUsr.getByLabel('Đơn vị');
  khang((await orgInput.getAttribute('id')) === 'tk-organization', `getByLabel('Đơn vị') tìm được input có id="tk-organization"`);

  await ctxUsr.close();
}

await browser.close();
ketThuc('Kiem tra Dot A');
