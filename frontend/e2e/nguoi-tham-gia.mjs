// Dot 5 + v1.1 — nguoi tham gia: MH-30 trang chinh, MH-31 ho so khuon mat HAI CACH (chup truc tiep:
// dong y, thu thach, chup, xem lai, gui, trung ho so, tu xoa, thu hoi anh xem truoc du 4 duong; tai anh
// len: sai loai, qua 5 MB, anh khong dat, xoa EXIF + thu 640px, cho xac minh, thu hoi anh xem truoc),
// MH-32 mo rong dong. Anh tien to DOT5_, V11_. Chay: node e2e/nguoi-tham-gia.mjs
import { KHACH_NGOAI, OUT, SV, choBang, chu, chup, khang, ketThuc, loiThat, moTrang, moTrinhDuyet } from './lib/chung.mjs';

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

/** Dong y (BR-23) -> buoc chon cach (BR-24). */
async function dongY(page, chupAnhDongY) {
  await page.getByRole('button', { name: /Gửi( lại)? khuôn mặt/ }).click();
  const tiep = page.getByRole('button', { name: 'Tiếp tục' });
  await tiep.waitFor();
  khang(await tiep.isDisabled(), 'BR-23: o dong y KHONG tick san — nut Tiep tuc khoa');
  const t = await page.locator('.ant-card', { hasText: 'Đồng ý sử dụng dữ liệu khuôn mặt' }).innerText();
  khang(['Mục đích', 'Dữ liệu thu', 'Ai được xem', '12 tháng', 'Cách xóa'].every((y) => t.includes(y)), 'BR-23: noi dung dong y du 5 y');
  if (chupAnhDongY) await chup(page, 'DOT5_03_MH-31-dong-y', true);
  await page.getByRole('checkbox').check();
  await tiep.click();
  await page.getByText('Chọn cách gửi khuôn mặt').waitFor();
}

