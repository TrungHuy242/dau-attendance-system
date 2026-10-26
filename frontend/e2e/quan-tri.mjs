// Dot 6 + v1.1 — quan tri vien: MH-11 cap / thu quyen Nguoi quan ly (bat buoc ly do), MH-13 danh sach
// "Cho xac minh" (chi xem, KHONG anh, vo hieu hoa co ly do). Anh tien to DOT6_, V11_. Chay: node e2e/quan-tri.mjs
import { ADMIN, QL, chu, chup, khang, ketThuc, loiThat, moTrang, moTrinhDuyet } from './lib/chung.mjs';

const browser = await moTrinhDuyet();
const choXong = (page) =>
  page.waitForFunction(() => document.querySelectorAll('.ant-skeleton, .ant-spin-spinning').length === 0, null, { timeout: 20000 });
const sach = (loi) => khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
/** Sinh vien chi so 1 — nguoi tham gia thuan, chua co quyen quan ly. */
const SV_2 = 'sv.2100000002@dau.edu.vn';

async function timTaiKhoan(page, email) {
  const phanHoi = page.waitForResponse((r) => r.url().includes('/api/users?') && r.url().includes(encodeURIComponent(email)));
  await page.getByPlaceholder('Tìm theo họ tên hoặc email').fill(email);
  await page.getByPlaceholder('Tìm theo họ tên hoặc email').press('Enter');
  await phanHoi;
  await choXong(page);
  return page.locator('tr.ant-table-row').filter({ hasText: email });
}

console.log('MH-11 Cap / thu quyen Nguoi quan ly su kien');
{
  const { ctx, page, loi } = await moTrang(browser, { email: ADMIN, vao: '/admin/accounts' });
  await page.locator('tr.ant-table-row').first().waitFor({ timeout: 20000 });
  const dong = await timTaiKhoan(page, SV_2);
  await dong.getByRole('button', { name: 'Cấp quyền quản lý' }).click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Cấp quyền người quản lý sự kiện' });
  await hop.waitFor();
  khang(await hop.getByRole('button', { name: 'Cấp quyền quản lý' }).isDisabled(), 'BR-01: chua nhap ly do -> nut xac nhan bi khoa');
  await hop.locator('textarea').fill('Phụ trách câu lạc bộ kiến trúc xanh');
  await chup(page, 'DOT6_01_MH-11-cap-quyen');
  await hop.getByRole('button', { name: 'Cấp quyền quản lý' }).click();
  await page.getByText('Đã cập nhật quyền người quản lý').waitFor({ timeout: 15000 });
  await dong.getByRole('button', { name: 'Thu quyền quản lý' }).waitFor({ timeout: 15000 });
  khang((await dong.innerText()).includes('Người quản lý'), 'cap xong: vai tro thanh "Nguoi quan ly", nut doi thanh "Thu quyen quan ly"');

  await dong.getByRole('button', { name: 'Thu quyền quản lý' }).click();
  const hopThu = page.locator('.ant-modal').filter({ hasText: 'Thu quyền người quản lý sự kiện' });
  await hopThu.waitFor();
  khang((await hopThu.locator('textarea').inputValue()) === '', 'cap quyen THANH CONG roi mo hop khac -> o ly do trong');
  khang((await hopThu.innerText()).includes('không còn quản lý sự kiện nào chưa kết thúc'), 'hop thu quyen noi ro dieu kien');
  await hopThu.locator('textarea').fill('Gán nhầm, thu lại quyền');
  await hopThu.getByRole('button', { name: 'Thu quyền quản lý' }).click();
  await dong.getByRole('button', { name: 'Cấp quyền quản lý' }).waitFor({ timeout: 15000 });
  khang(true, 'thu quyen xong: nut quay ve "Cap quyen quan ly"');

  // Kiem nguoc: nguoi con quan ly su kien dang dien ra -> may chu tu choi, ghi ro ly do.
  const dongQl = await timTaiKhoan(page, QL);
  await dongQl.getByRole('button', { name: 'Thu quyền quản lý' }).click();
  const hopQl = page.locator('.ant-modal').filter({ hasText: 'Thu quyền người quản lý sự kiện' });
  await hopQl.locator('textarea').fill('Thử thu quyền khi còn sự kiện');
  await hopQl.getByRole('button', { name: 'Thu quyền quản lý' }).click();
  await page.getByText(/còn quản lý \d+ sự kiện chưa kết thúc/).first().waitFor({ timeout: 15000 });
  khang(true, 'con quan ly su kien chua ket thuc -> bao loi bang chu, khong thu');
  await page.waitForFunction(() => !document.querySelector('.ant-modal .ant-btn-loading'));
  khang(
    (await hopQl.locator('textarea').inputValue()) === 'Thử thu quyền khi còn sự kiện',
    'may chu TU CHOI -> hop van mo, chu da go con nguyen',
  );
  await chup(page, 'DOT6_02_MH-11-thu-quyen-bi-chan');
  await hopQl.getByRole('button', { name: /Hủy/ }).click();
  await hopQl.waitFor({ state: 'hidden' });
  await page.waitForTimeout(400);
  await dongQl.getByRole('button', { name: 'Thu quyền quản lý' }).click();
  await hopQl.waitFor();
  khang((await hopQl.locator('textarea').inputValue()) === '', 'bam Huy roi mo lai -> o ly do trong');
  await hopQl.getByRole('button', { name: /Hủy/ }).click();

  const dongAdmin = await timTaiKhoan(page, ADMIN);
  khang(await dongAdmin.getByRole('button', { name: 'Cấp quyền quản lý' }).isDisabled(), 'tai khoan quan tri: nut cap quyen bi khoa');
  sach(loi);
  await ctx.close();
}

