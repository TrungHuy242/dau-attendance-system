// Bo kiem Ban to chuc su kien: MH-20 (Cot tu cach), MH-22 (Tong quan, The Ban to chuc), MH-23 (Phan quyen), MH-24 (Ket qua).
// Anh chup tien to BTC_. Chay: node e2e/ban-to-chuc.mjs
import { BASE, BOC_STREAM, choBang, chu, chup, ketThuc, khang, loiThat, moTrang, moTrinhDuyet, QL } from './lib/chung.mjs';

const browser = await moTrinhDuyet();
const QL_OPS = 'quanly.vanhanh@dau.edu.vn';
const QL_GUESTS = 'quanly.moikhach@dau.edu.vn';

const choXong = (page) =>
  page.waitForFunction(() => document.querySelectorAll('.ant-skeleton, .ant-spin-spinning').length === 0, null, { timeout: 20000 });
const sach = (loi, ten) => khang(loiThat(loi).length === 0, `${ten}: console sach (${loiThat(loi).join(' | ')})`);

console.log('--- MH-20 Su kien toi quan ly: nhan Tu cach duoi ten su kien ---');
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer' });
  await choBang(page);
  const t = await chu(page);
  khang(t.includes('Trưởng ban') && !t.includes('Tư cách'), 'MH-20: nhan "Trưởng ban" duoi ten su kien, khong con cot Tu cach rieng');
  await chup(page, 'BTC_01_MH20_CotTuCach');
  sach(loi, 'MH-20');
  await ctx.close();
}

console.log('--- MH-22 Tong quan: 3 tu cach (Truong ban, OPERATIONS, GUESTS) ---');
{
  // 1. Truong ban (QL) tren ev-01
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-01' });
  await choXong(page);
  await choBang(page);
  await page.locator('button').filter({ hasText: /^Sửa$/ }).first().waitFor({ timeout: 10000 });
  khang((await page.locator('button').filter({ hasText: /^Sửa$/ }).count()) > 0, 'MH-22 Truong ban: co nut Sua');
  khang((await page.locator('th').filter({ hasText: 'Email' }).count()) > 0, 'MH-22 Truong ban: bang dang ky co cot Email');
  await chup(page, 'BTC_02_MH22_Overview_Lead');
  sach(loi, 'MH-22 Lead');
  await ctx.close();
}
{
  // 2. OPERATIONS tren ev-01
  const { ctx, page, loi } = await moTrang(browser, { email: QL_OPS, vao: '/organizer/events/ev-01' });
  await choXong(page);
  await choBang(page);
  khang((await page.locator('button').filter({ hasText: /^Sửa$/ }).count()) === 0, 'MH-22 OPERATIONS: khong co nut Sua');
  khang((await page.getByRole('button', { name: 'Vào màn hình check-in' }).count()) > 0, 'MH-22 OPERATIONS: co nut Vao man hinh check-in');
  khang((await page.locator('th').filter({ hasText: 'Email' }).count()) === 0, 'MH-22 OPERATIONS: bang dang ky KHONG co cot Email');
  await chup(page, 'BTC_03_MH22_Overview_Ops');
  sach(loi, 'MH-22 Ops');
  await ctx.close();
}
{
  // 3. GUESTS tren ev-01
  const { ctx, page, loi } = await moTrang(browser, { email: QL_GUESTS, vao: '/organizer/events/ev-01' });
  await choXong(page);
  await choBang(page);
  khang((await page.locator('button').filter({ hasText: /^Sửa$/ }).count()) === 0, 'MH-22 GUESTS: khong co nut Sua');
  khang((await page.getByRole('button', { name: 'Vào màn hình check-in' }).count()) === 0, 'MH-22 GUESTS: khong co nut Vao man hinh check-in');
  khang((await page.locator('th').filter({ hasText: 'Email' }).count()) > 0, 'MH-22 GUESTS: bang dang ky CÓ cot Email');
  await chup(page, 'BTC_04_MH22_Overview_Guests');
  sach(loi, 'MH-22 Guests');
  await ctx.close();
}

