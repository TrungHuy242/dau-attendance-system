// Chuyen huong sang diem danh su kien (docs/04). Moi dot them mot khoi kiem + anh chup.
// Anh luu frontend/screenshots/ voi tien to DOTx_. Chay: node e2e/chuyen-huong.mjs
import { ADMIN, GV, SV, choBang, chu, chup, khang, ketThuc, loiThat, moTrang, moTrinhDuyet } from './lib/chung.mjs';

const browser = await moTrinhDuyet();

// --- Dot 2: vai tro cong don, menu hai nhom ---------------------------------------------

console.log('Dot 2 — nguoi quan ly su kien: menu hai nhom');
{
  const { ctx, page, loi } = await moTrang(browser, { email: GV });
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
  await page.getByRole('menuitem', { name: 'Lịch sử tham gia' }).click();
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
  const vaiTro = await page.locator('.ant-table-row td:nth-child(3)').allInnerTexts();
  khang(vaiTro.length === 3 && vaiTro.every((v) => v.trim() === 'Người quản lý sự kiện'), `loc vai tro: 3 nguoi quan ly (${vaiTro.join(' | ')})`);
  khang(!/Giảng viên|Sinh viên/.test(vaiTro.join(' ')), 'khong con nhan vai tro cu');
  await chup(page, 'DOT2_3_tai-khoan-vai-tro');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

await browser.close();
ketThuc('Chuyen huong');
