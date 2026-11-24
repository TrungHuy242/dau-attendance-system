// Dot 3a/3b chuyen huong — mo hinh su kien: MH-20/21/22/23/24/25, MH-10/12/13, nguoi tham gia.
// Moi man hinh it nhat hai anh, tien to DOT3A_ / DOT3B_. Chay: node e2e/su-kien.mjs
import { ADMIN, QL, SV, choBang, chu, chup, khang, ketThuc, loiThat, moTrang, moTrinhDuyet, vaoCheckin } from './lib/chung.mjs';

const browser = await moTrinhDuyet();
const QL_MOI = 'quanly.moi@dau.edu.vn';
/** Doi het Skeleton — trang da co du lieu that (hoac trang thai rong/loi). */
const choXong = (page) =>
  page.waitForFunction(() => document.querySelectorAll('.ant-skeleton, .ant-spin-spinning').length === 0, null, { timeout: 20000 });
const sach = (loi) => khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);

console.log('MH-20 Su kien toi quan ly');
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL });
  await choBang(page);
  const t = await chu(page);
  khang(t.includes('Sự kiện tôi quản lý') && t.includes('Nháp'), 'MH-20: tieu de + co ban nhap trong bang');
  await chup(page, 'DOT3A_01_MH-20');
  sach(loi);
  await ctx.close();
}
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL_MOI });
  await choXong(page);
  const t = await chu(page);
  khang(t.includes('Bạn chưa có sự kiện nào.') && t.includes('Tạo sự kiện'), 'MH-20 rong: loi giai thich + nut tao');
  await chup(page, 'DOT3A_02_MH-20-rong');
  sach(loi);
  await ctx.close();
}