console.log('--- MH-22 The Ban to chuc ---');
{
  // Truong ban: co form them, dong Truong ban, bang doi nhom va nut xoa
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-01?tab=members' });
  await choXong(page);
  const t = await chu(page);
  khang(t.includes('Trưởng ban: Nguyễn Hữu Giảng'), 'MH-22 Members Truong ban: co dong Truong ban');
  khang((await page.getByRole('button', { name: 'Thêm thành viên' }).count()) > 0, 'MH-22 Members Truong ban: co nut Them thanh vien');
  khang((await page.getByRole('button', { name: 'Bỏ khỏi ban tổ chức' }).count()) > 0, 'MH-22 Members Truong ban: co nut Bo khoi ban to chuc');
  await chup(page, 'BTC_05_MH22_Members_Lead');
  sach(loi, 'MH-22 Members Lead');
  await ctx.close();
}
{
  // OPERATIONS: chi xem bang thanh vien, khong co form them, khong co nut sua/xoa
  const { ctx, page, loi } = await moTrang(browser, { email: QL_OPS, vao: '/organizer/events/ev-01?tab=members' });
  await choXong(page);
  khang((await page.getByRole('button', { name: 'Thêm thành viên' }).count()) === 0, 'MH-22 Members Ops: khong co nut Them thanh vien');
  khang((await page.getByRole('button', { name: 'Bỏ khỏi ban tổ chức' }).count()) === 0, 'MH-22 Members Ops: khong co nut Bo khoi ban to chuc');
  const t = await chu(page);
  khang(t.includes('Nhóm Quản lý sự kiện') && t.includes('Nhóm Mời khách'), 'MH-22 Members Ops: nhom hien bang chu');
  await chup(page, 'BTC_06_MH22_Members_Ops');
  sach(loi, 'MH-22 Members Ops');
  await ctx.close();
}
{
  // Su kien khong co thanh vien (ev-02 cua QL): hien EmptyState
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-02?tab=members' });
  await choXong(page);
  const t = await chu(page);
  khang(t.includes('Chưa có thành viên'), 'MH-22 Members rong: hien "Chưa có thành viên"');
  await chup(page, 'BTC_07_MH22_Members_Empty');
  sach(loi, 'MH-22 Members Empty');
  await ctx.close();
}
{
  // Trang thai Dang tai (Skeleton): lam cham request members
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-01' });
  await page.evaluate(() => window.__mock.cham('/events/ev-01/members', 5000));
  await page.getByRole('tab', { name: 'Ban tổ chức' }).click();
  await page.locator('.ant-skeleton').first().waitFor({ timeout: 10000 });
  khang((await page.locator('.ant-skeleton').count()) > 0, 'MH-22 Members loading: co Skeleton');
  await chup(page, 'BTC_08_MH22_Members_Loading');
  await page.evaluate(() => window.__mock.thoi());
  await choXong(page);
  sach(loi, 'MH-22 Members Loading');
  await ctx.close();
}
{
  // Trang thai Loi (ErrorState): ep loi request members
  const { ctx, page } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-01' });
  await page.evaluate(() => window.__mock.loi('/events/ev-01/members', 500));
  await page.getByRole('tab', { name: 'Ban tổ chức' }).click();
  await page.getByRole('button', { name: 'Thử lại' }).waitFor({ timeout: 15000 });
  const t = await chu(page);
  khang(t.includes('Không tải được danh sách ban tổ chức') && (await page.getByRole('button', { name: 'Thử lại' }).count()) > 0, 'MH-22 Members error: co loi va nut Thu lai');
  await chup(page, 'BTC_09_MH22_Members_Error');
  await page.evaluate(() => window.__mock.thoi());
  await ctx.close();
}

console.log('--- MH-23 Recognition: GUESTS bi chan ---');
{
  // GUESTS mo thang /organizer/events/ev-01/checkin: trang bao khong co quyen, 0 lan goi getUserMedia
  const { ctx, page, loi } = await moTrang(browser, {
    email: QL_GUESTS,
    vao: '/organizer/events/ev-01/checkin',
    them: [BOC_STREAM],
  });
  await page.getByRole('button', { name: 'Chi tiết sự kiện' }).waitFor({ timeout: 15000 });
  const t = await chu(page);
  khang(t.includes('Không có quyền truy cập check-in') && t.includes('Nhóm Mời khách'), 'MH-23 GUESTS: co thong bao khong co quyen');
  const soStream = await page.evaluate(() => window.__streams?.length ?? 0);
  khang(soStream === 0, `MH-23 GUESTS: 0 lan goi getUserMedia (${soStream})`);
  await chup(page, 'BTC_10_MH23_Forbidden_Guests');
  sach(loi, 'MH-23 Guests');
  await ctx.close();
}

console.log('--- MH-22 Truong ban them thanh vien qua giao dien (ev-07 chua dien ra) ---');
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-07?tab=members' });
  await choXong(page);
  khang((await chu(page)).includes('Chưa có thành viên'), 'Them TV: truoc khi them, the rong');
  const nutThem = page.getByRole('button', { name: 'Thêm thành viên' });
  khang(await nutThem.isDisabled(), 'Them TV: chua chon nguoi thi nut Them khoa');
  const oTim = page.locator('.ant-select-show-search').first();
  await oTim.click();
  await page.keyboard.type('quanly.moi');
  const luaChon = page.locator('.ant-select-item-option').filter({ hasText: 'quanly.moi@dau.edu.vn' });
  await luaChon.first().waitFor({ timeout: 10000 });
  // Truong ban va thanh vien da co khong duoc nam trong goi y (BR-51).
  const goiY = await page.locator('.ant-select-item-option').allInnerTexts();
  khang(!goiY.some((x) => x.includes('quanly.nguyen@')), `Them TV: goi y khong co Truong ban (${goiY.join(' / ')})`);
  await luaChon.first().click();
  await page.locator('.ant-select').nth(1).click();
  await page.locator('.ant-select-item-option').filter({ hasText: 'Nhóm Mời khách' }).last().click();
  await nutThem.click();
  await page.locator('.ant-table-row').filter({ hasText: 'Nhóm Mời khách' }).first().waitFor({ timeout: 10000 });
  const hang = await page.locator('.ant-table-row').allInnerTexts();
  khang(hang.length === 1, `Them TV: bang co dung 1 dong moi (${hang.length})`);
  await chup(page, 'BTC_12_MH22_Members_DaThem');
  sach(loi, 'Them TV');
  await ctx.close();
}

