// Bo kiem Dang ky qua link / ma QR (docs/05, MH-08) — chay tren `npm run dev:mock`.
// Chay rieng: node e2e/dang-ky-qua-link.mjs
import { QL, SV, chup, chu, khang, ketThuc, loiThat, moTrinhDuyet, moTrang } from './lib/chung.mjs';

const browser = await moTrinhDuyet();
const DIEN_THOAI = { width: 390, height: 844 };

/** Mock: "thu" chua ma la cong cu dev o goc man hinh (giong MH-03). */
async function docMaDev(page) {
  await page.locator('button:has(.anticon-experiment)').click();
  const ma = (await page.locator('[data-testid="ma-xac-nhan-dev"] span').first().innerText()).trim();
  await page.getByRole('button', { name: 'Thu gọn' }).click();
  return ma;
}

async function dienForm(page, { ten, email, donVi }) {
  await page.getByLabel('Họ và tên').fill(ten);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Đơn vị').fill(donVi);
}

console.log('MH-22 Khoi "Link dang ky" + ma QR (nguoi quan ly)');
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-01' });
  const the = page.locator('.ant-card').filter({ hasText: 'Link đăng ký' });
  await the.waitFor({ timeout: 20000 });
  const link = await the.locator('input').inputValue();
  khang(/\/dk\/ev-01$/.test(link), `su kien dang dien ra: co link dang ky dung su kien (${link})`);
  khang((await the.locator('canvas').count()) === 1, 'co ma QR (canvas)');
  khang(
    (await the.getByRole('button', { name: 'Sao chép link' }).count()) === 1 && (await the.getByRole('button', { name: 'Tải mã QR' }).count()) === 1,
    'co nut Sao chep link va Tai ma QR',
  );
  const [taiVe] = await Promise.all([page.waitForEvent('download'), the.getByRole('button', { name: 'Tải mã QR' }).click()]);
  khang(/^QR-dang-ky-.+\.png$/.test(taiVe.suggestedFilename()), `tai ma QR ra file PNG (${taiVe.suggestedFilename()})`);
  await chup(page, 'DKL_01_MH-22-link-qr');

  await page.goto(page.url().replace('ev-01', 'ev-09'));
  await page.getByText('Bản nháp chưa công bố').first().waitFor({ timeout: 20000 });
  khang((await page.locator('.ant-card').filter({ hasText: 'Link đăng ký' }).count()) === 0, 'ban nhap: KHONG co link dang ky (BR-37)');
  await page.goto(page.url().replace('ev-09', 'ev-02'));
  await page.locator('.ant-card').first().waitFor();
  await page.waitForTimeout(800);
  khang((await page.locator('.ant-card').filter({ hasText: 'Link đăng ký' }).count()) === 0, 'su kien da ket thuc: KHONG co link dang ky');
  khang(loiThat(loi).length === 0, `MH-22 console khong loi${loiThat(loi).length ? ': ' + loiThat(loi)[0] : ''}`);
  await ctx.close();
}

console.log('MH-08 Khach quet QR: email moi -> ma -> tao tai khoan, dang nhap -> dat mat khau');
{
  const { ctx, page, loi } = await moTrang(browser, { email: '', vao: '/dk/ev-01', viewport: DIEN_THOAI });
  await page.getByRole('button', { name: 'Gửi đăng ký' }).waitFor({ timeout: 20000 });
  khang((await chu(page)).includes('Hội thảo Kiến trúc xanh'), 'mo tu link: hien dung ten su kien, khong can dang nhap');
  await chup(page, 'DKL_02_MH-08-bieu-mau-dien-thoai');

  await page.getByRole('button', { name: 'Gửi đăng ký' }).click();
  await page.getByText('Nhập họ tên').waitFor();
  khang(true, 'de trong -> bao loi ngay duoi o, khong gui');

  await dienForm(page, { ten: 'Trương Văn Quét', email: 'sv.2100007777@dau.edu.vn', donVi: 'Khoa Kiến trúc' });
  await page.getByRole('button', { name: 'Gửi đăng ký' }).click();
  await page.getByText(/Mã 6 số đã gửi tới s•••@dau\.edu\.vn/).waitFor({ timeout: 20000 });
  khang(true, 'gui form -> sang buoc nhap ma, email da che');
  khang((await page.getByRole('button', { name: /Gửi lại mã sau \d+ giây/ }).count()) === 1, 'nut Gui lai ma dem nguoc, chua bam duoc');
  await chup(page, 'DKL_03_MH-08-nhap-ma');

  const ma = await docMaDev(page);
  await page.getByLabel('Mã xác nhận').fill(ma === '000000' ? '111111' : '000000');
  await page.getByRole('button', { name: 'Xác nhận' }).click();
  await page.getByText('Mã không đúng').first().waitFor({ timeout: 20000 });
  khang(true, 'ma sai -> bao loi duoi o ma');

  await page.getByLabel('Mã xác nhận').fill(ma);
  await page.getByRole('button', { name: 'Xác nhận' }).click();
  await page.getByText('Đã đăng ký thành công').waitFor({ timeout: 20000 });
  khang(
    (await page.getByRole('button', { name: /Gửi khuôn mặt ngay/ }).count()) === 1 && (await page.getByRole('button', { name: 'Đặt mật khẩu' }).count()) === 1,
    'xong: moi gui khuon mat ngay + dat mat khau (tai khoan moi chua co mat khau)',
  );
  await chup(page, 'DKL_04_MH-08-da-dang-ky');

  await page.getByRole('button', { name: 'Đặt mật khẩu' }).click();
  await page.waitForURL(/\/participant\/change-password/);
  khang((await page.getByLabel('Mật khẩu hiện tại').count()) === 0, 'dat mat khau lan dau: KHONG hoi mat khau hien tai (BR-40)');
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('MatKhauMoi1');
  await page.getByLabel('Nhập lại mật khẩu mới').fill('MatKhauMoi1');
  await page.getByRole('button', { name: 'Đặt mật khẩu' }).click();
  await page.waitForURL((u) => u.pathname === '/participant', { timeout: 20000 });
  await page.getByText('Sự kiện sắp tới đã đăng ký').waitFor({ timeout: 20000 });
  khang(!(await chu(page)).includes('Bạn chưa đặt mật khẩu'), 'dat xong: trang chinh het nhac dat mat khau');
  // 422 cua buoc co y nhap SAI ma la phan hoi du kien — loiThat() bo qua dong "Failed to load resource".
  khang(loiThat(loi).length === 0, `luong khach console khong loi${loiThat(loi).length ? ': ' + loiThat(loi)[0] : ''}`);
  await ctx.close();
}

