// Dot 5 — nguoi tham gia: MH-30 trang chinh, MH-31 ho so khuon mat (dong y, thu thach, chup,
// xem lai, gui, trung ho so, tu xoa, thu hoi anh xem truoc du 4 duong), MH-32 mo rong dong.
// Anh tien to DOT5_. Chay: node e2e/nguoi-tham-gia.mjs
import { KHACH_NGOAI, OUT, SV, chu, chup, khang, ketThuc, loiThat, moTrang, moTrinhDuyet } from './lib/chung.mjs';

const browser = await moTrinhDuyet();
const SV_CHUA_XAC_NHAN = 'sv.2100000080@dau.edu.vn';
const choXong = (page) =>
  page.waitForFunction(() => document.querySelectorAll('.ant-skeleton, .ant-spin-spinning').length === 0, null, { timeout: 20000 });
const sach = (loi) => khang(loiThat(loi).filter((l) => !/getUserMedia|NotAllowed/.test(l)).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
const kichBan = (k) => `try { localStorage.setItem('dau.mock.recognitionScenario', '${k}'); } catch (e) {}`;
/** Tra loi cham (600ms) de loi nhac thu thach dung lau du de chup. */
const cham = `try { localStorage.setItem('dau.mock.recognitionSpeed', 'SLOW'); } catch (e) {}`;
const guiTrung = `try { localStorage.setItem('dau.mock.enrollScenario', 'DUPLICATE'); } catch (e) {}`;
/** Object URL con doc duoc khong — da thu hoi thi fetch that bai. */
const conSong = (page, url) =>
  page.evaluate(async (u) => {
    try {
      await fetch(u);
      return true;
    } catch {
      return false;
    }
  }, url);
/** Nut Gui co icon nen ten truy cap la "send Gửi" — so khop theo duoi. */
const nutGui = (page) => page.getByRole('button', { name: /Gửi$/ }).last();
const anhXemTruoc = (page) => page.locator('[data-testid="anh-xem-truoc"]');

/** Dong y -> qua thu thach -> toi buoc chup. */
async function quaThuThach(page, chupAnhThuThach) {
  await page.getByRole('button', { name: /Gửi( lại)? khuôn mặt/ }).click();
  const tiep = page.getByRole('button', { name: 'Tiếp tục' });
  await tiep.waitFor();
  khang(await tiep.isDisabled(), 'BR-23: o dong y KHONG tick san — nut Tiep tuc khoa');
  const t = await page.locator('.ant-card', { hasText: 'Đồng ý sử dụng dữ liệu khuôn mặt' }).innerText();
  khang(['Mục đích', 'Dữ liệu thu', 'Ai được xem', '12 tháng', 'Cách xóa'].every((y) => t.includes(y)), 'BR-23: noi dung dong y du 5 y');
  if (chupAnhThuThach) await chup(page, 'DOT5_03_MH-31-dong-y', true);
  await page.getByRole('checkbox').check();
  await tiep.click();
  if (chupAnhThuThach) {
    await page.waitForFunction(() => /chớp mắt|Quay đầu/.test(document.querySelector('[role="status"]')?.textContent ?? ''), null, { timeout: 20000 });
    // Chup NGAY (khong qua `chup` co doi 450ms): loi nhac chi dung trong mot nhip tra loi.
    await page.screenshot({ path: `${OUT}/DOT5_04_MH-31-thu-thach.png`, fullPage: true });
  }
  await page.getByRole('button', { name: 'Chụp ảnh' }).waitFor({ timeout: 30000 });
  khang(true, 'qua thu thach chong gia mao -> sang buoc chup');
}

console.log('MH-30 Trang chinh');
{
  const { ctx, page, loi } = await moTrang(browser, { email: SV });
  await choXong(page);
  const t = await chu(page);
  khang(t.includes('Sự kiện sắp tới đã đăng ký') && t.includes('Hồ sơ khuôn mặt'), 'MH-30: hai khoi su kien sap toi + ho so');
  khang((await page.locator('.ant-list-item').count()) > 0, 'MH-30: co su kien sap toi da dang ky');
  await chup(page, 'DOT5_01_MH-30');
  sach(loi);
  await ctx.close();
}
{
  const { ctx, page, loi } = await moTrang(browser, { email: KHACH_NGOAI });
  await choXong(page);
  khang((await chu(page)).includes('Bạn chưa đăng ký sự kiện nào sắp diễn ra.'), 'MH-30 rong: loi giai thich + nut Tim su kien');
  await chup(page, 'DOT5_02_MH-30-rong');
  sach(loi);
  await ctx.close();
}

console.log('MH-31 Gui lai khuon mat — dong y, thu thach, xem lai, thu hoi anh xem truoc');
{
  const { ctx, page, loi } = await moTrang(browser, { email: SV, vao: '/participant/face-profile', them: [kichBan('CHAIN_ACCEPT'), cham] });
  await choXong(page);
  khang((await page.locator('input[type="file"]').count()) === 0, 'BR-24: khong co o tai anh len');
  await quaThuThach(page, true);
  // Duong 1 — CHUP LAI.
  await page.getByRole('button', { name: 'Chụp ảnh' }).click();
  await anhXemTruoc(page).waitFor();
  const url1 = await anhXemTruoc(page).getAttribute('src');
  khang(url1?.startsWith('blob:'), `anh xem truoc la object URL trong bo nho (${url1?.slice(0, 12)})`);
  await chup(page, 'DOT5_05_MH-31-xem-truoc', true);
  await page.getByRole('button', { name: 'Chụp lại' }).click();
  khang(!(await conSong(page, url1)), 'BR-30 duong 1: Chup lai -> object URL cu da thu hoi');
  // Duong 2 — GUI.
  await page.getByRole('button', { name: 'Chụp ảnh' }).click();
  await anhXemTruoc(page).waitFor();
  const url2 = await anhXemTruoc(page).getAttribute('src');
  await nutGui(page).click();
  await page.getByText('Đã gửi — hồ sơ hợp lệ').waitFor({ timeout: 15000 });
  khang(!(await conSong(page, url2)), 'BR-30 duong 2: Gui -> object URL da thu hoi');
  await chup(page, 'DOT5_06_MH-31-hop-le');
  await page.getByRole('button', { name: 'Về hồ sơ khuôn mặt' }).click();
  // Duong 3 — HUY.
  await quaThuThach(page, false);
  await page.getByRole('button', { name: 'Chụp ảnh' }).click();
  await anhXemTruoc(page).waitFor();
  const url3 = await anhXemTruoc(page).getAttribute('src');
  await page.getByRole('button', { name: 'Hủy', exact: true }).click();
  khang(!(await conSong(page, url3)), 'BR-30 duong 3: Huy -> object URL da thu hoi');
  // Duong 4 — ROI TRANG.
  await quaThuThach(page, false);
  await page.getByRole('button', { name: 'Chụp ảnh' }).click();
  await anhXemTruoc(page).waitFor();
  const url4 = await anhXemTruoc(page).getAttribute('src');
  await page.getByRole('menuitem', { name: 'Trang chính' }).click();
  await page.waitForURL((u) => u.pathname === '/participant');
  khang(!(await conSong(page, url4)), 'BR-30 duong 4: Roi trang -> object URL da thu hoi');
  sach(loi);
  await ctx.close();
}

console.log('MH-31 Trung ho so tai khoan khac -> cho quan tri vien xem xet; tu xoa');
{
  const { ctx, page, loi } = await moTrang(browser, { email: SV, vao: '/participant/face-profile', them: [kichBan('CHAIN_ACCEPT'), guiTrung] });
  await choXong(page);
  await quaThuThach(page, false);
  await page.getByRole('button', { name: 'Chụp ảnh' }).click();
  await anhXemTruoc(page).waitFor();
  await nutGui(page).click();
  await page.getByText('Đã gửi — đang chờ quản trị viên xem xét').waitFor({ timeout: 15000 });
  const t = await chu(page);
  khang(!/trùng với|sv\.\d|@/.test(t.replace(/sv\.2100000001@dau\.edu\.vn/g, '')), 'BR-26: khong noi trung voi ai');
  await chup(page, 'DOT5_07_MH-31-cho-duyet');
  await page.getByRole('button', { name: 'Về hồ sơ khuôn mặt' }).click();
  khang((await chu(page)).includes('Chờ duyệt trùng'), 'trang thai ho so: Cho duyet trung');
  await page.getByRole('button', { name: 'Xóa dữ liệu khuôn mặt' }).click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Xóa dữ liệu khuôn mặt của bạn?' });
  await hop.waitFor();
  khang((await hop.innerText()).includes('không khôi phục được'), 'BR-28: hop xac nhan noi ro khong khoi phuc duoc');
  await hop.getByRole('button', { name: 'Xóa dữ liệu khuôn mặt' }).click();
  await page.getByRole('button', { name: 'Gửi khuôn mặt' }).waitFor({ timeout: 15000 });
  khang((await chu(page)).includes('Chưa có hồ sơ'), 'tu xoa xong -> Chua co ho so');
  sach(loi);
  await ctx.close();
}

console.log('MH-31 Chua xac nhan email -> chan gui');
{
  const { ctx, page, loi } = await moTrang(browser, { email: SV_CHUA_XAC_NHAN, vao: '/participant/face-profile' });
  await choXong(page);
  khang((await chu(page)).includes('Cần xác nhận email trước'), 'BR-03: bao can xac nhan email');
  khang((await page.getByRole('button', { name: /Gửi( lại)? khuôn mặt/ }).count()) === 0, 'BR-03: khong co nut gui');
  await chup(page, 'DOT5_08_MH-31-chua-xac-nhan');
  sach(loi);
  await ctx.close();
}

console.log('MH-32 Lich su tham gia — mo rong dong');
{
  const { ctx, page, loi } = await moTrang(browser, { email: SV, vao: '/participant/history' });
  // Dong khung Skeleton luc dang tai CUNG la `.ant-table-row` — cho dong co du lieu that (ma su kien).
  const dongDau = page.locator('.ant-table-row').filter({ hasText: 'SK-' }).first();
  await dongDau.waitFor({ timeout: 20000 });
  await chup(page, 'DOT5_09_MH-32');
  await dongDau.click();
  await page.locator('.ant-table-expanded-row').getByText('Mở phiên lúc').waitFor({ timeout: 15000 });
  khang(true, 'bam dong -> mo rong, hien chi tiet');
  await chup(page, 'DOT5_10_MH-32-mo-rong');
  sach(loi);
  await ctx.close();
}

await browser.close();
ketThuc('Nguoi tham gia (dot 5)');
