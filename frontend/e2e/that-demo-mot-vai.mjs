// C4 — chay thu kich ban demo MOT VAI (Truong ban), dung thu tu docs/KICH_BAN_DEMO_BAN_TO_CHUC.md. KHONG nam trong
// `npm run e2e` (bo do chay mock). Script nay GHI du lieu: chi chay tren stack Docker cuc bo (CSDL rieng), hoac tren
// link cong khai KHI CHU DO AN DONG Y (no xoa/ghi du lieu SK-<nam>-001 ma nguoi khac co the dang thu).
//   docker compose -f deploy/docker-compose.local.yml up -d --build
//   docker compose -f deploy/docker-compose.local.yml exec -T app python - < backend/app/commands/don_demo.py
//   docker compose -f deploy/docker-compose.local.yml exec -T app python -m app.commands.seed
//   BASE=http://localhost:8080 node frontend/e2e/that-demo-mot-vai.mjs
// Chay lai: don + seed lai truoc (khong don thi CSV bao "Đã thêm 0", /dk bao da dang ky). Anh chup tien to DEMO_.
// KHONG phu: nhan dien bang camera that (camera gia khong co khuon mat) — buoc do thay bang check-in thu cong,
// cung la duong du phong trong kich ban.
import fs from 'node:fs';
import path from 'node:path';
import { GOC_FRONTEND, chromium, chup, ketThuc, khang } from './lib/chung.mjs';

const BASE = process.env.BASE ?? 'http://localhost:8080';
const CSV = path.join(GOC_FRONTEND, '..', 'docs', 'du-lieu-test', 'khach_moi_demo.csv');
const DAI_BIEU = 'dai.bieu@co-quan-gia.test';
const VP = { width: 1280, height: 720 };

const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const choXong = (page) =>
  page.waitForFunction(() => document.querySelectorAll('.ant-skeleton, .ant-spin-spinning').length === 0, null, { timeout: 20000 });
const nut = (scope, ten) => scope.locator('button').filter({ hasText: new RegExp(`^${ten}$`) });
const chu = async (page) => (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
// Tab an van con trong DOM (AntD giu pane da mo) -> chi tim trong pane dang hien.
const hang = (page) => page.locator('.ant-tabs-tabpane-active .ant-table-row, main .ant-table-row').filter({ visible: true });
const dong = (page, text) => hang(page).filter({ hasText: text });

// Mot cua so duy nhat cho Truong ban, giu suot buoi nhu demo that.
const ctx = await browser.newContext({ viewport: VP, ignoreHTTPSErrors: true, acceptDownloads: true });
const page = await ctx.newPage();
const loi = [];
page.on('pageerror', (e) => loi.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) loi.push(m.text()); });
await page.goto(`${BASE}/login`);
await page.fill('#dn-email', 'quanly.nguyen@dau.edu.vn');
await page.fill('input[type="password"]', '123456');
await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });

// Id lay tu danh sach su kien tren giao dien (CLAUDE.md muc 12), khong go cung.
await page.goto(`${BASE}/organizer`);
await choXong(page);
await page.locator('.ant-table-row').filter({ hasText: /SK-\d{4}-001/ }).first().locator('button').filter({ hasText: 'Chi tiết' }).click();
await page.waitForURL(/\/organizer\/events\/[^/]+$/);
const href = new URL(page.url()).pathname;
const EV = href.split('/')[3];
console.log('SK-001 id =', EV);

console.log('--- Canh 1: Ban to chuc ---');
await page.goto(`${BASE}/organizer/events/${EV}?tab=members`);
await choXong(page);
await page.getByText('Trần Văn Vận Hành').first().waitFor({ timeout: 15000 });
let t = await chu(page);
khang(/Trưởng ban: \S/.test(t), 'C1: dong "Trưởng ban: ..."');
khang(t.includes('Nhóm Check-in') && t.includes('Nhóm Mời khách'), 'C1: hai thanh vien, dung nhom');
await chup(page, 'DEMO_01_BanToChuc');
// "Thêm thành viên" la form ngay tren trang (khong phai hop thoai), nut chi bat khi da chon nguoi.
const oTim = page.locator('.ant-card').filter({ hasText: 'Thêm thành viên ban tổ chức' }).locator('.ant-select').first();
await oTim.click();
await page.keyboard.type('quanly');
// Seed chi co 3 nguoi quan ly va ca 3 da o trong ban -> danh sach ung vien rong (BR-51 loai Truong ban + thanh vien).
await page.getByText(/Không tìm thấy tài khoản phù hợp|Không tìm thấy người quản lý nào|quanly\./).first().waitFor({ timeout: 15000 });
await chup(page, 'DEMO_01b_TimThanhVien');
await page.keyboard.press('Escape');

