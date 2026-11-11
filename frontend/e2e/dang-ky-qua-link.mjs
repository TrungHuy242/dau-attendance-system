// Bo kiem Dang ky qua link / ma QR (docs/05 v0.3, MH-08) — MOT bieu mau chung, khong ma email. Chay tren `npm run dev:mock`.
// Chay rieng: node e2e/dang-ky-qua-link.mjs
import { QL, SV, chup, chu, khang, ketThuc, loiThat, moTrinhDuyet, moTrang, tenDangNhap } from './lib/chung.mjs';

const browser = await moTrinhDuyet();
const DIEN_THOAI = { width: 390, height: 844 };
/** Ho ten cua SV mau (sv.2100000001) trong du lieu mock — nguoi do tu biet ten minh. */
const TEN_SV = 'Nguyễn Tuấn Kiệt';

async function dienForm(page, { ten, email, donVi }) {
  await page.getByLabel('Họ và tên').fill(ten);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Đơn vị').fill(donVi);
}

/** Anh ve bang canvas trong trinh duyet — khong dung anh khuon mat that cua ai. */
async function taoAnh(page) {
  const so = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 800;
    c.height = 600;
    const g = c.getContext('2d');
    g.fillStyle = 'rgb(200, 180, 160)';
    g.fillRect(0, 0, 800, 600);
    g.fillStyle = 'rgb(90, 60, 40)';
    g.beginPath();
    g.ellipse(400, 300, 130, 200, 0, 0, Math.PI * 2);
    g.fill();
    const b = await new Promise((xong) => c.toBlob(xong, 'image/jpeg', 0.9));
    return Array.from(new Uint8Array(await b.arrayBuffer()));
  });
  return Buffer.from(so);
}

console.log('MH-22 Khoi "Link dang ky" + ma QR (nguoi quan ly)');
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-01' });
  const the = page.locator('.ant-card').filter({ hasText: 'Link đăng ký' });
  await the.waitFor({ timeout: 20000 });
  const link = await the.locator('input').inputValue();
  khang(/\/dk\/ev-01$/.test(link), `su kien dang dien ra: co link dang ky dung su kien (${link})`);
  khang((await the.locator('canvas').count()) === 1, 'co ma QR (canvas)');
  const [taiVe] = await Promise.all([page.waitForEvent('download'), the.getByRole('button', { name: 'Tải mã QR' }).click()]);
  khang(/^QR-dang-ky-.+\.png$/.test(taiVe.suggestedFilename()), `tai ma QR ra file PNG (${taiVe.suggestedFilename()})`);
  await chup(page, 'DKL_01_MH-22-link-qr');
  await page.goto(page.url().replace('ev-01', 'ev-09'));
  await page.getByText('Bản nháp chưa công bố').first().waitFor({ timeout: 20000 });
  khang((await page.locator('.ant-card').filter({ hasText: 'Link đăng ký' }).count()) === 0, 'ban nhap: KHONG co link dang ky (BR-37)');
  khang(loiThat(loi).length === 0, `MH-22 console khong loi${loiThat(loi).length ? ': ' + loiThat(loi)[0] : ''}`);
  await ctx.close();
}

