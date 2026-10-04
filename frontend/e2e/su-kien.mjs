// Dot 3a/3b chuyen huong — mo hinh su kien: MH-20/21/22/23/24/25, MH-10/12/13, nguoi tham gia.
// Moi man hinh it nhat hai anh, tien to DOT3A_ / DOT3B_. Chay: node e2e/su-kien.mjs
import { ADMIN, GV, SV, choBang, chu, chup, khang, ketThuc, loiThat, moTrang, moTrinhDuyet, vaoS23 } from './lib/chung.mjs';

const browser = await moTrinhDuyet();
const GV_EMPTY = 'gv.moi@dau.edu.vn';
/** Doi het Skeleton — trang da co du lieu that (hoac trang thai rong/loi). */
const choXong = (page) =>
  page.waitForFunction(() => document.querySelectorAll('.ant-skeleton, .ant-spin-spinning').length === 0, null, { timeout: 20000 });
const sach = (loi) => khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);

console.log('MH-20 Su kien toi quan ly');
{
  const { ctx, page, loi } = await moTrang(browser, { email: GV });
  await choBang(page);
  const t = await chu(page);
  khang(t.includes('Sự kiện tôi quản lý') && t.includes('Nháp'), 'MH-20: tieu de + co ban nhap trong bang');
  await chup(page, 'DOT3A_01_MH-20');
  sach(loi);
  await ctx.close();
}
{
  const { ctx, page, loi } = await moTrang(browser, { email: GV_EMPTY });
  await choXong(page);
  const t = await chu(page);
  khang(t.includes('Bạn chưa có sự kiện nào.') && t.includes('Tạo sự kiện'), 'MH-20 rong: loi giai thich + nut tao');
  await chup(page, 'DOT3A_02_MH-20-rong');
  sach(loi);
  await ctx.close();
}

console.log('MH-21 Tao / sua su kien');
{
  const { ctx, page, loi } = await moTrang(browser, { email: GV, vao: '/organizer/events/new' });
  const tao = page.getByRole('button', { name: 'Tạo bản nháp' });
  await tao.waitFor();
  khang((await page.locator('.ant-menu-item-selected').innerText()).includes('Tạo sự kiện'), 'MH-21: menu "Tao su kien" dang chon');
  // Bo trong ten -> loi hien duoi dung o, khong goi may chu.
  await tao.click();
  await page.getByText('Nhập tên sự kiện').waitFor({ timeout: 5000 });
  khang(true, 'MH-21: bo trong ten -> loi "Nhap ten su kien" duoi o');
  await chup(page, 'DOT3A_03_MH-21-loi', true);
  await page.locator('input[placeholder="Hội thảo Kiến trúc xanh"]').fill('Tọa đàm Kiến trúc đô thị');
  await page.locator('input[placeholder="Hội trường A"]').fill('Hội trường B');
  await tao.click();
  await page.waitForURL((u) => /\/organizer\/events\/ev-[^/]+$/.test(u.pathname), { timeout: 15000 });
  await choXong(page);
  const t = await chu(page);
  khang(t.includes('Tọa đàm Kiến trúc đô thị'), 'MH-21: tao xong -> sang MH-22 cua su kien moi');
  khang(t.includes('Công bố sự kiện trước khi mở phiên check-in.'), 'MH-22 ban nhap: nut mo phien khoa KEM ly do');
  sach(loi);
  await ctx.close();
}
{
  // BR-33: doi dia diem su kien da cong bo -> may chu doi ly do -> hop ly do mo ra.
  const { ctx, page, loi } = await moTrang(browser, { email: GV, vao: '/organizer/events/ev-08/edit' });
  const o = page.locator('input[placeholder="Hội trường A"]');
  await o.waitFor({ timeout: 15000 });
  await o.fill('Sân trường');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Vì sao đổi thời gian hoặc địa điểm?' });
  await hop.waitFor({ timeout: 15000 });
  khang(true, 'BR-33: doi dia diem sau cong bo -> hop "Vi sao doi..." mo ra');
  await chup(page, 'DOT3A_04_MH-21-ly-do');
  await hop.locator('textarea').fill('Hội trường đang sửa chữa');
  await hop.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await page.waitForURL((u) => u.pathname === '/organizer/events/ev-08', { timeout: 15000 });
  await choXong(page);
  khang((await chu(page)).includes('Sân trường'), 'BR-33: nhap ly do -> luu, MH-22 hien dia diem moi');
  sach(loi);
  await ctx.close();
}