console.log('--- Canh 2: Khach moi + dang ky qua link ---');
await page.goto(`${BASE}/organizer/events/${EV}?tab=invitations`);
await choXong(page);
await nut(page, 'Nhập danh sách').click();
const mNhap = page.locator('.ant-modal').filter({ hasText: 'Nhập danh sách khách mời từ CSV' });
await mNhap.waitFor();
await mNhap.locator('input[type="file"]').setInputFiles(CSV);
await nut(mNhap, 'Tải lên danh sách').click();
await mNhap.getByText(/Đã thêm thành công \d+ khách mời/).first().waitFor({ timeout: 15000 });
t = (await mNhap.innerText()).replace(/\s+/g, ' ');
khang(t.includes('Đã thêm thành công 3 khách mời. Bỏ qua 1 dòng.'), `C2: nhap CSV -> 3 them, 1 bo qua (${t.slice(0, 160)})`);
khang(t.includes('trùng'), 'C2: dong bo qua co ly do trung');
await chup(page, 'DEMO_02_NhapCSV');
await page.keyboard.press('Escape');
await mNhap.waitFor({ state: 'hidden' }).catch(() => {});
await choXong(page);
khang((await dong(page, 'khach01@truong-ngoai.test').innerText()).includes('Đã đăng ký'), 'C2: Le Khach Moi "Đã đăng ký"');
khang((await dong(page, DAI_BIEU).innerText()).includes('Đã mời'), 'C2: dai bieu "Đã mời"');
await chup(page, 'DEMO_02b_KhachMoi_TruocDangKy');

// Link dang ky lay tu khoi "Link dang ky" o tab Tong quan — dung duong nguoi demo bam "Sao chep link".
await page.goto(`${BASE}/organizer/events/${EV}`);
await choXong(page);
const linkDk = await page.locator('input').evaluateAll(
  (els) => els.map((e) => e.value).find((v) => v.includes('/dk/')));
khang(!!linkDk, `C2: trang su kien co link dang ky (${linkDk})`);
await chup(page, 'DEMO_02c_LinkQR');
{
  const an = await browser.newContext({ viewport: VP, ignoreHTTPSErrors: true });
  const p = await an.newPage();
  await p.goto(`${BASE}${new URL(linkDk).pathname}`);
  await p.locator('#dkl-fullName').waitFor({ timeout: 15000 });
  khang(!(await p.locator('#dkl-contactConsent').isChecked()), 'C2: /dk o dong y chua tick san');
  await p.fill('#dkl-fullName', 'Đại biểu Cơ quan');
  await p.fill('#dkl-email', DAI_BIEU);
  await p.fill('#dkl-organization', 'Cơ quan Giả định');
  await p.locator('#dkl-contactConsent').check();
  await chup(p, 'DEMO_03_BieuMauDK');
  await nut(p, 'Gửi đăng ký').click();
  await p.getByText('Đã đăng ký thành công').waitFor({ timeout: 15000 });
  khang(true, 'C2: /dk dang ky thanh cong');
  await chup(p, 'DEMO_03b_DangKyThanhCong');
  // Lan dau email nay dang ky -> tai khoan khach moi, con buoc gui anh (nut "Để sau"). Da tap truoc bang email nay ->
  // email khach cu KHONG duoc cap phien (docs/05 v0.2, DoneStep loai khachCu) -> chi bao da ghi nhan, khong hoi anh.
  const coDeSau = (await nut(p, 'Để sau').count()) > 0;
  khang(coDeSau || !(await chu(p)).includes('khuôn mặt'), `C2: sau dang ky ${coDeSau ? 'hoi anh (Để sau)' : 'email khach cu, khong hoi anh'}`);
  await an.close();
}
await page.goto(`${BASE}/organizer/events/${EV}?tab=invitations`);
await choXong(page);
khang((await dong(page, DAI_BIEU).innerText()).includes('Đã đăng ký'), 'C2: tai lai -> dai bieu "Đã đăng ký"');
await chup(page, 'DEMO_03c_KhachMoi_SauDangKy');

