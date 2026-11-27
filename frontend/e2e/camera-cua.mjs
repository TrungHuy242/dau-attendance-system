// N10 — camera hai cua tren man quan ly + chong gia mao theo tung cua (docs/09 muc 3.4, BR-74..BR-76).
// Mot tab (du lieu mock giu theo tab). "Dien thoai" duoc gia lap NGAY TRONG TRANG bang fetch toi API tram (MSW chan),
// vi moi tab co CSDL mock rieng — luong ghep that hai thiet bi da phu o pytest tests/test_camera_cua.py.
// Chay: npm run dev:mock (hoac BASE=https://localhost:5199) roi node e2e/camera-cua.mjs
import { chu, chup, khang, ketThuc, loiThat, moTrang, moTrinhDuyet, QL } from './lib/chung.mjs';

const QL_OPS = 'quanly.vanhanh@dau.edu.vn';
const choXong = (page) =>
  page.waitForFunction(() => document.querySelectorAll('.ant-skeleton').length === 0, null, { timeout: 20000 });

/** Dien thoai gia lap: ghep ma e2e (chi co o mock) roi gui mot khung hinh JPEG ve tu canvas. */
const dienThoaiGuiKhung = (page, ma) =>
  page.evaluate(async (maGhep) => {
    const ghep = await (await fetch('/api/stations/pair', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: maGhep }),
    })).json();
    const c = document.createElement('canvas');
    c.width = 160; c.height = 120;
    const g = c.getContext('2d');
    g.fillStyle = '#5b8def'; g.fillRect(0, 0, 160, 120);
    g.fillStyle = '#f5f5f5'; g.fillRect(55, 25, 50, 65);
    const res = await fetch('/api/stations/recognize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Station-Token': ghep.stationToken },
      body: JSON.stringify({ imageBase64: c.toDataURL('image/jpeg', 0.8) }),
    });
    return { token: ghep.stationToken, outcome: (await res.json()).outcome };
  }, ma);

const browser = await moTrinhDuyet();

console.log('MH-23 (Truong ban): cong tac chong gia mao tung cua');
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-01/checkin' });
  await choXong(page);
  await page.getByText('Chống giả mạo', { exact: false }).first().waitFor({ timeout: 20000 });
  const congTac = page.getByRole('switch', { name: /Chống giả mạo/ });
  khang((await congTac.count()) === 2, `Truong ban thay 2 cong tac (Cua VAO, Cua RA) — ${await congTac.count()}`);
  khang((await chu(page)).includes('Đang tắt — đi qua là nhận') === false, 'mac dinh: ca hai cua deu bat');
  await page.getByRole('switch', { name: 'Chống giả mạo Cửa ra' }).click();
  await page.getByText('Đang tắt — đi qua là nhận').first().waitFor({ timeout: 10000 });
  khang(true, 'tat Cua RA -> hien nhan canh bao bang chu');

  console.log('Dien thoai (gia lap) lam tram Cua RA gui khung hinh -> man laptop thanh luoi 2 camera');
  const kq = await dienThoaiGuiKhung(page, 'e2e-ra');
  khang(Boolean(kq.token) && kq.outcome !== 'CHALLENGE_PENDING', `tram RA da tat chong gia mao: khong mo thu thach (${kq.outcome})`);
  const anhTram = page.locator('img[alt^="CỬA RA"]');
  await anhTram.waitFor({ timeout: 15000 });
  const t = await chu(page);
  khang(t.includes('CỬA VÀO') && t.includes('CỬA RA'), 'luoi ghi ro CUA VAO (laptop) va CUA RA (dien thoai)');
  khang(t.includes('Cửa sau') && t.includes('Laptop'), 'o camera ghi ten tram va o Laptop');
  khang(await anhTram.evaluate((img) => img.complete && img.naturalWidth > 0), 'o Cua RA hien hinh tu dien thoai');
  await page.waitForTimeout(2500); // cho lan lam moi danh sach tram co ket qua moi nhat
  await chup(page, 'E2E_MH-23_N10_1_luoi-hai-camera');

  console.log('Tat "Camera laptop" -> laptop chi giam sat');
  await page.getByRole('switch', { name: 'Camera laptop' }).click();
  await page.getByText('Laptop chỉ giám sát (tắt camera laptop)').waitFor({ timeout: 10000 });
  khang((await page.locator('video').count()) === 0, 'tat camera laptop: khong con video cua laptop');
  khang((await page.locator('img[alt^="CỬA RA"]').count()) === 1, 'van thay camera dien thoai');
  await chup(page, 'E2E_MH-23_N10_2_laptop-chi-giam-sat');

  console.log('MH-23b: dien thoai cua RA (chong gia mao dang tat) bao bang chu');
  await page.goto(new URL('/tram/e2e-ra', page.url()).toString());
  await page.getByText('CỬA RA').first().waitFor({ timeout: 20000 });
  await page.getByText('Đang tắt — đi qua là nhận').waitFor({ timeout: 20000 });
  khang(true, 'man dien thoai hien "Dang tat — di qua la nhan"');
  await chup(page, 'E2E_MH-23b_N10_3_dien-thoai-tat-chong-gia-mao');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('MH-23 (Nhom Check-in): chi thay trang thai, khong co cong tac');
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL_OPS, vao: '/organizer/events/ev-01/checkin' });
  await choXong(page);
  await page.getByText('Chống giả mạo', { exact: false }).first().waitFor({ timeout: 20000 });
  khang((await page.getByRole('switch', { name: /Chống giả mạo/ }).count()) === 0, 'Nhom Check-in khong co cong tac chong gia mao');
  khang((await page.getByRole('switch', { name: 'Camera laptop' }).count()) === 1, 'Nhom Check-in van tat / bat camera laptop duoc');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

await browser.close();
ketThuc('camera-cua');
