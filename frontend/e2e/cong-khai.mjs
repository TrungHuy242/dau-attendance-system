// Dot 4 — cong khai va tai khoan: MH-05 danh sach, MH-06 chi tiet + dang ky, MH-01 dang nhap bang email
// hoac MSSV (tai khoan truong cap, docs/06 — da go MH-02/MH-03). Anh tien to DOT4_. Chay: node e2e/cong-khai.mjs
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

// Ra soat 24/11/2026 #8: mac dinh "Chua ket thuc" (gom ca DANG dien ra), o tim theo ten go khong dau.
console.log('MH-05 Loc mac dinh + o tim theo ten');
{
  const { ctx, page, loi } = await moTrang(browser, { email: '', vao: '/events' });
  await page.locator('.ant-card').first().waitFor({ timeout: 20000 });
  await choXong(page);
  const theTrongCard = () => page.locator('.ant-card').allInnerTexts();
  let the = await theTrongCard();
  khang(the.length > 0 && the.every((x) => !x.includes('Đã kết thúc')), `mac dinh an su kien da ket thuc (${the.length} the)`);
  khang(the.some((x) => x.includes('Đang diễn ra')), 'mac dinh VAN hien su kien dang dien ra');
  await page.getByText('Đã kết thúc', { exact: true }).click();
  await page.waitForTimeout(300);
  the = await theTrongCard();
  khang(the.length > 0 && the.every((x) => x.includes('Đã kết thúc')), `loc "Da ket thuc": moi the deu da ket thuc (${the.length} the)`);
  khang(page.url().includes('when=ended'), 'bo loc ghi len duong dan (F5 van giu)');
  await page.getByText('Tất cả', { exact: true }).click();
  await page.getByPlaceholder('Tìm theo tên hoặc mã sự kiện').fill('kien truc xanh');
  await page.waitForTimeout(300);
  the = await theTrongCard();
  khang(the.length === 1 && the[0].includes('Kiến trúc xanh'), `tim "kien truc xanh" (khong dau) ra dung 1 the (${the.length})`);
  await chup(page, 'RS_02_MH-05-tim-theo-ten', true);
  await page.getByPlaceholder('Tìm theo tên hoặc mã sự kiện').fill('khong co su kien nay');
  await page.getByText('Không có sự kiện nào khớp bộ lọc.').waitFor({ timeout: 5000 });
  khang(true, 'tim khong ra -> trang thai rong co chu');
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
  khang((await page.getByRole('button', { name: /Thêm vào lịch/ }).count()) === 1, 'MH-06 da dang ky: co nut "Them vao lich"');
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
  khang(t.includes('chỉ tài khoản trường cấp đăng ký được'), 'BR-06: ly do khoa bang chu');
  await chup(page, 'DOT4_05_MH-06-noi-bo-khoa', true);
  sach(loi);
  await ctx.close();
}

console.log('MH-01 Dang nhap — tai khoan truong cap, khong tu tao (docs/06)');
{
  const { ctx, page, loi } = await moTrang(browser, { email: '', vao: '/events' });
  await choXong(page);
  khang((await page.getByRole('button', { name: 'Tạo tài khoản' }).count()) === 0, 'BR-44: trang cong khai khong con nut "Tao tai khoan"');
  await page.goto(page.url().replace(/\/events.*$/, '/register'));
  await page.waitForURL((u) => u.pathname === '/login', { timeout: 15000 });
  khang(true, 'duong cu /register -> chuyen ve /login');
  await page.getByLabel('Tên đăng nhập').waitFor({ timeout: 15000 });
  const t = await chu(page);
  khang(
    t.includes('Tên đăng nhập') && t.includes('Sinh viên đăng nhập lần đầu: mật khẩu là MSSV.'),
    'MH-01: o "Ten dang nhap" + cau sinh vien dung MSSV',
  );
  khang(!t.includes('Tạo tài khoản'), 'MH-01: khong con lien ket tao tai khoan');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.getByText('Nhập tên đăng nhập').waitFor({ timeout: 5000 });
  await chup(page, 'DOT4_06_MH-01-dang-nhap');
  // SV mau: sv.2100000001@dau.edu.vn -> MSSV 2100000001, mat khau mau 123456.
  await page.getByLabel('Tên đăng nhập').fill('2100000001');
  await page.locator('input[type="password"]').fill('123456');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL((u) => u.pathname.startsWith('/participant'), { timeout: 20000 });
  khang(true, 'BR-47: dang nhap bang MSSV -> vao khu vuc nguoi tham gia');
  sach(loi);
  await ctx.close();
}

await browser.close();
ketThuc('Cong khai va tai khoan (dot 4)');
