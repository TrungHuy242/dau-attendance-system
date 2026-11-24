// Dot 6 + v1.1 — quan tri vien: MH-11 cap / thu quyen Nguoi quan ly (bat buoc ly do), MH-13 danh sach
// "Cho xac minh" (chi xem, KHONG anh, vo hieu hoa co ly do), MH-11 tai khoan truong cap (docs/06): nhap CSV,
// tao le co MSSV, dang nhap lan dau bang MSSV. Anh tien to DOT6_, V11_, TK_. Chay: node e2e/quan-tri.mjs
import { ADMIN, QL, chu, chup, khang, ketThuc, loiThat, moTrang, moTrinhDuyet } from './lib/chung.mjs';

const browser = await moTrinhDuyet();
const choXong = (page) =>
  page.waitForFunction(() => document.querySelectorAll('.ant-skeleton, .ant-spin-spinning').length === 0, null, { timeout: 20000 });
const sach = (loi) => khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
/** Sinh vien chi so 1 — nguoi tham gia thuan, chua co quyen quan ly. */
const SV_2 = 'sv.2100000002@dau.edu.vn';

async function timTaiKhoan(page, email) {
  const phanHoi = page.waitForResponse((r) => r.url().includes('/api/users?') && r.url().includes(encodeURIComponent(email)));
  await page.getByPlaceholder('Tìm theo họ tên, email hoặc MSSV').fill(email);
  await page.getByPlaceholder('Tìm theo họ tên, email hoặc MSSV').press('Enter');
  await phanHoi;
  await choXong(page);
  return page.locator('tr.ant-table-row').filter({ hasText: email });
}

/** Thao tac moi dong nam trong nut "⋯" (ra soat 24/11/2026) — mo menu, tra ve muc can bam. */
async function mucThaoTac(page, dong, ten) {
  await dong.getByRole('button', { name: /^Thao tác với tài khoản/ }).click();
  const muc = page.locator('.ant-dropdown:not(.ant-dropdown-hidden)').getByRole('menuitem', { name: ten });
  await muc.waitFor();
  return muc;
}
/** Menu co muc `ten` hien ra (cho toi 15 giay) — khong hoi isVisible() sau do: bang ve lai co the dong menu. */
const coMuc = (page, dong, ten) => mucThaoTac(page, dong, ten).then(() => true, () => false);

console.log('MH-11 Cap / thu quyen Nguoi quan ly su kien');
{
  const { ctx, page, loi } = await moTrang(browser, { email: ADMIN, vao: '/admin/accounts' });
  await page.locator('tr.ant-table-row').first().waitFor({ timeout: 20000 });
  const dong = await timTaiKhoan(page, SV_2);
  await (await mucThaoTac(page, dong, 'Cấp quyền quản lý')).click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Cấp quyền người quản lý sự kiện' });
  await hop.waitFor();
  khang(await hop.getByRole('button', { name: 'Cấp quyền quản lý' }).isDisabled(), 'BR-01: chua nhap ly do -> nut xac nhan bi khoa');
  await hop.locator('textarea').fill('Phụ trách câu lạc bộ kiến trúc xanh');
  await chup(page, 'DOT6_01_MH-11-cap-quyen');
  await hop.getByRole('button', { name: 'Cấp quyền quản lý' }).click();
  await page.getByText('Đã cập nhật quyền người quản lý').waitFor({ timeout: 15000 });
  await dong.filter({ hasText: 'Người quản lý' }).waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
  khang(await coMuc(page, dong, 'Thu quyền quản lý'), 'cap xong: vai tro thanh "Nguoi quan ly", menu doi thanh "Thu quyen quan ly"');
  await page.keyboard.press('Escape');

  await (await mucThaoTac(page, dong, 'Thu quyền quản lý')).click();
  const hopThu = page.locator('.ant-modal').filter({ hasText: 'Thu quyền người quản lý sự kiện' });
  await hopThu.waitFor();
  khang((await hopThu.locator('textarea').inputValue()) === '', 'cap quyen THANH CONG roi mo hop khac -> o ly do trong');
  khang((await hopThu.innerText()).includes('không còn quản lý sự kiện nào chưa kết thúc'), 'hop thu quyen noi ro dieu kien');
  await hopThu.locator('textarea').fill('Gán nhầm, thu lại quyền');
  await hopThu.getByRole('button', { name: 'Thu quyền quản lý' }).click();
  await dong.filter({ hasText: 'Người tham gia' }).waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
  khang(await coMuc(page, dong, 'Cấp quyền quản lý'), 'thu quyen xong: menu quay ve "Cap quyen quan ly"');
  await page.keyboard.press('Escape');

  // Kiem nguoc: nguoi con quan ly su kien dang dien ra -> may chu tu choi, ghi ro ly do.
  const dongQl = await timTaiKhoan(page, QL);
  await (await mucThaoTac(page, dongQl, 'Thu quyền quản lý')).click();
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
  await (await mucThaoTac(page, dongQl, 'Thu quyền quản lý')).click();
  await hopQl.waitFor();
  khang((await hopQl.locator('textarea').inputValue()) === '', 'bam Huy roi mo lai -> o ly do trong');
  await hopQl.getByRole('button', { name: /Hủy/ }).click();

  const dongAdmin = await timTaiKhoan(page, ADMIN);
  const mucAdmin = await mucThaoTac(page, dongAdmin, 'Cấp quyền quản lý');
  khang((await mucAdmin.getAttribute('aria-disabled')) === 'true', 'tai khoan quan tri: muc cap quyen bi khoa');
  khang((await mucAdmin.innerText()).includes('không kiêm vai trò khác'), 'muc bi khoa kem ly do bang chu');
  await chup(page, 'RS_01_MH-11-menu-thao-tac');
  await page.keyboard.press('Escape');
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
  // Test tay 12/11/2026: the dau chi co nhan "Cho xac minh", khong biet vi sao -> hien ly do ngay duoi nhan.
  await page.locator('.ant-select').first().click();
  await page.locator('.ant-select-item-option').filter({ hasText: 'Chờ xác minh' }).click();
  const dongCho = page.locator('.ant-tabs-tabpane-active tr.ant-table-row').filter({ hasText: 'Chờ xác minh' });
  await dongCho.first().waitFor({ timeout: 20000 });
  const soCho = await dongCho.count();
  const coLyDo = await dongCho.filter({ hasText: /Lý do: (Tải ảnh lên|Trùng hồ sơ|Khách tự đăng ký|Đổi sang khuôn mặt khác)/ }).count();
  khang(soCho > 0 && coLyDo === soCho, `the "Ho so khuon mat": ${coLyDo}/${soCho} dong "Cho xac minh" co ly do ngay duoi nhan`);
  await chup(page, 'V12_09_MH-13-ly-do-trong-bang', true);
  await dongCho.first().getByText('Xem chi tiết').click();
  await page.waitForURL((u) => u.search.includes('tab=review'));
  khang(true, '"Xem chi tiet" -> mo the "Cho xac minh"');
  sach(loi);
  await ctx.close();
}