console.log('MH-08 Email da co tai khoan co mat khau -> ghi dang ky, KHONG tu dang nhap (BR-41)');
{
  const { ctx, page } = await moTrang(browser, { email: '', vao: '/dk/ev-10' });
  await page.getByRole('button', { name: 'Gửi đăng ký' }).waitFor({ timeout: 20000 });
  await dienForm(page, { ten: 'Tên gõ khác', email: SV, donVi: 'Đơn vị gõ khác' });
  await page.getByRole('button', { name: 'Gửi đăng ký' }).click();
  await page.getByLabel('Mã xác nhận').waitFor({ timeout: 20000 });
  await page.getByLabel('Mã xác nhận').fill(await docMaDev(page));
  await page.getByRole('button', { name: 'Xác nhận' }).click();
  await page.getByRole('button', { name: 'Đăng nhập' }).last().waitFor({ timeout: 20000 });
  khang(
    (await chu(page)).includes('Đăng nhập bằng mật khẩu của bạn') && (await page.getByRole('button', { name: /Gửi khuôn mặt ngay/ }).count()) === 0,
    'tai khoan co mat khau: moi dang nhap, khong cap phien',
  );
  await chup(page, 'DKL_05_MH-08-tai-khoan-co-san');
  await ctx.close();
}

console.log('MH-08 Su kien khong nhan dang ky -> bao bang chu, khong hien form');
{
  const { ctx, page } = await moTrang(browser, { email: '', vao: '/dk/ev-08' });
  await page.getByText('Sự kiện không nhận đăng ký').waitFor({ timeout: 20000 });
  khang((await chu(page)).includes('đã đủ chỗ') && (await page.getByRole('button', { name: 'Gửi đăng ký' }).count()) === 0, 'het cho: bao "da du cho", khong form');
  await chup(page, 'DKL_06_MH-08-het-cho');
  await page.goto(page.url().replace('ev-08', 'ev-11'));
  await page.getByText('Đã quá hạn đăng ký.').waitFor({ timeout: 20000 });
  khang(true, 'qua han: bao "Da qua han dang ky"');
  await page.goto(page.url().replace('ev-11', 'ev-09'));
  await page.getByText('Không tìm thấy sự kiện').waitFor({ timeout: 20000 });
  khang(true, 'ban nhap: link bao khong tim thay (BR-37)');
  await ctx.close();
}

console.log('MH-06 Khach bam Dang ky -> mo bieu mau MH-08; da dang nhap -> dang ky thang');
{
  const { ctx, page } = await moTrang(browser, { email: '', vao: '/events/ev-10' });
  // Ten doc duoc cua nut co ca nhan cua bieu tuong phia truoc -> so theo DUOI ten.
  await page.getByRole('button', { name: /Đăng ký$/ }).click();
  await page.waitForURL(/\/dk\/ev-10$/, { timeout: 20000 });
  khang(true, 'MH-06 chua dang nhap: nut Dang ky mo /dk/ev-10 (khong sang trang dang nhap)');
  await ctx.close();

  // SV da dang ky ev-07 trong du lieu mau -> link bao "da dang ky", khong cho dang ky lai.
  const { ctx: ctx2, page: p2 } = await moTrang(browser, { email: SV, vao: '/dk/ev-07' });
  await p2.getByText('Bạn đã đăng ký sự kiện này').waitFor({ timeout: 20000 });
  khang((await p2.getByRole('button', { name: 'Đăng ký', exact: true }).count()) === 0, 'dang nhap, da dang ky tu truoc: bao "da dang ky", khong co nut Dang ky');
  await p2.goto(p2.url().replace('ev-07', 'ev-10'));
  await p2.getByText(/Đăng ký bằng tài khoản/).waitFor({ timeout: 20000 });
  khang((await p2.getByLabel('Email').count()) === 0, 'dang nhap san: khong hien bieu mau, chi nut Dang ky');
  await p2.getByRole('button', { name: 'Đăng ký', exact: true }).click();
  await p2.getByText('Đã đăng ký thành công').waitFor({ timeout: 20000 });
  khang(true, 'dang nhap san: dang ky thang thanh cong');
  await ctx2.close();
}

await browser.close();
ketThuc('Dang ky qua link / QR');