console.log('MH-22 Chi tiet su kien');
{
  const { ctx, page, loi } = await moTrang(browser, { email: GV, vao: '/organizer/events/ev-11' });
  await choBang(page);
  const t = await chu(page);
  khang(/Mở được từ \d{2}:\d{2}/.test(t), 'BR-11: qua som -> nut "Mo phien" khoa KEM gio mo bang chu');
  khang(await page.getByRole('button', { name: /Mở phiên check-in/ }).isDisabled(), 'BR-11: nut Mo phien bi khoa');
  khang(t.includes('Hồ sơ khuôn mặt') && !/embedding|imageUrl/.test(t), 'MH-22: cot ho so khuon mat chi trang thai');
  await chup(page, 'DOT3A_05_MH-22-qua-som', true);
  sach(loi);
  await ctx.close();
}
{
  const { ctx, page, loi } = await moTrang(browser, { email: GV, vao: '/organizer/events/ev-07' });
  await choBang(page);
  const nut = page.getByRole('button', { name: /Mở phiên check-in/ });
  khang(await nut.isEnabled(), 'BR-11: trong khung -> nut Mo phien bat');
  await chup(page, 'DOT3A_06_MH-22-mo-duoc', true);
  await nut.click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Mở phiên check-in?' });
  await hop.waitFor();
  await hop.getByRole('button', { name: 'Mở phiên check-in' }).click();
  await page.waitForURL((u) => u.pathname === '/organizer/events/ev-07/checkin', { timeout: 15000 });
  khang(true, 'mo phien xong -> sang MH-23 cua dung su kien');
  sach(loi);
  await ctx.close();
}

console.log('MH-23 BR-18: nguoi quan ly khong tu check-in thu cong');
{
  const { ctx, page, loi } = await vaoS23(browser, { kichBan: 'NO_FACE' });
  await page.getByRole('button', { name: 'Check-in thủ công' }).click();
  const modal = page.locator('.ant-modal').filter({ hasText: 'Check-in thủ công' });
  await modal.waitFor();
  await modal.locator('.ant-select').first().click();
  await page.waitForTimeout(400);
  const luaChon = await page.locator('.ant-select-dropdown:visible .ant-select-item-option').allInnerTexts();
  khang(
    luaChon.length > 0 && !luaChon.some((x) => x.includes('Nguyễn Hữu Giảng')),
    `BR-18: danh sach chon KHONG co chinh nguoi quan ly (${luaChon.length} lua chon)`,
  );
  await page.keyboard.press('Escape');
  await modal.getByRole('button', { name: 'Hủy' }).click();
  sach(loi);
  await ctx.close();
}

console.log('MH-25 Thong ke & xuat danh sach');
{
  const { ctx, page, loi } = await moTrang(browser, { email: GV, vao: '/organizer/reports?eventId=ev-03' });
  await choBang(page);
  const t = await chu(page);
  khang(/30([.,]0+)?\s?%/.test(t) && t.includes('Tỷ lệ thủ công'), 'MH-25: ev-03 ty le thu cong 30%');
  khang(!/@dau\.edu\.vn/.test(t), 'MH-25: bang khong hien email');
  await chup(page, 'DOT3A_07_MH-25', true);
  await page.goto(page.url().split('?')[0]);
  await page.getByText('Chưa chọn sự kiện').waitFor({ timeout: 20000 });
  khang((await chu(page)).includes('Chọn một sự kiện bạn quản lý'), 'MH-25: chua chon su kien -> trang thai rong co huong dan');
  await chup(page, 'DOT3A_08_MH-25-chua-chon');
  sach(loi);
  await ctx.close();
}