console.log('MH-11 Tai khoan truong cap — nhap CSV, tao le co MSSV, dang nhap lan dau bang MSSV (docs/06)');
{
  const { ctx, page, loi } = await moTrang(browser, { email: ADMIN, vao: '/admin/accounts' });
  await page.locator('tr.ant-table-row').first().waitFor({ timeout: 20000 });
  khang((await chu(page)).includes('MSSV'), 'MH-11: bang tai khoan co cot MSSV');

  // 1. File co mot dong sai -> bao theo so dong, nut Tao bi khoa, chua gui gi.
  await page.getByRole('button', { name: /Nhập danh sách$/ }).click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Nhập danh sách sinh viên' });
  await hop.waitFor();
  const file = (ten, noiDung) => ({ name: ten, mimeType: 'text/csv', buffer: Buffer.from('\uFEFF' + noiDung, 'utf-8') });
  await hop.locator('input[type="file"]').setInputFiles(
    file(
      'loi.csv',
      'Họ tên,Đơn vị,MSSV\nLê Văn Thử,Khoa Kiến trúc,2251229001\nSai Mã,Khoa Xây dựng,225122\nKhông Mã,Khoa Đô thị,\n',
    ),
  );
  await hop.getByText('3 dòng · 2 dòng lỗi').waitFor({ timeout: 10000 });
  const chuHop = await hop.innerText();
  khang(chuHop.includes('MSSV gồm 10 chữ số'), 'BR-48: MSSV sai dang bao loi ngay o dong do');
  khang(chuHop.includes('Thiếu MSSV'), 'BR-48: cot MSSV bat buoc');
  khang(await hop.getByRole('button', { name: /Tạo 3 tài khoản/ }).isDisabled(), 'con dong loi -> nut Tao bi khoa');
  await chup(page, 'TK_01_MH-11-nhap-co-loi');

  // 2. File dung (dau ; nhu Excel tieng Viet) -> tao, ket qua bang chu.
  await hop.locator('input[type="file"]').setInputFiles(
    file('dung.csv', 'Họ tên;Đơn vị;MSSV\nLê Văn Thử;Khoa Kiến trúc;2251229001\nTrần Thị Mẫu;Khoa Xây dựng;2251229002\n'),
  );
  await hop.getByText('2 dòng hợp lệ').waitFor({ timeout: 10000 });
  khang((await hop.innerText()).includes('thu_2251229001@dau.edu.vn'), 'BR-45: xem truoc email tu sinh tu ten cuoi va MSSV');
  await hop.locator('textarea').fill('Phòng đào tạo cấp tài khoản khóa 2022');
  await chup(page, 'TK_02_MH-11-nhap-xem-truoc');
  await hop.getByRole('button', { name: /Tạo 2 tài khoản/ }).click();
  await hop.getByText('Đã tạo 2 tài khoản').waitFor({ timeout: 20000 });
  khang((await hop.innerText()).includes('mật khẩu ban đầu là MSSV'), 'ket qua noi ro dang nhap bang MSSV, mat khau ban dau la MSSV');
  await chup(page, 'TK_03_MH-11-nhap-xong');
  await hop.getByRole('button', { name: 'Đóng' }).click();
  const dongMoi = await timTaiKhoan(page, '2251229002');
  khang((await dongMoi.innerText()).includes('mau_2251229002@dau.edu.vn'), 'tim theo MSSV ra dung tai khoan vua nhap, email tu sinh');

  // 3. Tao le co MSSV -> mat khau ban dau la MSSV, khong hien hop "mat khau tam".
  await page.getByRole('button', { name: /Thêm tài khoản$/ }).click();
  const tao = page.locator('.ant-modal').filter({ hasText: 'Thêm tài khoản' });
  await tao.getByLabel('Họ tên').fill('Phạm Văn Lẻ');
  await tao.getByLabel('Đơn vị').fill('Khoa Đô thị');
  await tao.getByLabel('MSSV').fill('2251229003');
  khang((await tao.locator('#tk-email-auto').inputValue()) === 'le_2251229003@dau.edu.vn', 'BR-45: form xem truoc email tu sinh');
  await tao.locator('textarea').fill('Sinh viên chuyển khoa');
  await tao.getByRole('button', { name: /Thêm tài khoản$/ }).click();
  await page.getByText('mật khẩu ban đầu là MSSV 2251229003').waitFor({ timeout: 15000 });
  khang((await page.locator('.ant-modal').filter({ hasText: 'Mật khẩu tạm' }).count()) === 0, 'co MSSV -> khong bat hop "mat khau tam chi hien mot lan"');
  sach(loi);

  // Giang vien: chon loai truoc, nhap email ngoai truong, khong co o MSSV; mat khau tam hien mot lan (BR-45, BR-46).
  await page.getByRole('button', { name: /Thêm tài khoản$/ }).click();
  khang((await tao.getByLabel('Họ tên').inputValue()) === '', 'mo lai form: khong con du lieu nguoi truoc');
  await tao.getByLabel('Họ tên').fill('Võ Giảng Viên');
  await tao.locator('.ant-select').first().click();
  await page.locator('.ant-select-item-option', { hasText: 'Giảng viên, cán bộ' }).click();
  khang((await tao.getByLabel('MSSV').count()) === 0, 'giang vien: khong co o MSSV');
  await tao.getByLabel('Email').fill('gv.thu@example.test');
  await tao.getByLabel('Đơn vị').fill('Khoa Kiến trúc');
  await tao.locator('textarea').fill('Cấp tài khoản giảng viên');
  await tao.getByRole('button', { name: /Thêm tài khoản$/ }).click();
  const hopTam = page.locator('.ant-modal').filter({ hasText: 'chỉ hiện một lần' });
  await hopTam.waitFor({ timeout: 15000 });
  khang(true, 'giang vien email ngoai -> tao duoc, hien hop mat khau tam');
  await hopTam.getByRole('button', { name: 'Tôi đã sao chép' }).click();

  // Cap lai mat khau sinh vien: ve MSSV, khong hien hop "mat khau tam" (BR-46, sua 06/11/2026).
  const dongCapLai = await timTaiKhoan(page, '2251229001');
  await (await mucThaoTac(page, dongCapLai, 'Cấp lại mật khẩu')).click();
  const hopCapLai = page.locator('.ant-modal').filter({ hasText: 'Cấp lại mật khẩu' });
  await hopCapLai.locator('textarea').fill('Sinh viên quên mật khẩu');
  await hopCapLai.locator('.ant-modal-footer .ant-btn-primary, .ant-modal-footer .ant-btn-dangerous').last().click();
  await page.getByText('mật khẩu về MSSV 2251229001').waitFor({ timeout: 15000 });
  khang((await page.getByRole('button', { name: 'Tôi đã sao chép' }).count()) === 0, 'BR-46: cap lai sinh vien ve MSSV, khong bat hop');

  // 4. Dang xuat -> email cua sinh vien bi tu choi; MSSV + mat khau = MSSV -> bi bat doi mat khau ngay.
  await page.locator('header span[role="button"]').click();
  await page.getByText('Đăng xuất', { exact: true }).click();
  await page.waitForURL((u) => u.pathname === '/login', { timeout: 20000 });
  await page.getByLabel('Tên đăng nhập').fill('thu_2251229001@dau.edu.vn');
  await page.locator('input[type="password"]').fill('2251229001');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.getByText('Tài khoản hoặc mật khẩu không đúng.').waitFor({ timeout: 15000 });
  khang(true, 'BR-47: sinh vien go email -> bi tu choi, cung cau voi sai mat khau');
  await page.getByLabel('Tên đăng nhập').fill('2251229001');
  await page.locator('input[type="password"]').fill('2251229001');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL((u) => u.pathname.endsWith('/change-password'), { timeout: 20000 });
  await page.getByText('Bạn đang dùng mật khẩu tạm').waitFor({ timeout: 15000 });
  khang((await chu(page)).includes('mật khẩu ban đầu (MSSV)'), 'BR-46: dang nhap lan dau bang MSSV -> bat doi mat khau');
  await chup(page, 'TK_04_MH-04-doi-mat-khau-lan-dau');

  // 5. Doi xong dang nhap lai phai vao trang chu, KHONG quay lai trang doi mat khau (loi anh bat 06/11/2026).
  const oMatKhau = page.locator('input[type="password"]');
  await oMatKhau.nth(0).fill('2251229001');
  await oMatKhau.nth(1).fill('matkhaumoi2026');
  await oMatKhau.nth(2).fill('matkhaumoi2026');
  await page.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click();
  await page.waitForURL((u) => u.pathname === '/login', { timeout: 20000 });
  await page.getByText('Mật khẩu đã được đổi, vui lòng đăng nhập lại').waitFor({ timeout: 15000 });
  await page.getByLabel('Tên đăng nhập').fill('2251229001');
  await page.locator('input[type="password"]').fill('matkhaumoi2026');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
  khang(new URL(page.url()).pathname === '/participant', `doi mat khau xong vao trang chu (${new URL(page.url()).pathname})`);
  sach(loi);
  await ctx.close();
}

