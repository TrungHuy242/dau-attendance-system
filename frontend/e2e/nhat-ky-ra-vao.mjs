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

console.log('BR-67 (Truong ban, phien da xac nhan ev-04): them luot Ra kem ly do, roi xoa');
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-04/movements' });
  await page.locator('.ant-table-row').first().waitFor({ timeout: 20000 });
  const ten = (await page.locator('.ant-table-row').first().locator('button.ant-btn-link').innerText()).trim();
  await page.locator('.ant-table-row').first().locator('button.ant-btn-link').click();
  const ngan = page.locator('.ant-drawer');
  await ngan.getByRole('button', { name: 'Thêm lượt' }).waitFor({ timeout: 10000 });
  khang(true, `Truong ban thay nut "Them luot" o dong thoi gian cua ${ten}`);
  const truoc = await ngan.locator('.ant-timeline-item').count();
  await ngan.getByRole('button', { name: 'Thêm lượt' }).click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Thêm lượt ra / vào' });
  await hop.waitFor({ timeout: 10000 });
  // Mot gio truoc, theo dinh dang o chon thoi diem (gio cua trinh duyet)
  const luc = await page.evaluate(() => {
    const d = new Date(Date.now() - 3600_000);
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
  });
  await hop.locator('#sua-luot-luc').fill(luc);
  await hop.locator('#sua-luot-luc').press('Enter');
  // Doi bang chon ngay dong han — bam nut khi bang con dang mo / dang chay hieu ung thi click bi nuot.
  await page.locator('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
  khang((await hop.locator('#sua-luot-luc').inputValue()) === luc, `o thoi diem nhan ${luc}`);
  await hop.locator('#lydo-reason').fill('Quên check-out ở cửa ra');
  await hop.getByRole('button', { name: 'Thêm lượt' }).click();
  // Hoi quy: truoc day hop bi dung lai khi dong thoi gian lam moi -> mat callback thanh cong, hop khong dong.
  await page.getByText('Đã lưu, có ghi lịch sử sửa.').waitFor({ timeout: 10000 });
  await hop.waitFor({ state: 'hidden', timeout: 5000 });
  khang(true, 'luu xong: bao thanh cong + hop tu dong');
  await page.waitForFunction((n) => document.querySelectorAll('.ant-drawer .ant-timeline-item').length === n + 1, truoc, { timeout: 10000 });
  khang((await ngan.innerText()).includes('Quên check-out ở cửa ra'), 'luot moi hien ly do trong dong thoi gian');
  await chup(page, 'E2E_N11_3_them-luot-sau-xac-nhan');

  await ngan.getByRole('button', { name: 'Xóa' }).last().click();
  const hopXoa = page.locator('.ant-modal').filter({ hasText: 'Xóa lượt này?' });
  await hopXoa.locator('#lydo-reason').fill('Thêm nhầm khi kiểm tra');
  await hopXoa.getByRole('button', { name: 'Xóa lượt' }).click();
  await page.waitForFunction((n) => document.querySelectorAll('.ant-drawer .ant-timeline-item').length === n, truoc, { timeout: 10000 });
  khang(true, 'xoa luot vua them -> dong thoi gian ve nhu cu');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('Phien CHUA xac nhan (ev-01): khong co nut "Them luot"');
{
  const { ctx, page } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-01/movements' });
  await page.locator('.ant-table-row').first().waitFor({ timeout: 20000 });
  await page.locator('.ant-table-row').first().locator('button.ant-btn-link').click();
  await page.locator('.ant-drawer .ant-timeline-item').first().waitFor({ timeout: 10000 });
  khang((await page.locator('.ant-drawer').getByRole('button', { name: 'Thêm lượt' }).count()) === 0, 'phien dang mo: khong sua luot o day');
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