console.log('MH-08 Khach moi: dien form -> dang ky ngay (khong ma) -> gui anh -> Cho xac minh');
{
  const { ctx, page, loi } = await moTrang(browser, { email: '', vao: '/dk/ev-01', viewport: DIEN_THOAI });
  await page.getByRole('button', { name: 'Gửi đăng ký' }).waitFor({ timeout: 20000 });
  const noiDung = await chu(page);
  khang(noiDung.includes('Hội thảo Kiến trúc xanh'), 'mo tu link: dung ten su kien, khong can dang nhap');
  khang(
    !noiDung.includes('Người của trường') && (await page.getByRole('button', { name: /Đăng nhập để đăng ký/ }).count()) === 0,
    'MOT bieu mau chung: khong con khoi "Nguoi cua truong" / nut dang nhap giua form',
  );
  khang((await page.locator('header').getByRole('button', { name: 'Đăng nhập' }).count()) === 1, 'nut Dang nhap o goc phai thanh tren');
  khang(!noiDung.includes('Mã xác nhận'), 'KHONG con buoc ma email');
  await chup(page, 'DKL_02_MH-08-bieu-mau-dien-thoai');

  await page.getByRole('button', { name: 'Gửi đăng ký' }).click();
  await page.getByText('Nhập họ tên').waitFor();
  khang(true, 'de trong -> bao loi ngay duoi o');

  await dienForm(page, { ten: 'Khách Ngoài Thử', email: 'khach.thu@truong-ngoai.test', donVi: 'Công ty Thử Nghiệm' });
  await page.getByRole('button', { name: 'Gửi đăng ký' }).click();
  await page.getByText('Đã đăng ký thành công').waitFor({ timeout: 20000 });
  khang((await chu(page)).includes('không bắt buộc'), 'khach: anh ghi ro KHONG bat buoc (dai bieu duoc check-in thu cong)');
  khang((await page.getByRole('button', { name: /Gửi ảnh khuôn mặt/ }).count()) === 1, 'gui form -> dang ky xong NGAY, moi gui anh khuon mat');
  khang((await page.getByRole('button', { name: /Thêm vào lịch/ }).count()) === 1, 'khach moi: co nut "Them vao lich" (file .ics)');
  await chup(page, 'DKL_03_MH-08-khach-con-mot-buoc');

  await page.getByRole('button', { name: /Gửi ảnh khuôn mặt/ }).click();
  await page.waitForURL(/\/participant\/face-profile/, { timeout: 20000 });
  await page.getByText('Trạng thái hồ sơ').waitFor({ timeout: 20000 });
  khang(!(await chu(page)).includes('Cần xác nhận email trước'), 'khach: KHONG bi chan "can xac nhan email" (BR-03 khong ap cho khach)');
  await page.getByRole('button', { name: /Gửi( lại)? khuôn mặt/ }).click();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await page.getByRole('button', { name: /Tải ảnh lên/ }).click();
  await page.locator('[data-testid="chon-anh"]').setInputFiles({ name: 'anh-ve.jpg', mimeType: 'image/jpeg', buffer: await taoAnh(page) });
  await page.getByRole('button', { name: /Gửi$/ }).last().click(); // nut co bieu tuong -> so theo DUOI ten
  await page.getByText('Đã gửi — hồ sơ đang chờ xác minh').waitFor({ timeout: 20000 });
  khang(true, 'khach gui anh -> ho so "Cho xac minh" (doi chieu giay to tai su kien)');
  await chup(page, 'DKL_04_MH-31-khach-cho-xac-minh');
  khang(loiThat(loi).length === 0, `luong khach console khong loi${loiThat(loi).length ? ': ' + loiThat(loi)[0] : ''}`);
  await ctx.close();
}

console.log('MH-08 Email tai khoan truong qua bieu mau: ho ten phai khop -> ghi vao tai khoan do, khong dang nhap ho');
{
  const { ctx, page, loi } = await moTrang(browser, { email: '', vao: '/dk/ev-10' });
  await page.getByRole('button', { name: 'Gửi đăng ký' }).waitFor({ timeout: 20000 });
  await dienForm(page, { ten: 'Tên Gõ Khác', email: SV, donVi: 'Đơn vị khác' });
  await page.getByRole('button', { name: 'Gửi đăng ký' }).click();
  await page.getByText('Họ tên không khớp với tài khoản trường của email này.').first().waitFor({ timeout: 20000 });
  khang((await page.getByText('Đã đăng ký').count()) === 0, 'email tai khoan truong + sai ten: loi duoi o Ho ten, KHONG dang ky ho');
  await chup(page, 'DKL_05_MH-08-tai-khoan-truong-sai-ten');
  // Dung ten (khac hoa thuong) -> ghi vao tai khoan truong, moi dang nhap bang MSSV de xem; khong cap phien.
  await page.getByLabel('Họ và tên').fill(TEN_SV.toUpperCase());
  await page.getByRole('button', { name: 'Gửi đăng ký' }).click();
  await page.getByText('Đã đăng ký thành công').waitFor({ timeout: 20000 });
  const t = await chu(page);
  khang(t.includes('tài khoản trường của bạn') && (await page.getByRole('button', { name: /Gửi ảnh khuôn mặt/ }).count()) === 0, 'tai khoan truong: ghi vao tai khoan, KHONG hoi anh');
  khang((await page.locator('header').getByRole('button', { name: 'Đăng nhập' }).count()) === 1, 'tai khoan truong: KHONG tu dang nhap ho (header van la nut Dang nhap)');
  khang((await page.getByRole('button', { name: /Thêm vào lịch/ }).count()) === 1, 'tai khoan truong: co nut "Them vao lich"');
  await chup(page, 'DKL_05b_MH-08-tai-khoan-truong-xong');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('MH-08 Nguoi cua truong: Dang nhap (goc phai) tu link -> quay lai dung link -> Dang ky');
{
  const { ctx, page } = await moTrang(browser, { email: '', vao: '/dk/ev-10' });
  await page.locator('header').getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL((u) => u.pathname === '/login', { timeout: 20000 });
  await page.fill('#dn-email', tenDangNhap(SV));
  await page.fill('input[type="password"]', '123456');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL((u) => u.pathname === '/dk/ev-10', { timeout: 20000 });
  khang(true, 'dang nhap xong quay lai DUNG /dk/ev-10');
  await page.getByText(/Đăng ký bằng tài khoản/).waitFor({ timeout: 20000 });
  khang((await page.getByLabel('Email').count()) === 0, 'da dang nhap: khong bieu mau, khong hoi anh');
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).click();
  await page.getByText('Đã đăng ký thành công').waitFor({ timeout: 20000 });
  khang(true, 'nguoi cua truong: dang ky xong bang mot nut');
  await chup(page, 'DKL_06_MH-08-nguoi-cua-truong');
  await ctx.close();
}