// Test tay chuc nang 13 (12/11/2026): ngan chi tiet hien tho "status · PRESENT -> ABSENT"; nhat ky mock sai thu tu.
console.log('MH-14 Nhat ky thao tac — moi nhat truoc, ngan chi tiet dich sang tieng Viet');
{
  const { ctx, page, loi } = await moTrang(browser, { email: ADMIN, vao: '/admin/audit-log' });
  await page.locator('tr.ant-table-row').first().waitFor({ timeout: 20000 });
  await choXong(page);
  khang((await chu(page)).includes('Nhật ký thao tác') && !(await chu(page)).includes('Audit Log'), 'menu + tieu de: "Nhat ky thao tac", khong con "Audit Log"');
  khang(!(await chu(page)).includes('Không bắt buộc lý do'), 'dong khong co ly do: ghi "—", khong lap nhan moi dong');
  const gio = await page.locator('tr.ant-table-row td:first-child').allInnerTexts();
  const ms = gio.map((g) => { const [d, t] = g.trim().split(' '); const [dd, mm, yy] = d.split('/'); return Date.parse(`${yy}-${mm}-${dd}T${t}`); });
  khang(ms.every((m, i) => i === 0 || ms[i - 1] >= m), `nhat ky xep moi nhat truoc (${gio.slice(0, 3).join(' | ')})`);
  await page.locator('.ant-select').filter({ hasText: 'Tất cả hành động' }).click();
  await page.keyboard.type('Sửa kết quả');
  await page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({ hasText: 'Sửa kết quả check-in' }).first().click();
  await page.locator('tr.ant-table-row').filter({ hasText: 'Sửa kết quả check-in' }).first().waitFor({ timeout: 15000 });
  await page.locator('tr.ant-table-row').filter({ hasText: 'Sửa kết quả check-in' }).first().click();
  const ngan = page.locator('.ant-drawer').filter({ hasText: 'Chi tiết thao tác' });
  await ngan.getByText('Giá trị thay đổi').waitFor({ timeout: 15000 });
  const bang = await ngan.locator('.ant-table').innerText();
  khang(bang.includes('Trạng thái') && /Có mặt|Vắng/.test(bang), `ngan chi tiet: ten truong + gia tri tieng Viet (${bang.replace(/\s+/g, ' ').slice(0, 120)})`);
  khang(!/\b(status|PRESENT|ABSENT|MANUAL|FACE)\b/.test(bang), 'ngan chi tiet: KHONG con chuoi enum tho');
  await chup(page, 'V12_75_MH-14-chi-tiet-tieng-viet');
  sach(loi);
  await ctx.close();
}

await browser.close();
ketThuc('Quan tri vien (dot 6)');
