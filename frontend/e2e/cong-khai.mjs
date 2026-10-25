// Dot 4 — cong khai va tai khoan: MH-05 danh sach, MH-06 chi tiet + dang ky, MH-02 tao tai
// khoan, MH-03 xac nhan email. Anh tien to DOT4_. Chay: node e2e/cong-khai.mjs
import { KHACH_NGOAI, SV, chu, chup, khang, ketThuc, loiThat, moTrang, moTrinhDuyet } from './lib/chung.mjs';

const browser = await moTrinhDuyet();
const choXong = (page) =>
  page.waitForFunction(() => document.querySelectorAll('.ant-skeleton, .ant-spin-spinning').length === 0, null, { timeout: 20000 });
const sach = (loi) => khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);

console.log('MH-05 Danh sach su kien cong khai — khach chua dang nhap');
{
  const { ctx, page, loi } = await moTrang(browser, { email: '', vao: '/events' });
  await page.locator('.ant-card').first().waitFor({ timeout: 20000 });
  await choXong(page);
  const t = await chu(page);
  khang(t.includes('Sự kiện của trường') && t.includes('Đăng nhập'), 'MH-05: xem duoc khi chua dang nhap, header co nut Dang nhap');
  khang(t.includes('Nội bộ trường'), 'BR-06: su kien noi bo van hien, co nhan "Noi bo truong"');
  khang(t.includes('Đang nhận đăng ký') && t.includes('Đã đủ chỗ'), 'nhan tinh ra: "Dang nhan dang ky", "Da du cho"');
  khang(!t.includes('Nháp'), 'ban nhap khong lo ra');
  await chup(page, 'DOT4_01_MH-05', true);
  const phanHoi = page.waitForResponse((r) => r.url().includes('/api/public/events?') && r.url().includes('venueType=OUTDOOR'));
  await page.getByText('Ngoài trời', { exact: true }).click();
  await phanHoi;
  await page.waitForTimeout(300);
  const the = await page.locator('.ant-card').allInnerTexts();
  khang(the.length > 0 && the.every((x) => x.includes('Ngoài trời')), `loc Ngoai troi: moi the deu ngoai troi (${the.length} the)`);
  await chup(page, 'DOT4_02_MH-05-loc-ngoai-troi', true);
  sach(loi);
  await ctx.close();
}

console.log('MH-06 Chi tiet — khach bam Dang ky -> bieu mau MH-08; da dang nhap -> dang ky / huy');
{
  // Tu 26/10/2026 (docs/05): khach bam Dang ky mo bieu mau dang ky qua link, khong sang trang dang nhap.
  // Luong bieu mau kiem day du o e2e/dang-ky-qua-link.mjs.
  const { ctx: ctxKhach, page: khach } = await moTrang(browser, { email: '', vao: '/events/ev-10' });
  const nutKhach = khach.getByRole('button', { name: /Đăng ký$/ });
  await nutKhach.waitFor({ timeout: 20000 });
  await chup(khach, 'DOT4_03_MH-06-chua-dang-nhap', true);
  await nutKhach.click();
  await khach.waitForURL((u) => u.pathname === '/dk/ev-10', { timeout: 15000 });
  khang(true, 'khach bam Dang ky -> mo bieu mau /dk/ev-10');
  await ctxKhach.close();

  const { ctx, page, loi } = await moTrang(browser, { email: SV, vao: '/events/ev-10' });
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).click();
  await page.getByText(/Bạn đã đăng ký lúc/).waitFor({ timeout: 15000 });
  khang(true, 'dang ky xong hien "Ban da dang ky luc ..."');
  await chup(page, 'DOT4_04_MH-06-da-dang-ky', true);
  await page.getByRole('button', { name: 'Hủy đăng ký' }).click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Hủy đăng ký sự kiện này?' });
  await hop.waitFor();
  khang((await hop.innerText()).includes('trả lại ngay'), 'BR-34: hop huy noi ro cho duoc tra lai ngay');
  await hop.getByRole('button', { name: 'Hủy đăng ký' }).click();
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).waitFor({ timeout: 15000 });
  khang(true, 'huy xong quay ve nut Dang ky');
  sach(loi);
  await ctx.close();
}

console.log('MH-06 Su kien noi bo — khach ngoai truong bi khoa kem ly do');
{
  const { ctx, page, loi } = await moTrang(browser, { email: KHACH_NGOAI, vao: '/events/ev-08' });
  await page.getByText('Đăng ký tham gia').waitFor({ timeout: 20000 });
  await choXong(page);
  const t = await chu(page);
  khang(await page.getByRole('button', { name: /Đăng ký/ }).isDisabled(), 'nut Dang ky bi khoa');
  khang(t.includes('chỉ tài khoản email @dau.edu.vn đăng ký được'), 'BR-06: ly do khoa bang chu (ten mien)');
  await chup(page, 'DOT4_05_MH-06-noi-bo-khoa', true);
  sach(loi);
  await ctx.close();
}

console.log('MH-02 Tao tai khoan -> MH-03 Xac nhan email bang ma gia');
{
  const { ctx, page, loi } = await moTrang(browser, { email: '', vao: '/register' });
  const nut = page.getByRole('button', { name: 'Tạo tài khoản', exact: true });
  await nut.waitFor({ timeout: 20000 });
  await nut.click();
  await page.getByText('Nhập đơn vị (khoa, trường hoặc cơ quan)').waitFor({ timeout: 5000 });
  khang(true, 'MH-02: bo trong -> loi duoi dung o, don vi bat buoc');
  khang((await chu(page)).includes('Số điện thoại (không bắt buộc)'), 'BR-04: so dien thoai ghi ro khong bat buoc');
  await chup(page, 'DOT4_06_MH-02-loi', true);
  const o = (nhan) => page.getByLabel(nhan, { exact: true });
  await o('Họ và tên').fill('Phạm Thị Thu Hà');
  await o('Email').fill('sv.2100009999@dau.edu.vn');
  await o('Mật khẩu').fill('matkhau2026');
  await o('Nhập lại mật khẩu').fill('matkhau2026');
  await o('Đơn vị').fill('Khoa Kiến trúc, ĐH Kiến trúc Đà Nẵng');
  await nut.click();
  await page.waitForURL((u) => u.pathname === '/verify-email', { timeout: 15000 });
  khang(true, 'tao xong -> sang MH-03 Xac nhan email');
  await page.getByText('Mã xác nhận đã gửi tới').waitFor();
  await chup(page, 'DOT4_07_MH-03', true);
  // Ma gia hien trong cong cu dev.
  await page.locator('button:has(.anticon-experiment)').click();
  const ma = (await page.locator('[data-testid="ma-xac-nhan-dev"] span').first().innerText()).trim();
  khang(/^\d{6}$/.test(ma), `cong cu dev hien ma xac nhan (${ma})`);
  await page.getByRole('button', { name: 'Thu gọn' }).click();
  await page.getByLabel('Mã xác nhận').fill(ma);
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await page.getByText('Email đã được xác nhận').waitFor({ timeout: 15000 });
  khang(true, 'nhap dung ma -> "Email da duoc xac nhan"');
  await chup(page, 'DOT4_08_MH-03-xong');
  sach(loi);
  await ctx.close();
}

await browser.close();
ketThuc('Cong khai va tai khoan (dot 4)');