console.log('MH-08 Su kien noi bo -> bieu mau chi nhan tai khoan truong; het cho / qua han / ban nhap -> bao bang chu');
{
  const { ctx, page } = await moTrang(browser, { email: '', vao: '/dk/ev-08' });
  await page.getByText('Sự kiện không nhận đăng ký').waitFor({ timeout: 20000 });
  khang((await chu(page)).includes('đã đủ chỗ') && (await page.getByRole('button', { name: 'Gửi đăng ký' }).count()) === 0, 'het cho: bao "da du cho", khong form');
  await page.goto(page.url().replace('ev-08', 'ev-11'));
  await page.getByText('Đã quá hạn đăng ký.').waitFor({ timeout: 20000 });
  khang(true, 'qua han: bao "Da qua han dang ky"');
  await page.goto(page.url().replace('ev-11', 'ev-09'));
  await page.getByText('Không tìm thấy sự kiện').waitFor({ timeout: 20000 });
  khang(true, 'ban nhap: link bao khong tim thay (BR-37)');
  await ctx.close();
}
{
  // Du lieu mau khong co su kien noi bo nao CON CHO (ev-08 noi bo da du). Nguoi quan ly nang so cho ev-08 tren
  // giao dien, dang xuat, roi mo link o CUNG tab (du lieu mock luu theo tab).
  const { ctx, page } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-08/edit' });
  const oCho = page.getByLabel('Số người tối đa');
  await oCho.waitFor({ timeout: 20000 });
  await oCho.fill('50');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await page.waitForURL((u) => u.pathname === '/organizer/events/ev-08', { timeout: 20000 });
  // Mo menu tai khoan (ten nguoi dung tren header) -> Dang xuat.
  await page.locator('header span[role="button"]').click();
  await page.getByText('Đăng xuất', { exact: true }).click();
  await page.waitForURL((u) => u.pathname === '/login', { timeout: 20000 });
  await page.goto(page.url().replace('/login', '/dk/ev-08'));
  await page.getByRole('button', { name: 'Gửi đăng ký' }).waitFor({ timeout: 20000 });
  khang((await chu(page)).includes('Sự kiện nội bộ trường: chỉ nhận tài khoản trường cấp'), 'su kien noi bo: van bieu mau, nhac truoc chi nhan tai khoan truong');
  // Email ngoai truong -> tu choi, KHONG tao tai khoan khach.
  await dienForm(page, { ten: 'Khách Ngoài', email: 'khach.noibo@truong-ngoai.test', donVi: 'Công ty Thử' });
  await page.getByRole('button', { name: 'Gửi đăng ký' }).click();
  await page.getByText(/chỉ nhận tài khoản trường cấp — điền đúng/).first().waitFor({ timeout: 20000 });
  khang(true, 'noi bo + email ngoai -> bao loi duoi o email, khong dang ky');
  await chup(page, 'DKL_07_MH-08-noi-bo');
  // Tai khoan truong dung ten -> dang ky duoc (hoac da dang ky tu truoc trong du lieu mau).
  await dienForm(page, { ten: TEN_SV, email: SV, donVi: 'Khoa Kiến trúc' });
  await page.getByRole('button', { name: 'Gửi đăng ký' }).click();
  await page.getByText(/Đã đăng ký thành công|Bạn đã đăng ký sự kiện này/).first().waitFor({ timeout: 20000 });
  khang(true, 'noi bo + tai khoan truong dung ten -> dang ky duoc');
  await ctx.close();
}

console.log('MH-06 Khach bam Dang ky -> mo bieu mau MH-08');
{
  const { ctx, page } = await moTrang(browser, { email: '', vao: '/events/ev-10' });
  // Ten doc duoc cua nut co ca nhan cua bieu tuong phia truoc -> so theo DUOI ten.
  await page.getByRole('button', { name: /Đăng ký$/ }).click();
  await page.waitForURL(/\/dk\/ev-10$/, { timeout: 20000 });
  khang(true, 'MH-06 chua dang nhap: nut Dang ky mo /dk/ev-10');
  await ctx.close();
}

await browser.close();
ketThuc('Dang ky qua link / QR');