console.log('--- MH-24 Results: phien DA DONG, xem theo tu cach (cung mot tab, db mock giu qua dang xuat) ---');
{
  const NUT_XAC_NHAN = 'Xác nhận danh sách';
  const NUT_THU_CONG = 'Check-in thủ công';
  // So theo CHU HIEN tren nut, khop tron chuoi. Khong dung getByRole name: nut AntD co icon nen ten truy cap la
  // "poweroff Ket thuc phien" -> `exact` khong bao gio khop va moi khang dinh "khong co nut" deu xanh vo nghia.
  const nut = (page, ten) => page.locator('button').filter({ hasText: new RegExp(`^${ten}$`) });
  const dem = (page, ten) => nut(page, ten).count();
  const doiNguoi = async (page, email) => {
    await page.locator('header span[role="button"]').click();
    await page.getByText('Đăng xuất', { exact: true }).click();
    await page.waitForURL((u) => u.pathname === '/login');
    await page.fill('#dn-email', email);
    await page.fill('input[type="password"]', '123456');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/login'));
    await page.goto(`${BASE}/organizer/events/ev-01/results`);
    await choXong(page);
  };

  // GUESTS xem phien con MO truoc: khong co nut ket thuc / ve check-in.
  const { ctx, page, loi } = await moTrang(browser, { email: QL_GUESTS, vao: '/organizer/events/ev-01/results' });
  await choXong(page);
  await page.getByText('Phiên vẫn đang mở').waitFor({ timeout: 10000 });
  khang((await dem(page, 'Kết thúc phiên')) === 0, 'MH-24 GUESTS phien mo: khong co nut Ket thuc phien');
  khang((await dem(page, 'Về màn hình check-in')) === 0, 'MH-24 GUESTS phien mo: khong co nut Ve man hinh check-in');
  await chup(page, 'BTC_11_MH24_Review_Guests');

  // Truong ban ket thuc phien -> doi chung duong: CO ca hai nut.
  await doiNguoi(page, QL);
  await nut(page, 'Kết thúc phiên').first().click();
  await page.locator('.ant-modal').getByRole('button', { name: 'Kết thúc phiên' }).click();
  await page.getByText('Rà soát trước khi xác nhận').waitFor({ timeout: 15000 });
  khang((await dem(page, NUT_XAC_NHAN)) === 1, 'MH-24 Truong ban phien dong: CO nut Xac nhan danh sach (doi chung)');
  khang((await dem(page, NUT_THU_CONG)) === 1, 'MH-24 Truong ban phien dong: CO nut Check-in thu cong (doi chung)');

  await doiNguoi(page, QL_OPS);
  await page.getByText('Rà soát trước khi xác nhận').waitFor({ timeout: 15000 });
  khang((await dem(page, NUT_XAC_NHAN)) === 0, 'MH-24 OPERATIONS phien dong: KHONG co nut Xac nhan danh sach');
  khang((await dem(page, NUT_THU_CONG)) === 1, 'MH-24 OPERATIONS phien dong: CO nut Check-in thu cong');
  khang((await dem(page, 'Check-in')) > 0, 'MH-24 OPERATIONS phien dong: CO nut Check-in tren dong vang (doi chung)');
  await chup(page, 'BTC_13_MH24_Closed_Ops');

  await doiNguoi(page, QL_GUESTS);
  await page.getByText('Rà soát trước khi xác nhận').waitFor({ timeout: 15000 });
  khang((await dem(page, NUT_XAC_NHAN)) === 0, 'MH-24 GUESTS phien dong: KHONG co nut Xac nhan danh sach');
  khang((await dem(page, NUT_THU_CONG)) === 0, 'MH-24 GUESTS phien dong: KHONG co nut Check-in thu cong');
  khang((await dem(page, 'Check-in')) === 0, 'MH-24 GUESTS phien dong: KHONG co nut Check-in tren dong');
  await chup(page, 'BTC_14_MH24_Closed_Guests');
  sach(loi, 'MH-24');
  await ctx.close();
}

