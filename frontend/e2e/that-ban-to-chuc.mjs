// Thu luong "mot ngay su kien" (docs/07 muc 3) tren BACKEND THAT — T7. KHONG nam trong `npm run e2e` (bo do chay mock).
//
// Chi chay tren CSDL TEST, khong bao gio tren CSDL dev (co du lieu that):
//   1. backend: export DATABASE_URL="$(grep '^DATABASE_URL_TEST=' .env | cut -d= -f2-)"
//      python -m app.commands.seed      (seed SK-<nam>-001 co 2 thanh vien ban to chuc, bat qua)
//      python -m uvicorn app.main:app --port 8001
//   2. frontend: API_PROXY_TARGET=http://localhost:8001 npx vite --port 5175 --strictPort
//   3. BASE=https://localhost:5175 API=http://localhost:8001 node e2e/that-ban-to-chuc.mjs
// Chay lai: seed lai truoc (seed xoa phien va bien nhan qua cua su kien mau). Anh chup tien to THAT_.
// KHONG phu: nhan dien bang camera that (can khuon mat that) — xem kich ban test tay docs/09.
import { chromium, chup, ketThuc, khang } from './lib/chung.mjs';

const BASE = process.env.BASE ?? 'https://localhost:5175';
const API = process.env.API ?? 'http://localhost:8001';
const LEAD = 'quanly.nguyen@dau.edu.vn';
const OPS = 'quanly.vanhanh@dau.edu.vn';
const GUESTS = 'quanly.moikhach@dau.edu.vn';
const KHACH = 'khach01@truong-ngoai.test'; // da dang ky SK-<nam>-001 trong seed
const TEN_KHACH = 'Lê Khách Mời';
const MOI_DANG_KY = `dai.bieu.${Date.now().toString(36)}@co-quan-gia.test`;

// Id su kien lay TU PHAN HOI danh sach cua Truong ban (CLAUDE.md muc 12), khong go cung.
const tokLead = (await (await fetch(`${API}/api/auth/login`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: LEAD, password: '123456' }),
})).json()).accessToken;
const dsSuKien = await (await fetch(`${API}/api/organizer/events`, { headers: { Authorization: `Bearer ${tokLead}` } })).json();
const ev = dsSuKien.find((e) => e.code.endsWith('-001'));
if (!ev) { console.error('Khong thay SK-<nam>-001 — da seed CSDL test chua?'); process.exit(2); }
const EV = ev.id;

const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const choXong = (page) =>
  page.waitForFunction(() => document.querySelectorAll('.ant-skeleton, .ant-spin-spinning').length === 0, null, { timeout: 20000 });
const nut = (page, ten) => page.locator('button').filter({ hasText: new RegExp(`^${ten}$`) });
const chu = async (page) => (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');

async function vao(email, duong) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true, acceptDownloads: true });
  const page = await ctx.newPage();
  const loi = [];
  page.on('pageerror', (e) => loi.push(e.message));
  await page.goto(`${BASE}/login`);
  await page.fill('#dn-email', email);
  await page.fill('input[type="password"]', '123456');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
  await page.goto(`${BASE}${duong}`);
  await choXong(page);
  return { ctx, page, loi };
}

console.log('--- 1. Truong ban: ban to chuc da co 2 thanh vien (seed) ---');
{
  const { ctx, page } = await vao(LEAD, `/organizer/events/${EV}?tab=members`);
  await page.getByText('Trần Văn Vận Hành').first().waitFor({ timeout: 15000 });
  const t = await chu(page);
  khang(t.includes('Trần Văn Vận Hành') && t.includes('Lê Thị Mời Khách'), 'Truong ban: the Ban to chuc co 2 thanh vien seed');
  khang(t.includes('Nhóm Quản lý sự kiện') && t.includes('Nhóm Mời khách'), 'Truong ban: dung nhom cua tung nguoi');
  await chup(page, 'THAT_01_Lead_BanToChuc');
  await ctx.close();
}