/** Dong y -> chon "Chup truc tiep" -> qua thu thach -> toi buoc chup. */
async function quaThuThach(page, chupAnhThuThach) {
  await dongY(page, chupAnhThuThach);
  await page.getByRole('button', { name: /Chụp trực tiếp/ }).click();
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
  khang((await page.locator('input[type="file"]').count()) === 0, 'o chon tep chi xuat hien sau khi chon "Tai anh len"');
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

console.log('MH-31 Trung ho so tai khoan khac -> cho xac minh; tu xoa');
{
  const { ctx, page, loi } = await moTrang(browser, { email: SV, vao: '/participant/face-profile', them: [kichBan('CHAIN_ACCEPT'), guiTrung] });
  await choXong(page);
  await quaThuThach(page, false);
  await page.getByRole('button', { name: 'Chụp ảnh' }).click();
  await anhXemTruoc(page).waitFor();
  await nutGui(page).click();
  await page.getByText('Đã gửi — hồ sơ đang chờ xác minh').waitFor({ timeout: 15000 });
  const t = await chu(page);
  khang(!/trùng với|sv\.\d|@/.test(t.replace(/sv\.2100000001@dau\.edu\.vn/g, '')), 'BR-26: khong noi trung voi ai');
  await chup(page, 'DOT5_07_MH-31-cho-duyet');
  await page.getByRole('button', { name: 'Về hồ sơ khuôn mặt' }).click();
  khang((await chu(page)).includes('Chờ xác minh'), 'trang thai ho so: Cho xac minh');
  await page.getByRole('button', { name: 'Xóa dữ liệu khuôn mặt' }).click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Xóa dữ liệu khuôn mặt của bạn?' });
  await hop.waitFor();
  khang((await hop.innerText()).includes('không khôi phục được'), 'BR-28: hop xac nhan noi ro khong khoi phuc duoc');
  await hop.getByRole('button', { name: 'Xóa dữ liệu khuôn mặt' }).click();
  await page.getByRole('button', { name: 'Gửi khuôn mặt' }).waitFor({ timeout: 15000 });
  khang((await chu(page)).includes('Chưa đăng ký'), 'tu xoa xong -> Chua dang ky');
  sach(loi);
  await ctx.close();
}

console.log('MH-31 Tai anh len — kiem tep, anh khong dat, xoa EXIF, cho xac minh, thu hoi anh xem truoc');
{
  const chatLuong = (k) => `try { localStorage.setItem('dau.mock.uploadScenario', '${k}'); } catch (e) {}`;
  const oChon = (page) => page.locator('[data-testid="chon-anh"]');
  /** Anh that ve bang canvas trong trinh duyet; JPEG thi gan them doan APP1 Exif co chuoi GPS gia. */
  async function taoAnh(page, { loai = 'image/jpeg', rong = 1600, cao = 1200, exif = true } = {}) {
    const so = await page.evaluate(async ({ loai, rong, cao }) => {
      const c = document.createElement('canvas');
      c.width = rong;
      c.height = cao;
      const g = c.getContext('2d');
      g.fillStyle = 'rgb(200, 180, 160)';
      g.fillRect(0, 0, rong, cao);
      g.fillStyle = 'rgb(90, 60, 40)';
      g.beginPath();
      g.ellipse(rong / 2, cao / 2, rong / 6, cao / 3, 0, 0, Math.PI * 2);
      g.fill();
      const b = await new Promise((xong) => c.toBlob(xong, loai, 0.9));
      return [...new Uint8Array(await b.arrayBuffer())];
    }, { loai, rong, cao });
    let buf = Buffer.from(so);
    if (exif && loai === 'image/jpeg') {
      const than = Buffer.concat([Buffer.from('Exif\0\0', 'binary'), Buffer.from('MM\0\x2a\0\0\0\x08\0\0\0\0\0\0', 'binary'), Buffer.from('GPS 16.0544N 108.2022E · DAU-TEST-CAMERA', 'utf8')]);
      const dau = Buffer.from([0xff, 0xe1, (than.length + 2) >> 8, (than.length + 2) & 0xff]);
      buf = Buffer.concat([buf.subarray(0, 2), dau, than, buf.subarray(2)]);
    }
    return buf;
  }
  /** Cung luat voi `hasExif` (src/shared/utils/image.ts). */
  const coExif = (b) => {
    for (let i = 0; i + 4 <= b.length; i++) {
      if (b[i] === 0xff && b[i + 1] === 0xe1 && b.toString('latin1', i + 4, i + 8) === 'Exif') return true;
      if (b.toString('latin1', i, i + 4) === 'eXIf') return true;
    }
    return false;
  };
  /** Kich thuoc JPEG doc tu doan SOF0 / SOF2. */
  const kichThuocJpeg = (b) => {
    for (let i = 2; i + 9 < b.length; ) {
      if (b[i] !== 0xff) return null;
      const m = b[i + 1];
      if (m === 0xc0 || m === 0xc2) return { cao: b.readUInt16BE(i + 5), rong: b.readUInt16BE(i + 7) };
      i += 2 + b.readUInt16BE(i + 2);
    }
    return null;
  };

  // --- Ca 1: tep sai loai, qua 5 MB, anh KHONG DAT (mo) -> bao ly do, khong luu gi ---
  {
    const { ctx, page, loi } = await moTrang(browser, { email: SV, vao: '/participant/face-profile', them: [chatLuong('BLURRY')] });
    await choXong(page);
    await dongY(page, false);
    await chup(page, 'V11_01_MH-31-chon-cach');
    khang((await chu(page)).includes('Tải ảnh lên thì hồ sơ cần ban tổ chức đối chiếu giấy tờ ở sự kiện đầu tiên bạn tham gia. Chụp trực tiếp thì không cần.'), 'man chon cach ghi ro cau nhac doi chieu giay to');
    await page.getByRole('button', { name: /Tải ảnh lên/ }).click();
    await oChon(page).setInputFiles({ name: 'mat.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') });
    await page.getByText('Chỉ nhận ảnh JPG hoặc PNG.').waitFor();
    khang(true, 'tep GIF -> "Chi nhan anh JPG hoac PNG", khong gui di');
    await oChon(page).setInputFiles({ name: 'to.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
    await page.getByText('Ảnh lớn hơn 5 MB. Chọn ảnh nhỏ hơn.').waitFor();
    khang(true, 'tep > 5 MB -> bao qua dung luong, khong gui di');
    await oChon(page).setInputFiles({ name: 'mo.jpg', mimeType: 'image/jpeg', buffer: await taoAnh(page) });
    await anhXemTruoc(page).waitFor();
    await nutGui(page).click();
    await page.getByText('Ảnh chưa đạt — hệ thống không lưu gì').waitFor({ timeout: 15000 });
    khang((await chu(page)).includes('Ảnh bị mờ'), 'anh mo -> may chu bao ly do cu the "Anh bi mo"');
    await chup(page, 'V11_02_MH-31-anh-khong-dat');
    await page.getByRole('button', { name: 'Hủy', exact: true }).click();
    khang((await chu(page)).includes('Hợp lệ'), 'anh khong dat -> ho so giu nguyen "Hop le"');
    sach(loi);
    await ctx.close();
  }

  // --- Ca 2: anh dat — xoa EXIF, thu 640px, cho xac minh; thu hoi anh xem truoc ---
  {
    const { ctx, page, loi } = await moTrang(browser, { email: SV, vao: '/participant/face-profile' });
    await choXong(page);
    await dongY(page, false);
    await page.getByRole('button', { name: /Tải ảnh lên/ }).click();
    // Duong "chon anh khac": chon PNG truoc, roi chon JPEG co EXIF.
    await oChon(page).setInputFiles({ name: 'mat.png', mimeType: 'image/png', buffer: await taoAnh(page, { loai: 'image/png', exif: false }) });
    await anhXemTruoc(page).waitFor();
    const urlPng = await anhXemTruoc(page).getAttribute('src');
    khang(urlPng?.startsWith('blob:'), 'anh PNG duoc nhan, xem truoc la object URL trong bo nho');
    const anhGoc = await taoAnh(page);
    khang(coExif(anhGoc), 'anh mau truoc khi chon CO EXIF (de kiem co nghia)');
    await page.getByRole('button', { name: /Chọn ảnh khác/ }).click();
    khang(!(await conSong(page, urlPng)), 'BR-30 duong "chon anh khac": object URL cu da thu hoi');
    await oChon(page).setInputFiles({ name: 'mat-co-gps.jpg', mimeType: 'image/jpeg', buffer: anhGoc });
    await anhXemTruoc(page).waitFor();
    const url = await anhXemTruoc(page).getAttribute('src');
    await chup(page, 'V11_03_MH-31-xem-truoc-tai-len', true);
    const yeuCau = page.waitForRequest((r) => r.url().endsWith('/api/me/face-profile/upload') && r.method() === 'POST');
    await nutGui(page).click();
    const than = (await yeuCau).postDataJSON();
    const gui = Buffer.from(than.imageBase64.slice(than.imageBase64.indexOf(',') + 1), 'base64');
    khang(than.imageBase64.startsWith('data:image/jpeg;base64,'), 'gui di anh JPEG da ve lai, khong phai tep goc');
    khang(!coExif(gui), 'anh gui len KHONG con thong tin EXIF');
    khang(!gui.toString('latin1').includes('GPS 16.0544N'), 'anh gui len khong con chuoi GPS cua tep goc');
    const kt = kichThuocJpeg(gui);
    khang(kt !== null && Math.max(kt.rong, kt.cao) <= 640, `canh dai anh gui len <= 640px (${kt?.rong}x${kt?.cao})`);
    await page.getByText('Đã gửi — hồ sơ đang chờ xác minh').waitFor({ timeout: 15000 });
    khang(!(await conSong(page, url)), 'BR-30 duong "gui": object URL da thu hoi');
    khang(!(await chu(page)).includes('Đã gửi — hồ sơ hợp lệ'), 'BR-26: anh tai len KHONG thanh Hop le');
    await chup(page, 'V11_04_MH-31-cho-xac-minh');
    await page.getByRole('button', { name: 'Về hồ sơ khuôn mặt' }).click();
    khang((await chu(page)).includes('Chờ xác minh') && (await chu(page)).includes('gặp ban tổ chức để xác nhận'), 'ho so: "Cho xac minh" kem huong dan xuat trinh giay to');
    // Duong "huy" va "roi trang".
    await dongY(page, false);
    await page.getByRole('button', { name: /Tải ảnh lên/ }).click();
    await oChon(page).setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: anhGoc });
    await anhXemTruoc(page).waitFor();
    const urlHuy = await anhXemTruoc(page).getAttribute('src');
    await page.getByRole('button', { name: 'Hủy', exact: true }).click();
    khang(!(await conSong(page, urlHuy)), 'BR-30 duong "huy": object URL da thu hoi');
    await dongY(page, false);
    await page.getByRole('button', { name: /Tải ảnh lên/ }).click();
    await oChon(page).setInputFiles({ name: 'b.jpg', mimeType: 'image/jpeg', buffer: anhGoc });
    await anhXemTruoc(page).waitFor();
    const urlRoi = await anhXemTruoc(page).getAttribute('src');
    await page.getByRole('menuitem', { name: 'Trang chính' }).click();
    await page.waitForURL((u) => u.pathname === '/participant');
    khang(!(await conSong(page, urlRoi)), 'BR-30 duong "roi trang": object URL da thu hoi');
    const luu = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    khang(!/data:image|blob:/.test(luu), 'khong luu anh vao localStorage / sessionStorage');
    sach(loi);
    await ctx.close();
  }
}