console.log('--- MH-22 The Khach moi (T6a) ---');
{
  // 1. Truong ban xem the Khach moi: co bo dem, bang khach moi, co cot Email, co nut Them va Nhap
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-01?tab=invitations' });
  await choXong(page);
  await choBang(page);
  const t = await chu(page);
  khang(t.includes('Tổng số khách mời') && t.includes('Đã mời') && t.includes('Đã nhận quà'), 'MH-22 Invitations Lead: co bo dem 4 trang thai');
  khang((await page.locator('th').filter({ hasText: 'Email' }).count()) > 0, 'MH-22 Invitations Lead: bang CO cot Email (doi chung)');
  const nutThem = page.locator('button').filter({ hasText: /^Thêm khách mời$/ });
  const nutNhap = page.locator('button').filter({ hasText: /^Nhập danh sách$/ });
  khang((await nutThem.count()) === 1, 'MH-22 Invitations Lead: co nut Them khach moi (doi chung)');
  khang((await nutNhap.count()) === 1, 'MH-22 Invitations Lead: co nut Nhap danh sach (doi chung)');
  await chup(page, 'BTC_20_MH22_Invitations_Lead');
  sach(loi, 'MH-22 Invitations Lead');
  await ctx.close();
}
{
  // 2. OPERATIONS xem the Khach moi: chi xem, KHONG cot Email, KHONG nut Them, KHONG nut Nhap
  const { ctx, page, loi } = await moTrang(browser, { email: QL_OPS, vao: '/organizer/events/ev-01?tab=invitations' });
  await choXong(page);
  await choBang(page);
  khang((await page.locator('th').filter({ hasText: 'Email' }).count()) === 0, 'MH-22 Invitations Ops: bang KHONG co cot Email');
  const nutThem = page.locator('button').filter({ hasText: /^Thêm khách mời$/ });
  const nutNhap = page.locator('button').filter({ hasText: /^Nhập danh sách$/ });
  khang((await nutThem.count()) === 0, 'MH-22 Invitations Ops: KHONG co nut Them khach moi');
  khang((await nutNhap.count()) === 0, 'MH-22 Invitations Ops: KHONG co nut Nhap danh sach');
  await chup(page, 'BTC_21_MH22_Invitations_Ops');
  sach(loi, 'MH-22 Invitations Ops');
  await ctx.close();
}
{
  // 3. GUESTS them mot khach qua form -> dong moi hien "Da moi"
  const { ctx, page, loi } = await moTrang(browser, { email: QL_GUESTS, vao: '/organizer/events/ev-01?tab=invitations' });
  await choXong(page);
  await choBang(page);
  await page.locator('button').filter({ hasText: /^Thêm khách mời$/ }).click();
  await page.locator('.ant-modal').waitFor({ timeout: 10000 });
  await page.fill('input[placeholder="Ví dụ: TS. Nguyễn Văn A"]', 'Khách Mời E2E Mới');
  await page.fill('input[placeholder="nguyenvana@example.test"]', 'e2e.khach@truong-ngoai.test');
  await page.fill('input[placeholder="Ví dụ: Viện Nghiên cứu Đô thị"]', 'Công ty E2E (giả lập)');
  await page.fill('textarea[placeholder="Ghi chú thêm nếu có"]', 'Ghi chú thử nghiệm E2E');
  await page.locator('.ant-modal').locator('button').filter({ hasText: /^Thêm khách mời$/ }).click();
  await page.locator('.ant-table-row').filter({ hasText: 'Khách Mời E2E Mới' }).first().waitFor({ timeout: 10000 });
  const rowText = await page.locator('.ant-table-row').filter({ hasText: 'Khách Mời E2E Mới' }).first().innerText();
  khang(rowText.includes('Đã mời'), 'MH-22 Invitations Guests: them thanh cong, hien "Đã mời"');
  await chup(page, 'BTC_22_MH22_Invitations_Guests_Added');
  sach(loi, 'MH-22 Invitations Guests Add');
  await ctx.close();
}
{
  // 4. Nhap CSV bang setInputFiles voi file tao luc chay trong thu muc tam (os.tmpdir)
  const os = await import('node:os');
  const fs = await import('node:fs');
  const path = await import('node:path');
  const tmpCsv = path.join(os.tmpdir(), `e2e_inv_${Date.now()}.csv`);
  fs.writeFileSync(
    tmpCsv,
    'Họ và tên,Email,Đơn vị,Ghi chú\nKhách CSV E2E,csv.e2e@truong-ngoai.test,Đơn vị CSV,Test\nKhách Trùng Seed,sv.2100000001@dau.edu.vn,ĐH Kiến Trúc,Trùng inv-01\n',
    'utf-8',
  );

  const { ctx, page, loi } = await moTrang(browser, { email: QL_GUESTS, vao: '/organizer/events/ev-01?tab=invitations' });
  await choXong(page);
  await choBang(page);
  await page.locator('button').filter({ hasText: /^Nhập danh sách$/ }).click();
  await page.locator('.ant-modal').waitFor({ timeout: 10000 });
  await page.locator('.ant-modal input[type="file"]').setInputFiles(tmpCsv);
  await page.locator('.ant-modal .ant-alert-info').waitFor({ timeout: 10000 });
  await page.locator('.ant-modal').locator('button').filter({ hasText: /^Tải lên danh sách$/ }).click();
  await page.locator('.ant-modal .ant-alert-warning, .ant-modal .ant-alert-success').first().waitFor({ timeout: 15000 });
  const alertText = await page.locator('.ant-modal').innerText();
  khang(alertText.includes('Đã thêm thành công 1 khách mời. Bỏ qua 1 dòng.'), 'MH-22 Import CSV: co thong ke thanh cong va bo qua');
  khang(alertText.includes('Email đã tồn tại trong danh sách khách mời'), 'MH-22 Import CSV: neu ro ly do dong trung (cau cua backend)');
  await chup(page, 'BTC_23_MH22_Invitations_Import_Result');
  try {
    fs.unlinkSync(tmpCsv);
  } catch {
    /* bo qua */
  }
  sach(loi, 'MH-22 Import CSV');
  await ctx.close();
}