console.log('--- 2. Nhom Moi khach: them khach moi, xem trang thai, bi chan o man check-in ---');
{
  const { ctx, page } = await vao(GUESTS, `/organizer/events/${EV}/checkin`);
  await page.getByText('Không có quyền truy cập check-in').waitFor({ timeout: 15000 });
  khang(true, 'GUESTS mo man check-in: trang bao khong co quyen');
  await page.goto(`${BASE}/organizer/events/${EV}?tab=invitations`);
  await choXong(page);
  for (const [ten, email] of [[TEN_KHACH, KHACH], ['Đại Biểu Giả', MOI_DANG_KY]]) {
    // Chay lai sau khi seed: seed khong xoa khach moi, nen dong da co thi bo qua (them lai se 409).
    if ((await page.locator('.ant-table-row').filter({ hasText: email }).count()) > 0) continue;
    await nut(page, 'Thêm khách mời').click();
    const modal = page.locator('.ant-modal').filter({ hasText: 'Thêm' });
    await modal.waitFor();
    const o = modal.locator('input');
    await o.nth(0).fill(ten);
    await o.nth(1).fill(email);
    await o.nth(2).fill('Cơ quan giả lập');
    await modal.locator('.ant-btn-primary').click();
    await modal.waitFor({ state: 'hidden', timeout: 15000 });
  }
  await page.locator('.ant-table-row').filter({ hasText: MOI_DANG_KY }).waitFor({ timeout: 15000 });
  const dongKhach = await page.locator('.ant-table-row').filter({ hasText: KHACH }).innerText();
  const dongMoi = await page.locator('.ant-table-row').filter({ hasText: MOI_DANG_KY }).innerText();
  khang(dongKhach.includes('Đã đăng ký'), `khach moi da dang ky -> "Đã đăng ký" (${dongKhach.replace(/\s+/g, ' ')})`);
  khang(dongMoi.includes('Đã mời'), 'khach moi chua dang ky -> "Đã mời"');
  await chup(page, 'THAT_02_Guests_KhachMoi');
  await ctx.close();
}

