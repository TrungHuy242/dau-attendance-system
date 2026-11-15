// Chuyen huong sang diem danh su kien (docs/04). Moi dot them mot khoi kiem + anh chup.
// Anh luu frontend/screenshots/ voi tien to DOTx_. Chay: node e2e/chuyen-huong.mjs
import { ADMIN, QL, SV, choBang, chu, chup, khang, ketThuc, loiThat, moTrang, moTrinhDuyet } from './lib/chung.mjs';

const browser = await moTrinhDuyet();

// --- Dot 2: vai tro cong don, menu hai nhom ---------------------------------------------

console.log('Dot 2 — nguoi quan ly su kien: menu hai nhom');
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL });
  khang(new URL(page.url()).pathname === '/organizer', `vao thang trang quan ly (${new URL(page.url()).pathname})`);
  const nhom = await page.locator('.ant-menu-item-group-title').allInnerTexts();
  khang(
    nhom.join('|') === 'Sự kiện tôi quản lý|Sự kiện tôi tham gia',
    `hai nhom menu dung thu tu (${nhom.join(' | ')})`,
  );
  khang((await chu(page)).includes('Người quản lý sự kiện'), 'header ghi vai tro "Người quản lý sự kiện"');
  await choBang(page);
  await chup(page, 'DOT2_1_menu-nguoi-quan-ly');

  // Vai tro cong don: nguoi quan ly mo duoc khu nguoi tham gia, khong bi 403.
  await page.getByRole('menuitem', { name: 'Sự kiện đã đăng ký' }).click();
  await page.waitForURL((u) => u.pathname === '/participant/history');
  await page.waitForFunction(() => document.querySelectorAll('.ant-skeleton').length === 0, null, { timeout: 15000 });
  khang(!(await chu(page)).includes('403'), 'nguoi quan ly vao duoc "Su kien toi tham gia" (khong 403)');
  await chup(page, 'DOT2_2_nguoi-quan-ly-tham-gia');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('Dot 2 — nguoi tham gia thuan: menu phang, khong vao duoc khu quan ly');
{
  const { ctx, page, loi } = await moTrang(browser, { email: SV });
  khang(new URL(page.url()).pathname === '/participant', `vao trang nguoi tham gia (${new URL(page.url()).pathname})`);
  khang((await page.locator('.ant-menu-item-group-title').count()) === 0, 'khong co tieu de nhom menu');
  await page.goto(page.url().replace('/participant', '/organizer'));
  await page.waitForURL((u) => u.pathname === '/403');
  khang(true, 'go /organizer -> trang 403, khong im lang chuyen huong');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('Dot 2 — Admin: cot vai tro theo vai tro dai dien');
{
  const { ctx, page, loi } = await moTrang(browser, { email: ADMIN, vao: '/admin/accounts' });
  await choBang(page);
  khang((await chu(page)).includes('Người tham gia'), 'bang tai khoan hien nhan "Người tham gia"');
  // Loc theo vai tro: may chu loc "co chua" — nguoi quan ly hien ra du cung la nguoi tham gia.
  await page.locator('.ant-select').filter({ hasText: 'Tất cả vai trò' }).click();
  await page.locator('.ant-select-item-option', { hasText: 'Người quản lý sự kiện' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ant-table-row').length > 0 && document.querySelectorAll('.ant-table-row').length < 10, null, { timeout: 15000 });
  // Cot thu 4: Ho ten, Email, MSSV (docs/06), Vai tro.
  const vaiTro = await page.locator('.ant-table-row td:nth-child(4)').allInnerTexts();
  // 5 = 3 can bo mau + 2 thanh vien ban to chuc gia (u-gv-04, u-gv-05) them o T5.
  khang(vaiTro.length === 5 && vaiTro.every((v) => v.trim() === 'Người quản lý sự kiện'), `loc vai tro: 5 nguoi quan ly (${vaiTro.join(' | ')})`);
  await chup(page, 'DOT2_3_tai-khoan-vai-tro');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('Dang nhap xong di dau (loi anh bat 06/11/2026)');
{
  const dangNhap = async (page, ten) => {
    await page.getByLabel('Tên đăng nhập').fill(ten);
    await page.locator('input[type="password"]').fill('123456');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  };

  // Admin bam Dang nhap tu danh sach cong khai phai vao khu quan tri, khong quay lai /events.
  const { ctx, page, loi } = await moTrang(browser, { email: '', vao: '/events' });
  await page.locator('header').getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL((u) => u.pathname === '/login');
  await dangNhap(page, ADMIN);
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  khang(new URL(page.url()).pathname === '/admin', `admin tu /events vao /admin (${new URL(page.url()).pathname})`);

  // Dang xuat o khu admin roi sinh vien dang nhap: khong duoc bi dua ve trang cua admin.
  await page.locator('header span[role="button"]').click();
  await page.getByText('Đăng xuất', { exact: true }).click();
  await page.waitForURL((u) => u.pathname === '/login');
  await dangNhap(page, '2100000001');
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  khang(new URL(page.url()).pathname === '/participant', `dang xuat khong nho trang cu (${new URL(page.url()).pathname})`);
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();

  // Trang can dang nhap: dang nhap xong van quay lai dung trang.
  const b = await moTrang(browser, { email: '', vao: '/admin/accounts' });
  await b.page.waitForURL((u) => u.pathname === '/login');
  await dangNhap(b.page, ADMIN);
  await b.page.waitForURL((u) => !u.pathname.startsWith('/login'));
  khang(new URL(b.page.url()).pathname === '/admin/accounts', `vao /admin/accounts khi chua dang nhap, xong quay lai dung trang`);
  await b.ctx.close();
}

await browser.close();
ketThuc('Chuyen huong');