{
  // 5. Trang thai rong the Khach moi (ev-02 khong co khach moi)
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-02?tab=invitations' });
  await choXong(page);
  const t = await chu(page);
  khang(t.includes('Chưa có khách mời nào trong danh sách.'), 'MH-22 Invitations rong: hien thong bao rong');
  await chup(page, 'BTC_24_MH22_Invitations_Empty');
  sach(loi, 'MH-22 Invitations Empty');
  await ctx.close();
}
{
  // 6. Dang tai the Khach moi: lam cham request
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-01' });
  await page.evaluate(() => window.__mock.cham('/events/ev-01/invitations', 5000));
  await page.getByRole('tab', { name: 'Khách mời' }).click();
  await page.locator('.ant-skeleton').first().waitFor({ timeout: 10000 });
  khang((await page.locator('.ant-skeleton').count()) > 0, 'MH-22 Invitations loading: co Skeleton');
  await chup(page, 'BTC_25_MH22_Invitations_Loading');
  await page.evaluate(() => window.__mock.thoi());
  await choXong(page);
  sach(loi, 'MH-22 Invitations Loading');
  await ctx.close();
}
{
  // 7. Loi the Khach moi: ep loi request
  const { ctx, page } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-01' });
  await page.evaluate(() => window.__mock.loi('/events/ev-01/invitations', 500));
  await page.getByRole('tab', { name: 'Khách mời' }).click();
  await page.getByRole('button', { name: 'Thử lại' }).waitFor({ timeout: 15000 });
  const t = await chu(page);
  khang(t.includes('Không tải được danh sách khách mời') && (await page.getByRole('button', { name: 'Thử lại' }).count()) > 0, 'MH-22 Invitations error: co loi va nut Thu lai');
  await chup(page, 'BTC_26_MH22_Invitations_Error');
  await page.evaluate(() => window.__mock.thoi());
  await ctx.close();
}