console.log('--- Canh 3: Check-in ---');
await page.goto(`${BASE}/organizer/events/${EV}`);
await choXong(page);
await nut(page, 'Mở phiên check-in').click();
await page.locator('.ant-modal .ant-btn-primary').click();
await page.waitForURL(/\/checkin$/, { timeout: 15000 }).catch(async () => {
  await nut(page, 'Vào màn hình check-in').click();
  await page.waitForURL(/\/checkin$/, { timeout: 15000 });
});
await page.waitForTimeout(2500);
await chup(page, 'DEMO_04_ManCheckin');
async function thuCong(ten, goTim, nguyenNhan, lyDo) {
  await nut(page, 'Check-in thủ công').click();
  const m = page.locator('.ant-modal').filter({ hasText: 'Check-in thủ công' });
  await m.waitFor();
  await m.locator('.ant-select').nth(0).click();
  await page.keyboard.type(goTim);
  await page.locator('.ant-select-item-option').filter({ hasText: ten }).first().click();
  await m.locator('.ant-select').nth(1).click();
  await page.locator('.ant-select-item-option').filter({ hasText: nguyenNhan }).last().click();
  await m.locator('textarea').fill(lyDo);
  if (ten === 'Lê Khách Mời') await chup(page, 'DEMO_04b_HopThoaiThuCong');
  await nut(m, 'Ghi nhận').click();
  await m.waitFor({ state: 'hidden', timeout: 15000 });
}
// Thay cho nhan dien khuon mat (camera gia): chinh la duong du phong trong kich ban.
await thuCong('Trần Sinh Viên', 'Trần Sinh', 'Nhận diện thất bại', 'Chạy thử tự động, camera giả không có khuôn mặt');
await thuCong('Lê Khách Mời', 'Lê Khách', 'Chưa có hồ sơ khuôn mặt', 'Khách ngoài trường không gửi ảnh');
await page.waitForTimeout(1500);
t = await chu(page);
khang(t.includes('Thủ công'), 'C3: luot gan nhat ghi nguon "Thủ công"');
await chup(page, 'DEMO_04c_SauThuCong');
await nut(page, 'Kết thúc phiên').first().click();
await page.locator('.ant-modal').getByRole('button', { name: 'Kết thúc phiên' }).click();
await page.waitForURL(/\/results$/, { timeout: 15000 });
await page.getByText('Rà soát trước khi xác nhận').waitFor({ timeout: 15000 });
khang(true, 'C3: ket thuc phien -> tu sang trang Ket qua check-in');
await chup(page, 'DEMO_04d_KetThucPhien');

console.log('--- Canh 4: Qua ---');
// Bam tren giao dien nhu nguoi demo: "Chi tiết sự kiện" -> the "Quà tặng".
await page.getByText('Chi tiết sự kiện', { exact: true }).click();
await page.getByRole('tab', { name: 'Quà tặng' }).click();
await choXong(page);
await dong(page, 'Lê Khách Mời').waitFor({ timeout: 15000 });
khang((await hang(page).count()) === 2, `C4: bang qua chi co 2 nguoi co mat (${await hang(page).count()})`);
khang((await dong(page, 'Đại biểu Cơ quan').count()) === 0, 'C4: dai bieu chua den khong co ten');
await nut(dong(page, 'Lê Khách Mời'), 'Đánh dấu đã nhận').click();
await dong(page, 'Đã nhận lúc').waitFor({ timeout: 15000 });
t = await chu(page);
khang(/Đã phát\s*1/.test(t) && /Còn lại\s*29/.test(t), 'C4: Da phat 1 · Con lai 29');
khang(t.includes('Nguyễn Quản Lý'), 'C4: ghi ten nguoi phat');
await chup(page, 'DEMO_05_Qua');

console.log('--- Canh 5: Chot + danh sach lien he ---');
await page.getByRole('tab', { name: 'Tổng quan' }).click();
await nut(page, 'Kết quả check-in').click();
await page.waitForURL(/\/results$/, { timeout: 15000 });
await choXong(page);
await nut(page, 'Xác nhận danh sách').click();
await page.locator('.ant-modal .ant-btn-primary').click();
await page.getByText('Danh sách đã được xác nhận').waitFor({ timeout: 15000 });
khang(true, 'C5: xac nhan danh sach');
await chup(page, 'DEMO_06_XacNhan');
await page.locator('.ant-menu-item').filter({ hasText: 'Thống kê' }).click();
await page.waitForURL(/\/organizer\/reports/, { timeout: 15000 });
await choXong(page);
if (!(await chu(page)).includes('SK-' + new Date().getFullYear() + '-001 ·')) {
  await page.locator('.ant-select').first().click();
  await page.locator('.ant-select-item-option').filter({ hasText: /-001/ }).first().click();
}
await nut(page, 'Danh sách liên hệ').waitFor({ timeout: 15000 });
await chup(page, 'DEMO_07_ThongKe');
const [tai] = await Promise.all([page.waitForEvent('download'), nut(page, 'Danh sách liên hệ').click()]);
const csv = fs.readFileSync(await tai.path(), 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/);
console.log('   CSV:', csv.join(' || '));
khang(csv.length === 2 && csv[1].includes(DAI_BIEU), `C5: danh sach lien he dung 1 dong la dai bieu (${csv.length - 1} dong)`);
khang(!csv.join('\n').includes('khach01@'), 'C5: Le Khach Moi khong tick -> khong co');

khang(loi.length === 0, `Khong loi console / trang (${loi.slice(0, 3).join(' | ')})`);
await browser.close();
ketThuc('demo-mot-vai');