console.log('MH-31 Chua xac nhan email -> chan gui');
{
  const { ctx, page, loi } = await moTrang(browser, { email: SV_CHUA_XAC_NHAN, vao: '/participant/face-profile' });
  await choXong(page);
  khang((await chu(page)).includes('Tài khoản chưa được xác nhận'), 'BR-03: bao can xac nhan email');
  khang((await page.getByRole('button', { name: /Gửi( lại)? khuôn mặt/ }).count()) === 0, 'BR-03: khong co nut gui');
  await chup(page, 'DOT5_08_MH-31-chua-xac-nhan');
  sach(loi);
  await ctx.close();
}

console.log('MH-32 Lich su tham gia — mo rong dong');
{
  const { ctx, page, loi } = await moTrang(browser, { email: SV, vao: '/participant/history?tab=da-ket-thuc' });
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

// Phan hoi test tay chuc nang 6 (12/11/2026): ve het han -> "Lam lai thu thach" -> qua roi ma cau het han van con.
// Va F5 o man xem lai: tai lai trang khong con anh.
console.log('MH-31 Ve het han -> lam lai thu thach: khong con loi cu; F5 o man xem lai');
{
  const { ctx, page, loi } = await moTrang(browser, { email: SV, vao: '/participant/face-profile', them: [kichBan('CHAIN_ACCEPT'), cham] });
  // Dong ho gia (van chay binh thuong) de tua qua han ve 3 phut ma khong phai doi that.
  await page.clock.install();
  await page.goto(page.url());
  await choXong(page);
  await quaThuThach(page, false);
  await page.getByRole('button', { name: 'Chụp ảnh' }).click();
  await anhXemTruoc(page).waitFor();
  await page.clock.fastForward('04:00');
  await nutGui(page).click();
  await page.getByText('Thử thách đã hết hạn — làm lại thử thách.').waitFor({ timeout: 15000 });
  await chup(page, 'V12_07_MH-31-ve-het-han');
  await page.getByRole('button', { name: 'Làm lại thử thách' }).click();
  await page.getByRole('button', { name: 'Chụp ảnh' }).waitFor({ timeout: 30000 });
  const t = await chu(page);
  khang(!t.includes('hết hạn'), 'lam lai thu thach xong: KHONG con cau "het han" cua lan gui truoc');
  khang((await page.locator('.ant-alert-error').count()) === 0, 'lam lai thu thach xong: khong con hop loi do');
  await chup(page, 'V12_08_MH-31-lam-lai-sach');
  // F5 o man xem lai: anh khong duoc luu, tai lai ve trang trang thai.
  await page.getByRole('button', { name: 'Chụp ảnh' }).click();
  await anhXemTruoc(page).waitFor();
  await page.reload();
  // Sau F5 app khoi dong lai ("Dang tai...") roi moi lay phien — cho the trang thai hien ra.
  await page.getByText('Trạng thái hồ sơ').waitFor({ timeout: 20000 });
  khang((await anhXemTruoc(page).count()) === 0, 'F5 o man xem lai -> ve trang ho so, khong con anh');
  await chup(page, 'V12_10_MH-31-sau-F5');
  khang(!(await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).includes('data:image'), 'khong luu anh vao localStorage / sessionStorage');
  sach(loi);
  await ctx.close();
}

// Phan hoi test tay chuc nang 5 (11/11/2026): khong tim ra cho xem / huy su kien da dang ky, chua co nhac lich.
console.log('MH-30/32 Su kien da dang ky — tab Sap toi, huy, file lich, khung nhac');
{
  const { ctx, page, loi } = await moTrang(browser, { email: SV });
  await choXong(page);
  const nhac = page.locator('[data-nhac-su-kien] .ant-alert');
  const soNhac = await nhac.count();
  khang(soNhac === 1, `MH-30: dung MOT dong nhac (su kien dang dien ra), khong lap danh sach ben duoi (${soNhac})`);
  if (soNhac > 0) console.log('    nhac:', (await nhac.first().innerText()).replace(/\n/g, ' / '));
  khang(await page.getByRole('button', { name: /Xem tất cả/ }).isVisible(), 'MH-30: co nut "Xem tat ca" sang MH-32');
  khang((await page.locator('.ant-list-item .ant-tag').filter({ has: page.locator('.anticon-clock-circle') }).count()) > 0, 'MH-30: danh sach co nhan dem nguoc');
  await chup(page, 'V12_01_MH-30-nhac-su-kien', true);

  await page.getByRole('button', { name: /Xem tất cả/ }).click();
  await page.waitForURL((u) => u.pathname === '/participant/history' && !u.search.includes('tab='));
  const dong = page.locator('[data-dong-sap-toi]');
  await dong.first().waitFor({ timeout: 15000 });
  const tab = await page.locator('.ant-tabs-tab-active').innerText();
  khang(tab.includes('Sắp tới'), `MH-32: mo mac dinh tab "Sap toi" (${tab})`);
  khang((await page.getByRole('menuitem', { name: 'Sự kiện đã đăng ký' }).count()) === 1, 'menu doi ten "Su kien da dang ky"');
  await chup(page, 'V12_02_MH-32-sap-toi', true);

  // Them vao lich: tai file .ics, noi dung dung dinh dang, khong luu gi o localStorage.
  const [tai] = await Promise.all([page.waitForEvent('download'), dong.first().getByRole('button', { name: /Thêm vào lịch/ }).click()]);
  const duong = await tai.path();
  const { readFileSync } = await import('node:fs');
  const ics = readFileSync(duong, 'utf-8');
  khang(/^lich-SK-\d{4}-\d+\.ics$/.test(tai.suggestedFilename()), `file lich ten "${tai.suggestedFilename()}"`);
  khang(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.includes('TRIGGER:-P1D') && ics.includes('TRIGGER:-PT1H'), 'file .ics dung dinh dang, nhac truoc 1 ngay + 1 gio');
  khang(!(await page.evaluate(() => JSON.stringify(localStorage))).includes('VCALENDAR'), 'khong luu file lich vao localStorage');

  // Su kien dang dien ra ma minh da check-in: van con han huy nhung may chu chan -> hien dung cau may chu, dong con nguyen.
  const nutHuy = { has: page.getByRole('button', { name: 'Hủy đăng ký' }) };
  const dongDangDienRa = dong.filter({ hasText: 'Đang diễn ra' }).filter(nutHuy).first();
  if (await dongDangDienRa.count()) {
    await dongDangDienRa.getByRole('button', { name: 'Hủy đăng ký' }).click();
    await page.locator('.ant-modal').filter({ hasText: 'Hủy đăng ký sự kiện này?' }).getByRole('button', { name: 'Hủy đăng ký' }).click();
    await page.getByText('Bạn đã check-in sự kiện này, không hủy đăng ký được.').waitFor({ timeout: 10000 });
    khang(await dongDangDienRa.isVisible(), 'da check-in -> may chu tu choi huy, hien dung ly do, dong con nguyen');
  }

  // Huy ngay tren dong: hop hoi lai -> "Da huy dang ky" -> dong bien mat; trang cong khai thay ngay (chung khoa cache).
  const dongHuy = dong.filter({ hasNotText: 'Đang diễn ra' }).filter(nutHuy).first();
  const ma = await dongHuy.getAttribute('data-dong-sap-toi');
  const ten = await dongHuy.locator('a').first().innerText();
  const truoc = await dong.count();
  await dongHuy.getByRole('button', { name: 'Hủy đăng ký' }).click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Hủy đăng ký sự kiện này?' });
  await hop.waitFor();
  await chup(page, 'V12_03_MH-32-hoi-huy');
  await hop.getByRole('button', { name: 'Hủy đăng ký' }).click();
  await page.getByText('Đã hủy đăng ký').waitFor({ timeout: 10000 });
  await page.waitForFunction((m) => !document.querySelector(`[data-dong-sap-toi="${m}"]`), ma, { timeout: 10000 });
  khang((await dong.count()) === truoc - 1, `huy ${ma} -> dong bien mat (${truoc} -> ${await dong.count()})`);
  // Dong da qua han huy: khong co nut Huy, co ly do bang chu.
  const quaHan = dong.filter({ hasText: 'Đã quá hạn đăng ký, không hủy được nữa.' });
  if (await quaHan.count()) khang((await quaHan.first().getByRole('button', { name: 'Hủy đăng ký' }).count()) === 0, 'qua han huy: khong co nut Huy, co ly do');

  await page.getByRole('tab', { name: 'Đã kết thúc' }).click();
  await page.waitForURL((u) => u.search.includes('tab=da-ket-thuc'));
  await choBang(page);
  khang(true, 'tab "Da ket thuc" -> bang ket qua, duong dan ?tab=da-ket-thuc');

  // MH-05: the da dang ky van co link "Xem chi tiet"; su kien vua huy khong con nhan "Ban da dang ky".
  await page.goto(page.url().replace(/\/participant.*$/, '/events'));
  await page.locator('.ant-card').first().waitFor({ timeout: 15000 });
  await choXong(page);
  const daDangKy = page.locator('.ant-card').filter({ hasText: 'Bạn đã đăng ký' });
  // Danh sach "da dang ky" (GET /me/registrations) ve sau danh sach su kien — cho no ve roi moi dem.
  await daDangKy.first().waitFor({ timeout: 15000 });
  const n = await daDangKy.count();
  khang(n > 0 && (await daDangKy.filter({ hasText: 'Xem chi tiết' }).count()) === n, `MH-05: ${n} the da dang ky deu con link "Xem chi tiet"`);
  khang((await page.locator('.ant-card').filter({ hasText: ten }).filter({ hasText: 'Bạn đã đăng ký' }).count()) === 0, `MH-05: "${ten}" vua huy khong con "Ban da dang ky"`);
  await chup(page, 'V12_04_MH-05-the-da-dang-ky');
  sach(loi);
  await ctx.close();
}

await browser.close();
ketThuc('Nguoi tham gia (dot 5)');