console.log('--- MH-22 The Qua tang (T6a) ---');
{
  // 1. GUESTS danh dau phat qua va bo danh dau co ly do
  const { ctx, page, loi } = await moTrang(browser, { email: QL_GUESTS, vao: '/organizer/events/ev-01?tab=gifts' });
  await choXong(page);
  await choBang(page);

  // Dong "Vang" co san trong seed: Ly Thanh Dat (u-sv-036) da nhan qua roi ket qua bi sua thanh vang (docs/08 #14).
  // Khop backend: nguoi vang CHUA nhan qua khong co dong, nen khong tu che du lieu bang token gia nua.
  await page.fill('input[placeholder="Tìm kiếm theo họ tên, đơn vị..."]', 'Lý Thành Đạt');
  await page.waitForTimeout(300);

  // Dong Vang khong co nut danh dau — doi chung dong Co mat co nut
  const dongVang = page.locator('.ant-table-row').filter({ hasText: 'Vắng' }).first();
  await dongVang.waitFor({ timeout: 10000 });
  khang((await dongVang.locator('button').filter({ hasText: /^Đánh dấu đã nhận$/ }).count()) === 0, 'MH-22 Gifts: dong Vang KHONG co nut danh dau');
  khang((await dongVang.locator('button').filter({ hasText: /^Bỏ đánh dấu$/ }).count()) === 1, 'MH-22 Gifts: dong Vang (da nhan) CO nut Bo danh dau (doi chung cot thao tac co hien)');

  // 2. Chon mot nguoi Co mat chua nhan (Lê Thị Quỳnh Như) de danh dau va bo danh dau
  await page.fill('input[placeholder="Tìm kiếm theo họ tên, đơn vị..."]', 'Quỳnh Như');
  await page.waitForTimeout(300);

  const dongCoMatChuaNhan = page.locator('.ant-table-row').filter({ hasText: 'Có mặt' }).filter({ hasText: 'Chưa nhận' }).first();
  await dongCoMatChuaNhan.waitFor({ timeout: 10000 });
  const nutDanhDau = dongCoMatChuaNhan.locator('button').filter({ hasText: /^Đánh dấu đã nhận$/ });
  khang((await nutDanhDau.count()) === 1, 'MH-22 Gifts: dong Co mat chua nhan CO nut danh dau (doi chung)');

  // Bam danh dau phat qua
  await nutDanhDau.click();
  await page.locator('.ant-table-row').filter({ hasText: 'Đã nhận lúc' }).first().waitFor({ timeout: 10000 });
  await chup(page, 'BTC_27_MH22_Gifts_Marked');

  // Bo danh dau co ly do
  const nutBo = page.locator('.ant-table-row').filter({ hasText: 'Đã nhận lúc' }).first().locator('button').filter({ hasText: /^Bỏ đánh dấu$/ });
  await nutBo.click();
  await page.locator('.ant-modal').waitFor({ timeout: 10000 });
  await page.fill('textarea[placeholder="Nhập lý do bỏ đánh dấu..."]', 'Bỏ đánh dấu quà thử nghiệm E2E');
  await page.locator('.ant-modal').locator('button').filter({ hasText: /^Bỏ đánh dấu$/ }).click();
  await page.locator('.ant-table-row').filter({ hasText: 'Chưa nhận' }).first().waitFor({ timeout: 10000 });
  await chup(page, 'BTC_28_MH22_Gifts_Revoked');

  sach(loi, 'MH-22 Gifts Actions');
  await ctx.close();
}
{
  // 2. OPERATIONS khong co the Qua — doi chung Truong ban co
  const { ctx, page, loi } = await moTrang(browser, { email: QL_OPS, vao: '/organizer/events/ev-01' });
  await choXong(page);
  khang((await page.getByRole('tab', { name: 'Quà tặng' }).count()) === 0, 'MH-22 Gifts Ops: KHONG co the Qua tang');

  // Thu mo bang URL query ?tab=gifts -> phai tu ve overview
  await page.goto(`${BASE}/organizer/events/ev-01?tab=gifts`);
  await choXong(page);
  await page.waitForURL((u) => !u.search.includes('tab=gifts'), { timeout: 5000 }).catch(() => {});
  khang(!page.url().includes('tab=gifts'), 'MH-22 Gifts Ops: mo url ?tab=gifts tu ve overview');
  await chup(page, 'BTC_29_MH22_Gifts_Ops_NoTab');
  sach(loi, 'MH-22 Gifts Ops NoTab');
  await ctx.close();
}
{
  // 3. Su kien chua bat qua (ev-02): the bao ro bang chu
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-02?tab=gifts' });
  await choXong(page);
  const t = await chu(page);
  khang(t.includes('Sự kiện chưa bật tính năng quà tặng'), 'MH-22 Gifts chua bat: bao ro bang chu');
  await chup(page, 'BTC_30_MH22_Gifts_NotEnabled');
  sach(loi, 'MH-22 Gifts NotEnabled');
  await ctx.close();
}
{
  // 4. Dang tai the Qua tang: lam cham request
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-01' });
  await page.evaluate(() => window.__mock.cham('/events/ev-01/gifts', 5000));
  await page.getByRole('tab', { name: 'Quà tặng' }).click();
  await page.locator('.ant-skeleton').first().waitFor({ timeout: 10000 });
  khang((await page.locator('.ant-skeleton').count()) > 0, 'MH-22 Gifts loading: co Skeleton');
  await chup(page, 'BTC_31_MH22_Gifts_Loading');
  await page.evaluate(() => window.__mock.thoi());
  await choXong(page);
  sach(loi, 'MH-22 Gifts Loading');
  await ctx.close();
}
{
  // 5. Loi the Qua tang: ep loi request
  const { ctx, page } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-01' });
  await page.evaluate(() => window.__mock.loi('/events/ev-01/gifts', 500));
  await page.getByRole('tab', { name: 'Quà tặng' }).click();
  await page.getByRole('button', { name: 'Thử lại' }).waitFor({ timeout: 15000 });
  const t = await chu(page);
  khang(t.includes('Không tải được danh sách quà tặng') && (await page.getByRole('button', { name: 'Thử lại' }).count()) > 0, 'MH-22 Gifts error: co loi va nut Thu lai');
  await chup(page, 'BTC_32_MH22_Gifts_Error');
  await page.evaluate(() => window.__mock.thoi());
  await ctx.close();
}