console.log('Admin: MH-10, MH-12, MH-13');
{
  const { ctx, page, loi } = await moTrang(browser, { email: ADMIN, vao: '/admin' });
  await choXong(page);
  const t = await chu(page);
  khang(t.includes('Sự kiện đã công bố') && t.includes('Hồ sơ chờ duyệt trùng'), 'MH-10: the so lieu theo su kien');
  khang(!/Lớp học phần|Sinh viên/.test(t), 'MH-10: khong con the lop hoc phan / sinh vien');
  await chup(page, 'DOT3A_09_MH-10');

  await page.goto(page.url().replace(/\/admin.*$/, '/admin/events'));
  await choBang(page);
  khang((await chu(page)).includes('Tất cả sự kiện'), 'MH-12: tieu de "Tat ca su kien"');
  khang((await page.locator('button:has(.anticon-lock)').count()) > 0, 'BR-09: nut doi bi khoa kem icon o su kien da ket thuc / dang mo');
  await chup(page, 'DOT3A_10_MH-12');
  await page.locator('button:has(.anticon-swap)').first().click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Đổi người quản lý' });
  await hop.waitFor();
  khang((await hop.innerText()).includes('Hiện tại:'), 'MH-12: hop doi hien nguoi quan ly hien tai');
  await chup(page, 'DOT3A_11_MH-12-doi');
  await hop.getByRole('button', { name: 'Hủy' }).click();

  await page.goto(page.url().replace(/\/admin.*$/, '/admin/face-profiles'));
  await choBang(page);
  const bang = await page.locator('.ant-table-thead').innerText();
  khang(bang.includes('Đơn vị') && !bang.includes('MSSV'), `MH-13: cot don vi, khong cot MSSV (${bang.replace(/\s+/g, ' ')})`);
  khang((await page.locator('.ant-select', { hasText: 'Tất cả lớp' }).count()) === 0, 'MH-13: khong con loc lop hoc phan');
  await chup(page, 'DOT3A_12_MH-13');
  sach(loi);
  await ctx.close();
}

console.log('Nguoi tham gia: trang chinh, lich su');
{
  const { ctx, page, loi } = await moTrang(browser, { email: SV });
  await choXong(page);
  const t = await chu(page);
  khang(t.includes('Sự kiện gần đây') && !t.includes('Chuyên cần theo lớp'), 'trang chinh: su kien gan day, khong con bang lop');
  await chup(page, 'DOT3A_13_trang-chinh-nguoi-tham-gia');
  await page.getByRole('menuitem', { name: 'Lịch sử tham gia' }).click();
  await choBang(page);
  const ls = await page.locator('.ant-table-thead').innerText();
  khang(ls.includes('Sự kiện') && !(await chu(page)).includes('Lớp học phần'), 'MH-32: cot su kien, khong con loc lop');
  await chup(page, 'DOT3A_14_MH-32');
  sach(loi);
  await ctx.close();
}

console.log('Dot 3b — canh bao dang ky, cot thao tac khong bi cat');
/** Moi nut trong bang nam tron trong khung nhin va khong bi cat chu. */
const nutKhongCat = (page) =>
  page.locator('.ant-table-row button').evaluateAll((bs) =>
    bs.filter((b) => b.getBoundingClientRect().right > window.innerWidth + 1 || b.scrollWidth > b.clientWidth + 1).length,
  );
{
  const { ctx, page, loi } = await moTrang(browser, { email: GV });
  await choBang(page);
  const dong = (ma) => page.locator('.ant-table-row', { hasText: ma }).innerText();
  khang((await dong('SK-2026-008')).includes('Đã đủ chỗ'), 'MH-20: su kien day cho co canh bao "Da du cho"');
  khang((await dong('SK-2026-011')).includes('Hết hạn đăng ký'), 'MH-20: su kien qua han co canh bao "Het han dang ky"');
  khang(!(await dong('SK-2026-004')).includes('Hết hạn đăng ký'), 'MH-20: su kien da ket thuc KHONG gan canh bao');
  await chup(page, 'DOT3B_04_MH-20-canh-bao');
  await page.goto(page.url().replace(/\/organizer.*$/, '/organizer/events/ev-08'));
  await choBang(page);
  khang((await page.locator('.ant-card').first().innerText()).includes('Đã đủ chỗ'), 'MH-22: the thong tin co canh bao "Da du cho"');
  await chup(page, 'DOT3B_05_MH-22-du-cho');
  sach(loi);
  await ctx.close();
}
{
  const { ctx, page, loi } = await moTrang(browser, { email: GV, vao: '/organizer/events/ev-05/results' });
  await choBang(page);
  khang((await nutKhongCat(page)) === 0, 'MH-24: nut "Check-in" tren tung dong khong bi cat');
  await chup(page, 'DOT3B_06_MH-24');
  sach(loi);
  await ctx.close();
}
{
  const { ctx, page, loi } = await moTrang(browser, { email: ADMIN, vao: '/admin/events' });
  await choBang(page);
  khang((await nutKhongCat(page)) === 0, 'MH-12: nut "Doi" tren tung dong khong bi cat');
  sach(loi);
  await ctx.close();
}

await browser.close();
ketThuc('Su kien (dot 3a/3b)');