console.log('--- 3. Bieu mau /dk: dai bieu tu dang ky, tick dong y nhan email ---');
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/dk/${EV}`);
  await page.locator('#dkl-fullName').waitFor({ timeout: 15000 });
  khang(!(await page.locator('#dkl-contactConsent').isChecked()), '/dk: o dong y chua tick san');
  await page.fill('#dkl-fullName', 'Đại Biểu Giả');
  await page.fill('#dkl-email', MOI_DANG_KY);
  await page.fill('#dkl-organization', 'Cơ quan giả lập');
  await page.locator('#dkl-contactConsent').check();
  await nut(page, 'Gửi đăng ký').click();
  await page.getByText('Đã đăng ký thành công').waitFor({ timeout: 15000 });
  khang(true, '/dk: dang ky thanh cong (backend that)');
  await chup(page, 'THAT_03_DangKy_DongY');
  await ctx.close();
}

console.log('--- 4. Nhom Quan ly: mo phien, ket thuc, check-in thu cong cho khach ---');
{
  const { ctx, page, loi } = await vao(OPS, `/organizer/events/${EV}`);
  khang((await nut(page, 'Sửa').count()) === 0, 'OPS: khong co nut Sua');
  khang((await page.locator('th').filter({ hasText: 'Email' }).count()) === 0, 'OPS: bang dang ky khong co cot Email (backend tra null)');
  await nut(page, 'Mở phiên check-in').click();
  await page.locator('.ant-modal .ant-btn-primary').click();
  // Mo phien xong giao dien tu chuyen sang man check-in (hoac hien nut "Vao man hinh check-in").
  await page.waitForFunction(() => location.pathname.endsWith('/checkin') || document.body.innerText.includes('Vào màn hình check-in'), null, { timeout: 15000 });
  khang(true, 'OPS: mo phien thanh cong');
  await page.goto(`${BASE}/organizer/events/${EV}/results`);
  await choXong(page);
  await nut(page, 'Kết thúc phiên').first().click();
  await page.locator('.ant-modal').getByRole('button', { name: 'Kết thúc phiên' }).click();
  await page.getByText('Rà soát trước khi xác nhận').waitFor({ timeout: 15000 });
  khang((await nut(page, 'Xác nhận danh sách').count()) === 0, 'OPS: khong co nut Xac nhan danh sach');
  await nut(page, 'Check-in thủ công').click();
  const m = page.locator('.ant-modal').filter({ hasText: 'Check-in thủ công' });
  await m.waitFor();
  await m.locator('.ant-select').nth(0).click();
  await page.keyboard.type('Lê Khách');
  await page.locator('.ant-select-item-option').filter({ hasText: TEN_KHACH }).first().click();
  await m.locator('.ant-select').nth(1).click();
  // Chon theo CHU: danh sach tha xuong cua o nguoi tham gia van con trong DOM luc dang dong.
  await page.locator('.ant-select-item-option').filter({ hasText: 'Người quản lý chủ động chọn' }).last().click();
  await m.locator('textarea').fill('Khách quên mang điện thoại, ban tổ chức xác nhận');
  await nut(m, 'Ghi nhận').click();
  await m.waitFor({ state: 'hidden', timeout: 15000 });
  const dong = await page.locator('.ant-table-row').filter({ hasText: TEN_KHACH }).innerText();
  khang(dong.includes('Có mặt') && dong.includes('Thủ công'), `OPS: khach co mat, nguon Thu cong (${dong.replace(/\s+/g, ' ')})`);
  khang(loi.length === 0, `OPS: khong loi trang (${loi.join(' | ')})`);
  await chup(page, 'THAT_04_Ops_ThuCong');
  await ctx.close();
}

console.log('--- 5. Nhom Moi khach: phat qua, trang thai khach moi doi theo ---');
{
  const { ctx, page } = await vao(GUESTS, `/organizer/events/${EV}?tab=gifts`);
  await page.fill('input[placeholder="Tìm kiếm theo họ tên, đơn vị..."]', TEN_KHACH);
  const dong = page.locator('.ant-table-row').filter({ hasText: TEN_KHACH });
  await dong.waitFor({ timeout: 15000 });
  await nut(dong, 'Đánh dấu đã nhận').click();
  await page.locator('.ant-table-row').filter({ hasText: 'Đã nhận lúc' }).waitFor({ timeout: 15000 });
  khang((await chu(page)).includes('Đã phát 1'), 'GUESTS: phat qua -> Da phat 1');
  await chup(page, 'THAT_05_Guests_PhatQua');
  await page.goto(`${BASE}/organizer/events/${EV}?tab=invitations`);
  await choXong(page);
  const dongKhach = await page.locator('.ant-table-row').filter({ hasText: KHACH }).innerText();
  khang(dongKhach.includes('Đã nhận quà'), 'GUESTS: khach moi chuyen sang "Đã nhận quà"');
  await ctx.close();
}

console.log('--- 6. Truong ban xac nhan phien; Nhom Moi khach xuat co email va danh sach lien he ---');
{
  const { ctx, page } = await vao(LEAD, `/organizer/events/${EV}/results`);
  await nut(page, 'Xác nhận danh sách').click();
  await page.locator('.ant-modal .ant-btn-primary').click();
  await page.getByText('Danh sách đã được xác nhận').waitFor({ timeout: 15000 });
  khang(true, 'Truong ban: xac nhan phien thanh cong');
  await chup(page, 'THAT_06_Lead_XacNhan');
  await ctx.close();
}
{
  const { ctx, page } = await vao(GUESTS, `/organizer/reports?eventId=${EV}`);
  await nut(page, 'Danh sách liên hệ').waitFor({ timeout: 15000 });
  const [taiLH] = await Promise.all([page.waitForEvent('download'), nut(page, 'Danh sách liên hệ').click()]);
  const lienHe = await (await import('node:fs')).promises.readFile(await taiLH.path(), 'utf8');
  khang(lienHe.includes(MOI_DANG_KY), 'GUESTS: Danh sach lien he co dai bieu vua tick dong y');
  khang(!lienHe.includes(KHACH), 'GUESTS: Danh sach lien he KHONG co nguoi chua dong y');
  const [taiE] = await Promise.all([page.waitForEvent('download'), nut(page, 'Xuất có email').click()]);
  const coEmail = await (await import('node:fs')).promises.readFile(await taiE.path(), 'utf8');
  khang(coEmail.split('\n')[0].includes('Họ tên,Email'), 'GUESTS: file xuat co cot Email sau Ho ten');
  await chup(page, 'THAT_07_Guests_Xuat');
  await ctx.close();
}
{
  const { ctx, page } = await vao(OPS, `/organizer/reports?eventId=${EV}`);
  await nut(page, 'Xuất danh sách').waitFor({ timeout: 15000 });
  khang((await nut(page, 'Xuất có email').count()) === 0 && (await nut(page, 'Danh sách liên hệ').count()) === 0,
    'OPS: khong co nut Xuat co email / Danh sach lien he (doi chung: GUESTS co)');
  await ctx.close();
}

await browser.close();
ketThuc('that-ban-to-chuc');