console.log('MH-13 Danh sach "Cho xac minh" — chi xem, khong anh, khong duyet / tu choi');
{
  const { ctx, page, loi } = await moTrang(browser, { email: ADMIN, vao: '/admin' });
  await choXong(page);
  await page.getByText('Hồ sơ chờ xác minh').first().waitFor({ timeout: 20000 });
  await page.goto(page.url().replace(/\/admin.*$/, '/admin/face-profiles?tab=review'));
  await page.getByText('Người quản lý sự kiện xác nhận đúng người khi người này check-in lần đầu.').waitFor({ timeout: 20000 });
  await choXong(page);
  const dong = page.locator('.ant-tabs-tabpane-active tr.ant-table-row');
  await dong.first().waitFor({ timeout: 20000 });
  const t = await chu(page);
  const truoc = await dong.count();
  khang(t.includes(`Chờ xác minh (${truoc})`) && truoc >= 4, `the "Cho xac minh (${truoc})" dem dung so ho so`);
  khang(t.includes('Tải ảnh lên') && t.includes('Trùng hồ sơ'), 'hien ly do: "Tai anh len" / "Trung ho so"');
  khang(/Trùng với .+ · giống 9\d%/.test(t), 'ho so trung: hien tai khoan bi trung va muc giong nhau');
  const soAnh = await page.locator('.ant-tabs-tabpane-active img, .ant-tabs-tabpane-active canvas, .ant-tabs-tabpane-active video').count();
  khang(soAnh === 0, `BR-27: danh sach KHONG co anh, video hay canvas (${soAnh})`);
  khang((await page.getByRole('button', { name: /^(check )?Duyệt$|Từ chối/ }).count()) === 0, 'Admin KHONG co nut Duyet / Tu choi');
  await chup(page, 'V11_10_MH-13-cho-xac-minh', true);

  await dong.first().getByRole('button', { name: 'Vô hiệu hóa' }).click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Vô hiệu hóa hồ sơ khuôn mặt' });
  await hop.waitFor();
  khang(await hop.getByRole('button', { name: 'Vô hiệu hóa' }).isDisabled(), 'vo hieu hoa bat buoc ly do — chua nhap thi nut khoa');
  await hop.locator('textarea').fill('Nghi ngờ dùng ảnh của người khác');
  await chup(page, 'V11_11_MH-13-hop-vo-hieu-hoa');
  await hop.getByRole('button', { name: 'Vô hiệu hóa' }).click();
  await page.getByText('Đã vô hiệu hóa hồ sơ').waitFor({ timeout: 15000 });
  await page.getByText(`Chờ xác minh (${truoc - 1})`).waitFor({ timeout: 15000 });
  khang((await dong.count()) === truoc - 1, 'vo hieu hoa xong: ho so roi khoi danh sach');

  await page.getByRole('tab', { name: 'Hồ sơ khuôn mặt' }).click();
  await page.locator('tr.ant-table-row').first().waitFor({ timeout: 20000 });
  khang(!page.url().includes('tab=review'), 'chuyen the -> duong dan bo ?tab=review');
  sach(loi);
  await ctx.close();
}

await browser.close();
ketThuc('Quan tri vien (dot 6)');