console.log('--- T6b: MH-21 Cấu hình quà tặng ---');
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/new' });
  await choXong(page);

  // Lúc đầu chưa tick "Có quà tặng" -> ô số lượng quà ẩn
  const chkHasGifts = page.locator('#sk-hasGifts');
  await chkHasGifts.waitFor({ timeout: 10000 });
  khang(!(await chkHasGifts.isChecked()), 'MH-21: Checkbox Có quà tặng chưa tick');
  khang((await page.locator('#sk-giftQuantity').count()) === 0, 'MH-21: Ô số lượng quà ẩn khi chưa tick');
  await chup(page, 'BTC_41_MH21_Gift_Fields_Hidden');

  // Tick vào "Có quà tặng" -> hiện ô số lượng quà
  await chkHasGifts.check();
  await page.locator('#sk-giftQuantity').waitFor({ timeout: 5000 });
  khang((await page.locator('#sk-giftQuantity').count()) > 0, 'MH-21: Hiện ô số lượng quà khi tick');
  await chup(page, 'BTC_40_MH21_Gift_Fields_Shown');

  // Bỏ tick -> ô số lượng lại ẩn
  await chkHasGifts.uncheck();
  khang((await page.locator('#sk-giftQuantity').count()) === 0, 'MH-21: Ô số lượng quà ẩn lại khi bỏ tick');

  sach(loi, 'MH-21 Gift Fields');
  await ctx.close();
}
{
  // MH-21 luu that: ev-07 chua bat qua -> the Qua bao "chua bat" (doi chung); bat qua 15 phan, luu -> the Qua hien "Con lai 15".
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-07' });
  await choXong(page);
  // The Qua hien voi Truong ban ca khi chua bat qua (bao bang chu) — doi chung la noi dung the, khong phai the co / khong.
  await page.getByRole('tab', { name: 'Quà tặng' }).click();
  await choXong(page);
  khang((await chu(page)).includes('Sự kiện chưa bật tính năng quà tặng'), 'MH-21 luu: truoc khi bat, the Qua bao "chua bat" (doi chung)');
  await page.goto(`${BASE}/organizer/events/ev-07/edit`);
  const chk = page.locator('#sk-hasGifts');
  await chk.waitFor({ timeout: 15000 });
  await chk.check();
  await page.locator('#sk-giftQuantity').fill('15');
  await page.locator('button').filter({ hasText: /^Lưu$/ }).click();
  await page.waitForURL((u) => u.pathname === '/organizer/events/ev-07', { timeout: 15000 });
  await choXong(page);
  await page.getByRole('tab', { name: 'Quà tặng' }).waitFor({ timeout: 10000 });
  await page.getByRole('tab', { name: 'Quà tặng' }).click();
  await choXong(page);
  const t = await chu(page);
  const gon = t.replace(/\s+/g, ' ');
  khang(/Còn lại 15/.test(gon), `MH-21 luu: the Qua tang hien "Còn lại 15" (${gon.match(/Đã phát.{0,30}/)?.[0] ?? '?'})`);
  sach(loi, 'MH-21 luu');
  await ctx.close();
}

console.log('--- T6b: MH-25 Xuất có email & Danh sách liên hệ ---');
{
  // 1. GUESTS thấy 2 nút mới và tải được file
  const { ctx, page, loi } = await moTrang(browser, { email: QL_GUESTS, vao: '/organizer/reports?eventId=ev-01' });
  await choXong(page);
  await choBang(page);

  const nutXuat = page.locator('button').filter({ hasText: /^Xuất danh sách$/ });
  const nutXuatEmail = page.locator('button').filter({ hasText: /^Xuất có email$/ });
  const nutLienHe = page.locator('button').filter({ hasText: /^Danh sách liên hệ$/ });

  await nutXuat.waitFor({ timeout: 10000 });
  await nutXuatEmail.waitFor({ timeout: 10000 });
  await nutLienHe.waitFor({ timeout: 10000 });

  khang((await nutXuat.count()) > 0, 'MH-25 GUESTS: thấy nút Xuất danh sách');
  khang((await nutXuatEmail.count()) > 0, 'MH-25 GUESTS: thấy nút Xuất có email');
  khang((await nutLienHe.count()) > 0, 'MH-25 GUESTS: thấy nút Danh sách liên hệ');
  await chup(page, 'BTC_42_MH25_Reports_Guests_Buttons');

  // Tải thử Danh sách liên hệ
  const [taiLienHe] = await Promise.all([
    page.waitForEvent('download'),
    nutLienHe.click(),
  ]);
  khang(taiLienHe.suggestedFilename() === 'lien-he-SK-2026-001.csv', 'MH-25 GUESTS: tải đúng tên file lien-he-SK-2026-001.csv');

  // Tải thử Xuất có email
  const [taiEmail] = await Promise.all([
    page.waitForEvent('download'),
    nutXuatEmail.click(),
  ]);
  khang(taiEmail.suggestedFilename() === 'danh-sach-SK-2026-001.csv', 'MH-25 GUESTS: tải đúng tên file danh-sach-SK-2026-001.csv');

  sach(loi, 'MH-25 Guests Buttons');
  await ctx.close();
}
{
  // 2. OPERATIONS không thấy 2 nút mới (đối chứng GUESTS và LEAD thấy)
  const { ctx, page, loi } = await moTrang(browser, { email: QL_OPS, vao: '/organizer/reports?eventId=ev-01' });
  await choXong(page);
  await choBang(page);

  const nutXuat = page.locator('button').filter({ hasText: /^Xuất danh sách$/ });
  const nutXuatEmail = page.locator('button').filter({ hasText: /^Xuất có email$/ });
  const nutLienHe = page.locator('button').filter({ hasText: /^Danh sách liên hệ$/ });

  await nutXuat.waitFor({ timeout: 10000 });
  khang((await nutXuat.count()) > 0, 'MH-25 OPS: thấy nút Xuất danh sách cũ');
  khang((await nutXuatEmail.count()) === 0, 'MH-25 OPS: KHÔNG thấy nút Xuất có email');
  khang((await nutLienHe.count()) === 0, 'MH-25 OPS: KHÔNG thấy nút Danh sách liên hệ');
  await chup(page, 'BTC_43_MH25_Reports_Ops_NoButtons');

  sach(loi, 'MH-25 Ops NoButtons');
  await ctx.close();
}

