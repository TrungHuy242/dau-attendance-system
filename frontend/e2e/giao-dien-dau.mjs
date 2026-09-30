// Nhan dien xanh DAU + 5 loi sua truoc bao cao (30/09/2026). Chup DAU_01..06 va S-30.
// Chay: node e2e/giao-dien-dau.mjs
import { ADMIN, GV, choBang, choBanner, chup, khang, ketThuc, loiThat, mau, moTrang, moTrinhDuyet, vaoS23 } from './lib/chung.mjs';

const XANH_DAU = 'rgb(10, 90, 181)';
const browser = await moTrinhDuyet();

console.log('Dang nhap');
{
  const { ctx, page, loi } = await moTrang(browser, { email: null });
  await page.locator('img[alt^="Logo"]').waitFor();
  // Logo chu trang doc duoc tren xanh -> dong chu ten truong lap lai phai AN.
  const lap = await page.getByText('Trường Đại học Kiến trúc Đà Nẵng', { exact: true }).count();
  khang(lap === 0, `logo chu trang -> khong lap dong ten truong (${lap})`);
  const nut = await mau(page, 'button[type="submit"]', 'backgroundColor');
  khang(nut === XANH_DAU, `nut chinh xanh DAU (${nut})`);
  await chup(page, 'DAU_01_dang-nhap');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('S-10 Admin');
{
  const { ctx, page, loi } = await moTrang(browser, { email: ADMIN, vao: '/admin' });
  await page.locator('.ant-card').first().waitFor();
  await page.waitForFunction(() => document.querySelectorAll('.ant-skeleton').length === 0, null, { timeout: 15000 });
  khang((await mau(page, '.ant-layout-header', 'backgroundColor')) === XANH_DAU, 'header xanh DAU');
  const rong = await page.locator('.ant-layout-header').first().evaluate((el) => el.getBoundingClientRect().width);
  khang(rong === 1440, `header toan chieu rong (${rong})`);
  const top = await page.locator('.ant-layout-sider').first().evaluate((el) => el.getBoundingClientRect().top);
  khang(top >= 56, `menu trai nam DUOI header (top ${top})`);
  khang((await mau(page, '.ant-menu-item-selected', 'color')) === XANH_DAU, 'muc menu dang chon xanh DAU');
  await chup(page, 'DAU_02_S-10');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('S-20 GV');
{
  const { ctx, page, loi } = await moTrang(browser, { email: GV, vao: '/lecturer' });
  await choBang(page);
  await chup(page, 'DAU_03_S-20');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

for (const [kichBan, re, ten] of [
  ['CHAIN_ACCEPT', /Đã điểm danh$/, 'DAU_04_S-23-accepted'],
  ['NOT_IN_CLASS', /không có trong danh sách lớp/, 'DAU_05_S-23-not-in-class'],
]) {
  console.log('S-23 ' + kichBan);
  const { ctx, page, loi } = await vaoS23(browser, { kichBan });
  await choBanner(page, re, 20000);
  khang((await mau(page, '.ant-layout-header', 'backgroundColor')) === XANH_DAU, 'S-23: header xanh DAU (nhu moi man)');
  khang(await page.locator('.ant-layout-header img[alt^="Logo"]').isVisible(), 'S-23: co logo tren header');
  const cao = await page.locator('.ant-layout-header').first().evaluate((el) => el.getBoundingClientRect().height);
  khang(cao === 56, `S-23: header giu dung 56px (${cao})`);
  // Widget dev o goc duoi TRAI, khong chong len nut "Ket thuc phien".
  const nut = page.getByRole('button', { name: 'Kết thúc phiên' });
  const hn = await nut.boundingBox();
  const hw = await page.locator('button:has(.anticon-experiment)').boundingBox();
  const chong = hw && hn && !(hw.x + hw.width <= hn.x || hn.x + hn.width <= hw.x || hw.y + hw.height <= hn.y || hn.y + hn.height <= hw.y);
  khang(!chong, 'widget dev khong chong len nut Ket thuc phien');
  khang(await nut.evaluate((el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= window.innerWidth), 'nut "Ket thuc phien" hien du chu');
  const roi = page.locator('section[aria-label="Đã điểm danh"]');
  khang((await roi.locator('.ant-tag', { hasText: 'Khuôn mặt' }).count()) === 0, 'Da diem danh: khong con nhan Khuon mat');
  const cat = await roi.locator('span').evaluateAll((ss) => ss.filter((s) => s.scrollWidth > s.clientWidth + 1).length);
  khang(cat === 0, `ten sinh vien khong bi cat (${cat})`);
  await chup(page, ten);
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('S-25');
{
  const { ctx, page, loi } = await moTrang(browser, { email: GV, vao: '/lecturer/session/ses-05/review' });
  await choBang(page);
  khang((await mau(page, '.ant-table-row .ant-tag:has(.anticon-scan)', 'color')) === 'rgb(101, 105, 112)', 'nhan Khuon mat tone trung tinh');
  const vf = await mau(page, '.ant-table-row .ant-tag:has(.anticon-scan)', 'borderTopStyle');
  const vt = await mau(page, '.ant-table-row .ant-tag:has(.anticon-edit)', 'borderTopStyle');
  khang(vf === 'solid' && vt === 'dashed', `Khuon mat vien lien, Thu cong vien dut (${vf}/${vt})`);
  khang((await mau(page, 'button.ant-btn-link', 'color')) === XANH_DAU, 'lien ket xanh DAU');
  await chup(page, 'DAU_06_S-25');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('S-30');
{
  const { ctx, page, loi } = await moTrang(browser, { email: GV, vao: '/lecturer/camera-config?roomId=room-A305' });
  await page.locator('[data-testid="tay-nam-a"]').waitFor({ timeout: 15000 });
  const net = await page.locator('svg[aria-label="Khung vẽ vạch ảo"] > line').evaluateAll((ls) => ls.map((l) => l.getAttribute('stroke')));
  khang(net.includes('#fbfdfe') && net.includes('#192029'), 'vach ao trang + vien toi');
  await chup(page, 'S-30_4_co-du-lieu');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

await browser.close();
ketThuc('Giao dien DAU');
