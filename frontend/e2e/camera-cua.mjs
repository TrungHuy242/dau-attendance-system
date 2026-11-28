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

console.log('MH-23 (Truong ban): che do chong gia mao tung cua');
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-01/checkin' });
  await choXong(page);
  await page.getByText('Chống giả mạo', { exact: false }).first().waitFor({ timeout: 20000 });
  const oChon = page.getByRole('combobox', { name: /Chống giả mạo/ });
  khang((await oChon.count()) === 2, `Truong ban thay 2 o chon che do (Cua vao, Cua ra) — ${await oChon.count()}`);
  khang((await chu(page)).includes('Đang tắt — đi qua là nhận') === false, 'chua cua nao tat');
  // AntD: nhan gia tri dang chon de len o input -> bam vao khung bao ngoai cua Select.
  await page.locator('.ant-select', { has: page.getByRole('combobox', { name: 'Chống giả mạo Cửa ra' }) }).click();
  const moDanh = page.locator('.ant-select-dropdown:visible');
  khang((await moDanh.innerText()).includes('Thụ động') && (await moDanh.innerText()).includes('Có động tác'), 'co du 3 che do: Thu dong / Co dong tac / Tat');
  await moDanh.getByText('Tắt', { exact: true }).click();
  await page.getByText('Đang tắt — đi qua là nhận').first().waitFor({ timeout: 10000 });
  khang(true, 'chon Tat o Cua ra -> hien nhan canh bao bang chu');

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

  console.log('Luong hinh truc tiep (WebSocket): dien thoai gui khung DO -> o Cua RA doi sang do');
  await page.evaluate(async (ma) => {
    const c = document.createElement('canvas');
    c.width = 160; c.height = 120;
    const g = c.getContext('2d'); g.fillStyle = '#e02020'; g.fillRect(0, 0, 160, 120);
    const anh = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/ws/stations/preview`);
    await new Promise((ok) => { ws.onopen = ok; });
    ws.send(JSON.stringify({ stationToken: ma }));
    await new Promise((ok) => { ws.onmessage = ok; });
    for (let i = 0; i < 5; i++) { ws.send(anh); await new Promise((r) => setTimeout(r, 150)); }
    window.__wsDienThoai = ws;
  }, kq.token);
  const doMau = () => page.locator('img[alt^="CỬA RA"]').evaluate((img) => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 4;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, 4, 4);
    const [r, gg, b] = g.getImageData(1, 1, 1, 1).data; return { r, g: gg, b };
  });
  await page.waitForFunction(() => {
    const img = document.querySelector('img[alt^="CỬA RA"]');
    if (!img || !img.complete) return false;
    const c = document.createElement('canvas'); c.width = 4; c.height = 4;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, 4, 4);
    const [r, , b] = g.getImageData(1, 1, 1, 1).data; return r > 180 && b < 90;
  }, null, { timeout: 10000 });
  const mau = await doMau();
  khang(mau.r > 180 && mau.b < 90, `o Cua RA hien khung tu luong truc tiep (mau do: ${JSON.stringify(mau)})`);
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
  khang((await page.getByRole('combobox', { name: /Chống giả mạo/ }).count()) === 0, 'Nhom Check-in khong co o chon che do chong gia mao');
  khang((await chu(page)).includes('Có động tác'), 'Nhom Check-in thay nhan che do hien tai');
  khang((await page.getByRole('switch', { name: 'Camera laptop' }).count()) === 1, 'Nhom Check-in van tat / bat camera laptop duoc');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

await browser.close();
ketThuc('camera-cua');