console.log('--- T6b: MH-08 Ô đồng ý đăng ký qua link ---');
{
  // Trang công khai không cần đăng nhập
  const { ctx, page, loi } = await moTrang(browser, { email: '', vao: '/dk/ev-01' });
  await choXong(page);

  const chkConsent = page.locator('#dkl-contactConsent');
  await chkConsent.waitFor({ timeout: 10000 });

  khang(!(await chkConsent.isChecked()), 'MH-08: Ô đồng ý chưa tick sẵn');
  const t = await chu(page);
  khang(
    t.includes('Tôi đồng ý nhận thư cảm ơn và thông tin sự kiện sau này từ ban tổ chức.'),
    'MH-08: Câu đồng ý đúng từng chữ theo đặc tả',
  );
  await chup(page, 'BTC_44_MH08_Register_Consent_Unchecked');

  sach(loi, 'MH-08 Consent Checkbox');
  await ctx.close();
}

console.log('--- T6b: MH-22 Cột Nhận email & Nút Gỡ đồng ý ---');
{
  // 1. GUESTS thấy cột Nhận email, có nút Gỡ đồng ý, gỡ xong chuyển sang "Không"
  const { ctx, page, loi } = await moTrang(browser, { email: QL_GUESTS, vao: '/organizer/events/ev-01' });
  await choXong(page);
  await choBang(page);

  khang((await page.locator('th').filter({ hasText: 'Nhận email' }).count()) > 0, 'MH-22 GUESTS: có cột Nhận email');

  // Dem nut "Go dong y" tren bang truoc khi go: go xong phai giam dung 1 (dong do chuyen sang "Khong").
  const nutTrenBang = page.locator('.ant-table-row button').filter({ hasText: /^Gỡ đồng ý$/ });
  const truocGo = await nutTrenBang.count();
  khang(truocGo > 0, `MH-22 GUESTS: co nut Go dong y tren bang (${truocGo})`);
  // Tìm nút "Gỡ đồng ý" đầu tiên
  const nutGo = nutTrenBang.first();
  await nutGo.waitFor({ timeout: 10000 });
  await nutGo.click();

  // Modal nhập lý do hiện lên
  await page.locator('.ant-modal').waitFor({ timeout: 5000 });
  const modalText = await page.locator('.ant-modal').textContent();
  khang(modalText.includes('Gỡ đồng ý nhận email'), 'MH-22: Modal tiêu đề Gỡ đồng ý nhận email');

  // Nhập lý do (>= 5 ký tự)
  await page.locator('.ant-modal textarea').fill('Người tham gia yêu cầu hủy nhận email');
  // Bấm nút "Gỡ đồng ý" trong modal
  await page.locator('.ant-modal button').filter({ hasText: /^Gỡ đồng ý$/ }).click();

  // Chờ modal đóng
  await page.locator('.ant-modal').waitFor({ state: 'detached', timeout: 10000 });
  await choXong(page);

  await page.waitForFunction(
    (n) => [...document.querySelectorAll('.ant-table-row button')].filter((x) => x.innerText.trim() === 'Gỡ đồng ý').length === n - 1,
    truocGo,
    { timeout: 10000 },
  );
  khang((await nutTrenBang.count()) === truocGo - 1, `MH-22 GUESTS: go xong con ${truocGo - 1} nut Go dong y`);
  // Chụp ảnh xác nhận cột Nhận email
  await chup(page, 'BTC_45_MH22_Consent_Revoked');

  sach(loi, 'MH-22 Consent Revoked');
  await ctx.close();
}
{
  // 2. OPERATIONS không có cột Nhận email (đối chứng GUESTS và LEAD có)
  const { ctx, page, loi } = await moTrang(browser, { email: QL_OPS, vao: '/organizer/events/ev-01' });
  await choXong(page);
  await choBang(page);

  khang((await page.locator('th').filter({ hasText: 'Nhận email' }).count()) === 0, 'MH-22 OPS: KHÔNG có cột Nhận email');
  await chup(page, 'BTC_46_MH22_Consent_Ops_NoColumn');

  sach(loi, 'MH-22 Ops NoColumn');
  await ctx.close();
}

await browser.close();
ketThuc('ban-to-chuc');