console.log('MH-21 Tao / sua su kien');
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/new' });
  const tao = page.getByRole('button', { name: 'Tạo bản nháp' });
  await tao.waitFor();
  khang((await page.locator('.ant-menu-item-selected').innerText()).includes('Tạo sự kiện'), 'MH-21: menu "Tao su kien" dang chon');
  // Bo trong ten -> loi hien duoi dung o, khong goi may chu.
  await tao.click();
  await page.getByText('Nhập tên sự kiện').waitFor({ timeout: 5000 });
  khang(true, 'MH-21: bo trong ten -> loi "Nhap ten su kien" duoi o');
  // So nguoi KHONG tick san "Khong gioi han": de trong -> loi duoi o, o so nguoi bam duoc.
  khang(await page.getByText('Nhập số người tối đa hoặc chọn "Không giới hạn"').isVisible(), 'MH-21: de trong so nguoi -> loi duoi o');
  const soNguoi = page.locator('#sk-capacity');
  const khongGioiHan = page.getByRole('checkbox', { name: 'Không giới hạn' });
  khang((await soNguoi.isEnabled()) && !(await khongGioiHan.isChecked()), 'MH-21: o so nguoi bat san, "Khong gioi han" khong tick san');
  await chup(page, 'DOT3A_03_MH-21-loi', true);

  // Tick "Khong gioi han" -> o so nguoi khoa, loi mat; bo tick -> o trong lai, nhap duoc.
  await khongGioiHan.check();
  // Kiem form chay bat dong bo (zodResolver): cho loi bien mat chu khong doc ngay.
  await page.getByText('Nhập số người tối đa hoặc chọn "Không giới hạn"').waitFor({ state: 'detached', timeout: 5000 });
  khang(await soNguoi.isDisabled(), 'tick Khong gioi han -> o so khoa, het loi');
  await khongGioiHan.uncheck();
  khang((await soNguoi.isEnabled()) && (await soNguoi.inputValue()) === '', 'bo tick -> o so nguoi trong, nhap duoc');
  // Nhap qua tran -> roi o thi tu ve tran 100.000 (khong de may chu bao loi 500).
  await soNguoi.fill('99999999');
  await soNguoi.blur();
  khang((await soNguoi.inputValue()).replace(/\D/g, '') === '100000', `qua tran -> tu ve 100000 (${await soNguoi.inputValue()})`);
  await soNguoi.fill('150');
  await chup(page, 'DOT3A_03a_MH-21-so-nguoi');

  await page.locator('input[placeholder="Hội thảo Kiến trúc xanh"]').fill('Tọa đàm Kiến trúc đô thị');
  await page.locator('input[placeholder="Hội trường A"]').fill('Hội trường B');
  await tao.click();
  await page.waitForURL((u) => /\/organizer\/events\/ev-[^/]+$/.test(u.pathname), { timeout: 15000 });
  await choXong(page);
  const t = await chu(page);
  khang(t.includes('Tọa đàm Kiến trúc đô thị'), 'MH-21: tao xong -> sang MH-22 cua su kien moi');
  khang(t.includes('0 / 150 người'), 'MH-22: so cho hien "0 / 150 nguoi"');
  khang(t.includes('Công bố sự kiện trước khi mở phiên check-in.'), 'MH-22 ban nhap: nut mo phien khoa KEM ly do');
  khang(
    (await page.getByRole('button', { name: /Công bố$/ }).isEnabled()) && (await page.locator('#cong-bo-khoa').count()) === 0,
    'MH-22 ban nhap chua toi gio: nut Cong bo bam duoc, khong co dong ly do khoa',
  );
  // docs/04 muc 5.1: xoa ban nhap vua tao -> ve MH-20, ban nhap khong con trong bang.
  await page.getByRole('button', { name: /Xóa bản nháp$/ }).click();
  const hopXoa = page.locator('.ant-modal').filter({ hasText: 'Xóa bản nháp này?' });
  await hopXoa.waitFor();
  await chup(page, 'DOT3A_03b_MH-22-xoa-ban-nhap', true);
  await hopXoa.getByRole('button', { name: /Xóa bản nháp$/ }).click();
  await page.waitForURL((u) => u.pathname === '/organizer', { timeout: 15000 });
  await choBang(page);
  khang(!(await chu(page)).includes('Tọa đàm Kiến trúc đô thị'), 'xoa ban nhap -> ve MH-20, ban nhap khong con');
  await chup(page, 'DOT3A_03c_MH-20-da-xoa');
  sach(loi);
  await ctx.close();
}
{
  // Ban nhap qua gio bat dau: may chu tu choi cong bo -> nut khoa KEM ly do (phan hoi test tay 09/11/2026).
  // Du lieu mock giu trong sessionStorage, nen tua dong ho trinh duyet 15 ngay roi tai lai:
  // ban nhap ev-09 (bat dau sau 14 ngay) thanh qua gio.
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-09' });
  await page.getByRole('button', { name: /Công bố$/ }).waitFor({ timeout: 15000 });
  khang(await page.getByRole('button', { name: /Công bố$/ }).isEnabled(), 'ev-09 truoc gio: nut Cong bo bam duoc');
  await page.clock.setFixedTime(Date.now() + 15 * 24 * 60 * 60 * 1000);
  await page.goto(page.url());
  const khoa = page.locator('#cong-bo-khoa');
  await khoa.waitFor({ timeout: 15000 });
  khang(
    (await page.getByRole('button', { name: /Công bố$/ }).isDisabled()) &&
      (await khoa.innerText()) === 'Giờ bắt đầu đã qua. Sửa thời gian trước khi công bố.',
    'ban nhap qua gio bat dau: nut Cong bo khoa KEM ly do',
  );
  await chup(page, 'DOT3A_03d_MH-22-cong-bo-qua-gio');
  sach(loi);
  await ctx.close();
}
{
  // BR-33: doi dia diem su kien da cong bo -> may chu doi ly do -> hop ly do mo ra.
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-08/edit' });
  const o = page.locator('input[placeholder="Hội trường A"]');
  await o.waitFor({ timeout: 15000 });
  await o.fill('Sân trường');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Vì sao đổi thời gian hoặc địa điểm?' });
  await hop.waitFor({ timeout: 15000 });
  khang(true, 'BR-33: doi dia diem sau cong bo -> hop "Vi sao doi..." mo ra');
  await chup(page, 'DOT3A_04_MH-21-ly-do');
  await hop.locator('textarea').fill('Hội trường đang sửa chữa');
  await hop.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await page.waitForURL((u) => u.pathname === '/organizer/events/ev-08', { timeout: 15000 });
  await choXong(page);
  khang((await chu(page)).includes('Sân trường'), 'BR-33: nhap ly do -> luu, MH-22 hien dia diem moi');
  sach(loi);
  await ctx.close();
}

