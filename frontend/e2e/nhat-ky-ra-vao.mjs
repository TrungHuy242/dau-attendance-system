// N11 — trang "Nhat ky ra/vao" cua su kien (docs/09 muc 5b): moi luot vao / ra theo thoi gian, loc, bam ten mo dong
// thoi gian cua nguoi do. Chay: npm run dev:mock (hoac BASE=https://localhost:5199) roi node e2e/nhat-ky-ra-vao.mjs
import { chu, chup, khang, ketThuc, loiThat, moTrang, moTrinhDuyet, QL } from './lib/chung.mjs';

const QL_GUESTS = 'quanly.moikhach@dau.edu.vn';
const browser = await moTrinhDuyet();

console.log('MH-22 -> nut "Nhat ky ra/vao" -> trang nhat ky');
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-01' });
  await page.getByRole('button', { name: /Nhật ký ra\/vào/ }).click({ timeout: 20000 });
  await page.waitForURL((u) => u.pathname === '/organizer/events/ev-01/movements', { timeout: 20000 });
  await page.locator('.ant-table-row').first().waitFor({ timeout: 20000 });
  const tong = await page.locator('.ant-table-row').count();
  khang(tong > 0, `bang co luot vao / ra (${tong} dong trang dau)`);
  let t = await chu(page);
  khang(t.includes('Vào (check-in)') && t.includes('Thời điểm') && t.includes('Cửa / trạm'), 'cot va nhan luot check-in dung');
  khang(!t.includes('@'), 'khong hien email');
  await chup(page, 'E2E_N11_1_nhat-ky-ra-vao');

  console.log('Loc theo huong "Ra": chi con dong Ra (hoac rong)');
  await page.getByText('Ra', { exact: true }).first().click();
  await page.waitForTimeout(300);
  const dongRa = await page.locator('.ant-table-row').allInnerTexts();
  khang(dongRa.every((d) => !d.includes('Vào')), `loc Ra: khong con dong Vao (${dongRa.length} dong)`);
  await page.getByText('Tất cả', { exact: true }).first().click();

  console.log('Tim theo ten -> bam ten mo dong thoi gian');
  const ten = (await page.locator('.ant-table-row').first().locator('button.ant-btn-link').innerText()).trim();
  await page.getByPlaceholder('Tìm theo họ tên').fill(ten.slice(0, 6));
  await page.waitForTimeout(300);
  const conLai = await page.locator('.ant-table-row').allInnerTexts();
  khang(conLai.length > 0 && conLai.every((d) => d.toLowerCase().includes(ten.slice(0, 6).toLowerCase())), `tim "${ten.slice(0, 6)}" -> chi dong khop`);
  await page.locator('.ant-table-row').first().locator('button.ant-btn-link').click();
  await page.locator('.ant-drawer').waitFor({ timeout: 10000 });
  khang((await page.locator('.ant-drawer').innerText()).includes(ten), 'ngan keo dong thoi gian dung nguoi');
  await chup(page, 'E2E_N11_2_dong-thoi-gian-mot-nguoi');
  await page.keyboard.press('Escape');

  console.log('Xuat CSV');
  const [tai] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Xuất CSV' }).click()]);
  khang(/^luot-ra-vao-.+\.csv$/.test(tai.suggestedFilename()), `xuat ${tai.suggestedFilename()}`);
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('Nhom Moi khach cung xem duoc (quyen nhu xem bao cao)');
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL_GUESTS, vao: '/organizer/events/ev-01/movements' });
  await page.locator('.ant-table-row').first().waitFor({ timeout: 20000 });
  khang(true, 'Nhom Moi khach mo duoc nhat ky ra/vao');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

await browser.close();
ketThuc('nhat-ky-ra-vao');
