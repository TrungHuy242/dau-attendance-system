// MH-23 + MH-23b — tram camera dien thoai ghep bang ma QR (docs/09 muc 3, N3).
// Chay: npm run dev:mock (hoac BASE=https://localhost:5199) roi node e2e/tram.mjs
// Moi tab co CSDL mock rieng: dien thoai dung ma `e2e-ra` (chi co o mock). Luong ghep that phu o pytest test_tram.py.
import { banner, chu, chup, choBanner, khang, ketThuc, loiThat, moTrang, moTrinhDuyet, vaoCheckin } from './lib/chung.mjs';

const browser = await moTrinhDuyet();

console.log('Laptop: hop "Tram dien thoai" — tao ma QR, danh sach, go tram');
{
  const { ctx, page, loi } = await vaoCheckin(browser, { kichBan: 'NO_FACE', tocDo: 'FAST' });
  await page.getByRole('button', { name: 'Trạm điện thoại' }).click();
  const hop = page.getByRole('dialog', { name: 'Trạm camera điện thoại' });
  await hop.waitFor();
  khang(/Đang tạm dừng/.test(await banner(page)), 'mo hop thi vong nhan dien tu tam dung');
  await hop.getByText('Chưa có trạm điện thoại nào.').waitFor();
  khang(true, 'trang thai rong: "Chua co tram dien thoai nao"');
  await hop.getByRole('button', { name: 'Tạo mã QR' }).click();
  await hop.locator('.ant-qrcode canvas, .ant-qrcode svg').first().waitFor();
  const t = await hop.innerText();
  khang(/hết hạn lúc \d{2}:\d{2}/.test(t), 'hien ma QR kem gio het han');
  await hop.getByText('Chờ quét mã').waitFor({ timeout: 10000 });
  khang(/Cửa ra · trạm 1/.test(t) || /Cửa ra · trạm 1/.test(await hop.innerText()), 'tram RA mac dinh, ten tu dat "Cua ra · tram 1"');
  khang(!/[0-9a-f]{32,}/.test(await hop.innerText()), 'ma ghep KHONG hien thanh chu tren man hinh (chi trong QR)');
  await chup(page, 'E2E_MH-23_RV5_hop-tram-qr');
  await hop.getByRole('button', { name: 'Gỡ' }).click();
  await page.getByRole('dialog', { name: 'Gỡ trạm này?' }).getByRole('button', { name: 'Gỡ' }).click();
  await hop.getByText('Đã gỡ').waitFor({ timeout: 10000 });
  khang(true, 'go tram -> trang thai "Da go"');
  await hop.getByRole('button', { name: 'Close' }).click().catch(() => page.keyboard.press('Escape'));
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('Dien thoai (390x844, KHONG dang nhap): /tram/e2e-ra -> CUA RA, check-out qua thu thach');
{
  const t = await moTrang(browser, { email: '', vao: '/tram/e2e-ra', kichBan: 'CHAIN_ACCEPT', viewport: { width: 390, height: 844 } });
  const guiTram = [];
  t.page.on('request', (r) => {
    if (r.url().includes('/api/stations/recognize')) guiTram.push(r.headers());
  });
  await t.page.getByText('CỬA RA').waitFor({ timeout: 20000 });
  await t.page.locator('[data-testid="khung-huong-dan"]').waitFor({ timeout: 20000 });
  await choBanner(t.page, /Đã check-out — tạm biệt/);
  const bn = await banner(t.page);
  khang(!/\d{10}|@/.test(bn), `banner: ho ten + don vi, khong MSSV / email (${bn.replace(/\n/g, ' | ')})`);
  khang(guiTram.length > 0 && guiTram.every((h) => h['x-station-token'] && !h.authorization), `gui ma tram o X-Station-Token, khong Authorization (${guiTram.length} request)`);
  const rong = await t.page.evaluate(() => document.documentElement.scrollWidth);
  khang(rong <= 390, `khong cuon ngang (scrollWidth ${rong})`);
  khang(/tải lại trang thì phải quét mã mới/.test(await chu(t.page)), 'nhac: ma tram chi giu trong trang');
  await chup(t.page, 'E2E_MH-23b_RV6_dien-thoai-tram');
  khang(loiThat(t.loi).length === 0, `console sach (${loiThat(t.loi).join(' | ')})`);
  await t.ctx.close();
}

console.log('Dien thoai: ma sai / da dung -> bao bang chu, khong bat camera');
{
  const t = await moTrang(browser, { email: '', vao: '/tram/ma-khong-ton-tai', viewport: { width: 390, height: 844 } });
  await t.page.getByText('Không ghép được trạm').waitFor({ timeout: 20000 });
  khang(/không hợp lệ hoặc đã được dùng/.test(await chu(t.page)), 'ly do bang chu tu may chu');
  khang((await t.page.locator('[data-testid="khung-huong-dan"]').count()) === 0, 'khong bat camera');
  khang(!t.page.url().includes('/login'), 'KHONG bi day ve trang dang nhap (403, khong phai 401)');
  await chup(t.page, 'E2E_MH-23b_RV7_ma-sai');
  await t.ctx.close();
}

await browser.close();
ketThuc('tram');