console.log('MH-21 So nguoi — tao khong gioi han, sua thap hon so da dang ky');
{
  // Tao su kien KHONG gioi han -> chi tiet ghi so nguoi khong kem tran.
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/new' });
  await page.getByRole('button', { name: 'Tạo bản nháp' }).waitFor();
  await page.locator('input[placeholder="Hội thảo Kiến trúc xanh"]').fill('Ngày hội không giới hạn');
  await page.locator('input[placeholder="Hội trường A"]').fill('Sân trường');
  await page.getByRole('checkbox', { name: 'Không giới hạn' }).check();
  await page.getByRole('button', { name: 'Tạo bản nháp' }).click();
  await page.waitForURL((u) => /\/organizer\/events\/ev-[^/]+$/.test(u.pathname), { timeout: 15000 });
  await choXong(page);
  const t = await chu(page);
  khang(t.includes('Ngày hội không giới hạn') && /Số chỗ\s*:?\s*0 người/.test(t), 'tao Khong gioi han -> chi tiet "0 nguoi", khong co tran');
  // Mo sua: o "Khong gioi han" dang tick, o so khoa.
  await page.getByRole('button', { name: /Sửa$/ }).click();
  await page.locator('#sk-capacity').waitFor({ timeout: 15000 });
  khang(await page.getByRole('checkbox', { name: 'Không giới hạn' }).isChecked(), 'mo sua su kien khong gioi han -> o "Khong gioi han" dang tick');
  // Loi da gap (30/10): bo tick o trang sua bi tick lai ngay (React Hook Form tra gia tri ban dau khi gap undefined).
  await page.getByRole('checkbox', { name: 'Không giới hạn' }).uncheck();
  khang(
    !(await page.getByRole('checkbox', { name: 'Không giới hạn' }).isChecked()) && (await page.locator('#sk-capacity').isEnabled()),
    'trang sua: bo tick "Khong gioi han" -> bo duoc, o so nguoi mo de nhap',
  );
  await page.locator('#sk-capacity').fill('300');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await page.waitForURL((u) => /\/organizer\/events\/ev-[^/]+$/.test(u.pathname), { timeout: 15000 });
  await choXong(page);
  khang((await chu(page)).includes('0 / 300 người'), 'doi tu Khong gioi han sang 300 -> chi tiet "0 / 300 nguoi"');
  sach(loi);
  await ctx.close();
}
{
  // ev-08 da du 12/12: ha so nguoi xuong 5 -> may chu tu choi, loi hien DUNG duoi o so nguoi.
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-08/edit' });
  const soNguoi = page.locator('#sk-capacity');
  await soNguoi.waitFor({ timeout: 15000 });
  await soNguoi.fill('5');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await page.getByText('Tối thiểu 12').waitFor({ timeout: 15000 });
  khang(true, 'ha so nguoi thap hon so da dang ky -> "Toi thieu 12" duoi o so nguoi');
  await chup(page, 'DOT3A_03d_MH-21-so-nguoi-thap-hon-dang-ky');
  khang(loiThat(loi).every((x) => /409|Conflict/i.test(x)), `console chi co loi 409 mong doi (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('MH-21 Su kien da mo phien — khoa gio bat dau (B10)');
{
  // ev-01 dang dien ra, phien dang mo: o gio bat dau khoa kem ly do bang chu.
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-01/edit' });
  const oBatDau = page.locator('#sk-startsAt');
  await oBatDau.waitFor({ timeout: 15000 });
  khang(await oBatDau.isDisabled(), 'B10: da mo phien -> o "Bat dau" khoa');
  khang((await chu(page)).includes('Đã mở phiên check-in — không đổi được giờ bắt đầu.'), 'B10: ly do khoa ghi bang chu');
  khang(await page.locator('#sk-endsAt').isEnabled(), 'B10: o "Ket thuc" van sua duoc (de keo dai)');
  await chup(page, 'DOT3A_03e_MH-21-khoa-gio-bat-dau');
  sach(loi);
  await ctx.close();
}

console.log('MH-22 Chi tiet su kien');
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-11' });
  await choBang(page);
  const t = await chu(page);
  khang(/Mở được từ \d{2}:\d{2}/.test(t), 'BR-11: qua som -> nut "Mo phien" khoa KEM gio mo bang chu');
  khang(await page.getByRole('button', { name: /Mở phiên check-in/ }).isDisabled(), 'BR-11: nut Mo phien bi khoa');
  khang(t.includes('Hồ sơ khuôn mặt') && !/embedding|imageUrl/.test(t), 'MH-22: cot ho so khuon mat chi trang thai');
  await chup(page, 'DOT3A_05_MH-22-qua-som', true);
  sach(loi);
  await ctx.close();
}
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-07' });
  await choBang(page);
  const nut = page.getByRole('button', { name: /Mở phiên check-in/ });
  khang(await nut.isEnabled(), 'BR-11: trong khung -> nut Mo phien bat');
  khang((await page.getByRole('button', { name: /Xóa bản nháp$/ }).count()) === 0, 'su kien da cong bo: khong co nut Xoa ban nhap');
  await chup(page, 'DOT3A_06_MH-22-mo-duoc', true);
  await nut.click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Mở phiên check-in?' });
  await hop.waitFor();
  await hop.getByRole('button', { name: 'Mở phiên check-in' }).click();
  await page.waitForURL((u) => u.pathname === '/organizer/events/ev-07/checkin', { timeout: 15000 });
  khang(true, 'mo phien xong -> sang MH-23 cua dung su kien');
  sach(loi);
  await ctx.close();
}

console.log('MH-23 BR-18: nguoi quan ly khong tu check-in thu cong');
{
  const { ctx, page, loi } = await vaoCheckin(browser, { kichBan: 'NO_FACE' });
  await page.getByRole('button', { name: 'Check-in thủ công' }).click();
  const modal = page.locator('.ant-modal').filter({ hasText: 'Check-in thủ công' });
  await modal.waitFor();
  await modal.locator('.ant-select').first().click();
  await page.waitForTimeout(400);
  const luaChon = await page.locator('.ant-select-dropdown:visible .ant-select-item-option').allInnerTexts();
  khang(
    luaChon.length > 0 && !luaChon.some((x) => x.includes('Nguyễn Hữu Giảng')),
    `BR-18: danh sach chon KHONG co chinh nguoi quan ly (${luaChon.length} lua chon)`,
  );
  await page.keyboard.press('Escape');
  await modal.getByRole('button', { name: 'Hủy' }).click();
  sach(loi);
  await ctx.close();
}

console.log('MH-25 Thong ke & xuat danh sach');
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/reports?eventId=ev-03' });
  await choBang(page);
  const t = await chu(page);
  khang(/30([.,]0+)?\s?%/.test(t) && t.includes('Tỷ lệ thủ công'), 'MH-25: ev-03 ty le thu cong 30%');
  khang(!/@dau\.edu\.vn/.test(t), 'MH-25: bang khong hien email');
  await chup(page, 'DOT3A_07_MH-25', true);
  await page.goto(page.url().split('?')[0]);
  await page.getByText('Tỷ lệ thủ công').waitFor({ timeout: 20000 });
  const chon = await page.locator('.ant-select-selection-item').first().innerText();
  khang(!(await chu(page)).includes('Chưa chọn sự kiện') && /SK-\d{4}-\d{3}/.test(chon), `MH-25: mo khong kem eventId -> tu chon san mot su kien (${chon})`);
  await chup(page, 'DOT3A_08_MH-25-chon-san');
  sach(loi);
  await ctx.close();
}

console.log('Admin: MH-10, MH-12, MH-13');
{
  const { ctx, page, loi } = await moTrang(browser, { email: ADMIN, vao: '/admin' });
  await choXong(page);
  const t = await chu(page);
  khang(t.includes('Sự kiện đã công bố') && t.includes('Hồ sơ chờ xác minh'), 'MH-10: the so lieu theo su kien');
  await chup(page, 'DOT3A_09_MH-10');

  await page.goto(page.url().replace(/\/admin.*$/, '/admin/events'));
  await choBang(page);
  khang((await chu(page)).includes('Tất cả sự kiện'), 'MH-12: tieu de "Tat ca su kien"');
  khang((await page.locator('button:has(.anticon-lock)').count()) > 0, 'BR-09: nut doi bi khoa kem icon o su kien da ket thuc / dang mo');
  await chup(page, 'DOT3A_10_MH-12');
  await page.locator('button:has(.anticon-swap)').first().click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Đổi người quản lý' });
  await hop.waitFor();
  khang((await hop.innerText()).includes('Hiện tại:'), 'MH-12: hop doi hien nguoi quan ly hien tai');
  await chup(page, 'DOT3A_11_MH-12-doi');
  await hop.getByRole('button', { name: 'Hủy' }).click();

  await page.goto(page.url().replace(/\/admin.*$/, '/admin/face-profiles'));
  await choBang(page);
  const bang = await page.locator('.ant-table-thead').innerText();
  khang(bang.includes('Đơn vị') && !bang.includes('MSSV'), `MH-13: cot don vi, khong cot MSSV (${bang.replace(/\s+/g, ' ')})`);
  await chup(page, 'DOT3A_12_MH-13');
  sach(loi);
  await ctx.close();
}

console.log('Nguoi tham gia: trang chinh, lich su');
{
  const { ctx, page, loi } = await moTrang(browser, { email: SV });
  await choXong(page);
  const t = await chu(page);
  khang(t.includes('Sự kiện sắp tới đã đăng ký') && t.includes('Hồ sơ khuôn mặt'), 'trang chinh: ho so khuon mat + su kien sap toi da dang ky');
  await chup(page, 'DOT3A_13_trang-chinh-nguoi-tham-gia');
  await page.getByRole('menuitem', { name: 'Sự kiện đã đăng ký' }).click();
  // MH-32 mo tab "Sap toi" truoc; bang ket qua nam o tab "Da ket thuc".
  await page.getByRole('tab', { name: 'Đã kết thúc' }).click();
  await choBang(page);
  const ls = await page.locator('.ant-table-thead').innerText();
  khang(ls.includes('Sự kiện'), 'MH-32: cot su kien');
  await chup(page, 'DOT3A_14_MH-32');
  sach(loi);
  await ctx.close();
}

console.log('Dot 3b — canh bao dang ky, cot thao tac khong bi cat');
/** Moi nut trong bang nam tron trong khung nhin va khong bi cat chu. */
const nutKhongCat = (page) =>
  page.locator('.ant-table-row button').evaluateAll((bs) =>
    bs.filter((b) => b.getBoundingClientRect().right > window.innerWidth + 1 || b.scrollWidth > b.clientWidth + 1).length,
  );
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL });
  await choBang(page);
  const dong = (ma) => page.locator('.ant-table-row', { hasText: ma }).innerText();
  khang((await dong('SK-2026-008')).includes('Đã đủ chỗ'), 'MH-20: su kien day cho co canh bao "Da du cho"');
  khang((await dong('SK-2026-011')).includes('Hết hạn đăng ký'), 'MH-20: su kien qua han co canh bao "Het han dang ky"');
  khang(!(await dong('SK-2026-004')).includes('Hết hạn đăng ký'), 'MH-20: su kien da ket thuc KHONG gan canh bao');
  await chup(page, 'DOT3B_04_MH-20-canh-bao');
  await page.goto(page.url().replace(/\/organizer.*$/, '/organizer/events/ev-08'));
  await choBang(page);
  khang((await page.locator('.ant-card').first().innerText()).includes('Đã đủ chỗ'), 'MH-22: the thong tin co canh bao "Da du cho"');
  await chup(page, 'DOT3B_05_MH-22-du-cho');
  sach(loi);
  await ctx.close();
}
{
  const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-05/results' });
  await choBang(page);
  khang((await nutKhongCat(page)) === 0, 'MH-24: nut "Check-in" tren tung dong khong bi cat');
  await chup(page, 'DOT3B_06_MH-24');
  sach(loi);
  await ctx.close();
}
{
  const { ctx, page, loi } = await moTrang(browser, { email: ADMIN, vao: '/admin/events' });
  await choBang(page);
  khang((await nutKhongCat(page)) === 0, 'MH-12: nut "Doi" tren tung dong khong bi cat');
  sach(loi);
  await ctx.close();
}

await browser.close();
ketThuc('Su kien (dot 3a/3b)');
