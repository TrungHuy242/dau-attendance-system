// v1.1 — xac minh giay to tai su kien (UC-25, BR-36): MH-22 thay truoc ai "Cho xac minh"; MH-23
// gap ho so cho xac minh -> banner "Chao {ho ten} — vui long xuat trinh giay to", vao khung "Cho xac
// minh", vong nhan dien CHAY TIEP; "Giay to khop" -> co ban ghi; "Khong khop" (bat buoc ly do) ->
// khong ban ghi. Man rong va dien thoai doc. Anh tien to V11_. Chay: node e2e/checkin-xac-minh.mjs
import { EV_MO, OUT, choBanner, chu, chup, khang, ketThuc, loiThat, moTrang, moTrinhDuyet, vaoCheckin } from './lib/chung.mjs';

const browser = await moTrinhDuyet();
const DOC = { width: 390, height: 844 };
const sach = (loi) => khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
const khung = (page) => page.locator('[data-testid="khung-cho-xac-minh"]');
const daCheckIn = (page) => page.locator('section[aria-label="Đã check-in"]');
/** So nguoi da check-in, doc tu tieu de "Da check-in (n)" cua cot ben phai. */
const soDaCheckIn = async (page) => Number((await daCheckIn(page).locator('strong').first().innerText()).match(/\((\d+)\)/)?.[1] ?? -1);
const choXong = (page) =>
  page.waitForFunction(() => document.querySelectorAll('.ant-skeleton, .ant-spin-spinning').length === 0, null, { timeout: 20000 });

console.log('MH-22 Chi tiet su kien — thay truoc ai "Cho xac minh"');
{
  const { ctx, page, loi } = await moTrang(browser, { vao: `/organizer/events/${EV_MO}` });
  await page.getByText(/người đăng ký đang "Chờ xác minh"/).waitFor({ timeout: 20000 });
  await choXong(page);
  const t = await chu(page);
  khang(/2 người đăng ký đang "Chờ xác minh"/.test(t), 'MH-22: canh bao "2 nguoi dang ky dang Cho xac minh" kem ten');
  khang((await page.locator('.ant-table-row', { hasText: 'Chờ xác minh' }).count()) >= 1, 'MH-22: cot ho so hien nhan "Cho xac minh"');
  await chup(page, 'V11_20_MH-22-cho-xac-minh', true);
  sach(loi);
  await ctx.close();
}

console.log('MH-23 man rong — ho so cho xac minh: banner, khung cho, vong chay tiep, khop / khong khop');
{
  const { ctx, page, loi, req } = await vaoCheckin(browser, { kichBan: 'CHAIN_VERIFY' });
  await choBanner(page, /mời gặp ban tổ chức để xác nhận/);
  const bannerChu = await page.locator('[role="status"]').first().innerText();
  khang(/^Chào .+ — mời gặp ban tổ chức để xác nhận$/.test(bannerChu.trim()), `banner: "Chao {ho ten} — vui long xuat trinh giay to..." (${bannerChu.trim()})`);
  khang(!/\d{10}|@/.test(bannerChu), 'banner khong lo MSSV, email (SEC-02)');
  const soCheckInTruoc = await soDaCheckIn(page);
  khang(soCheckInTruoc > 0, `danh sach Da check-in dem duoc (${soCheckInTruoc} dong) — de phep so sanh duoi co nghia`);
  await chup(page, 'V11_21_MH-23-banner-xuat-trinh-giay-to');

  await khung(page).getByText('Chờ xác minh (2)').waitFor({ timeout: 30000 });
  khang(true, 'ca hai nguoi cho xac minh deu vao khung "Cho xac minh (2)"');
  const soGuiLuc = req.length;
  await page.waitForTimeout(2500);
  khang(req.length > soGuiLuc, `vong nhan dien CHAY TIEP, khong dung cho nguoi quan ly (${soGuiLuc} -> ${req.length} khung)`);
  khang((await soDaCheckIn(page)) === soCheckInTruoc, `NEEDS_VERIFICATION KHONG them ai vao danh sach Da check-in (van ${soCheckInTruoc})`);
  await chup(page, 'V11_22_MH-23-khung-cho-xac-minh', true);

  // B10 (01/11/2026): bam "Ket thuc phien" khi con nguoi cho -> hop bao truoc so nguoi phai check-in thu cong.
  await page.getByRole('button', { name: /Kết thúc phiên$/ }).click();
  const hopDong = page.locator('.ant-modal').filter({ hasText: 'Kết thúc phiên check-in?' });
  await hopDong.waitFor();
  khang((await hopDong.innerText()).includes('Còn 2 người chờ xác minh'), 'B10: hop ket thuc phien bao "Con 2 nguoi cho xac minh"');
  await chup(page, 'V11_22b_MH-23-ket-thuc-con-nguoi-cho');
  await hopDong.getByRole('button', { name: /Hủy/ }).click();
  await hopDong.waitFor({ state: 'hidden' });

  // Giay to khop.
  const dauTien = khung(page).locator('.ant-list-item').first();
  const ten1 = (await dauTien.locator('.ten-cho-xac-minh').innerText()).trim();
  await dauTien.click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Xác nhận đúng người' });
  await hop.waitFor();
  khang((await hop.innerText()).includes(ten1) && !/\d{10}|@/.test(await hop.innerText()), 'hop doi chieu: ho ten + don vi, khong MSSV / email');
  await chup(page, 'V11_23_MH-23-hop-doi-chieu');
  const gui1 = req.length;
  await hop.getByRole('button', { name: /Xác nhận đúng người/ }).click();
  await page.getByText('Đã xác nhận — ghi nhận check-in bằng khuôn mặt').waitFor({ timeout: 15000 });
  khang(req.length > gui1, 'trong luc mo hop doi chieu, vong nhan dien van chay');
  await khung(page).getByText('Chờ xác minh (1)').waitFor({ timeout: 15000 });
  await daCheckIn(page).getByText(ten1).first().waitFor({ timeout: 15000 });
  khang((await soDaCheckIn(page)) === soCheckInTruoc + 1, `"Giay to khop" -> ${ten1} vao danh sach Da check-in (${soCheckInTruoc} -> ${soCheckInTruoc + 1})`);

  // Khong khop.
  const thuHai = khung(page).locator('.ant-list-item').first();
  const ten2 = (await thuHai.locator('.ten-cho-xac-minh').innerText()).trim();
  await thuHai.click();
  await hop.getByRole('button', { name: /Không đúng người/ }).click();
  // Hop LY DO nhan ra bang o nhap ly do: chu "Khong dung nguoi" gio co ca o hop xac nhan (ten nut).
  const hopLyDo = page.locator('.ant-modal').filter({ has: page.locator('textarea') });
  await hopLyDo.waitFor();
  khang(await hopLyDo.getByRole('button', { name: /Không đúng người/ }).isDisabled(), '"Khong khop" bat buoc ly do — chua nhap thi nut khoa');
  await hopLyDo.locator('textarea').fill('Ảnh trên thẻ không phải người này');
  await chup(page, 'V11_24_MH-23-khong-khop-ly-do');
  await hopLyDo.getByRole('button', { name: /Không đúng người/ }).click();
  await page.getByText('Đã ghi "Không đúng người" — không ghi nhận check-in').waitFor({ timeout: 15000 });
  await khung(page).getByText('Chờ xác minh (0)').waitFor({ timeout: 15000 });
  const soTen2 = await daCheckIn(page).getByText(ten2).count();
  const soSau = await soDaCheckIn(page);
  khang(
    soTen2 === 0 && soSau === soCheckInTruoc + 1,
    `"Khong khop" -> ${ten2} KHONG vao danh sach Da check-in (ten2 hien ${soTen2} lan; dem ${soSau}, mong ${soCheckInTruoc + 1})`,
  );
  khang((await chu(page)).includes('Chưa có ai chờ xác minh giấy tờ.'), 'khung rong: "Chua co ai cho xac minh giay to."');
  sach(loi);
  await ctx.close();
}

console.log('MH-23 dien thoai doc — khung cho xac minh duoi banner');
{
  const { ctx, page, loi } = await vaoCheckin(browser, { kichBan: 'CHAIN_VERIFY', viewport: DOC });
  await khung(page).getByText(/Chờ xác minh \([12]\)/).waitFor({ timeout: 30000 });
  await choBanner(page, /mời gặp ban tổ chức để xác nhận/);
  // Chup NGAY (khong qua `chup` co doi): banner chi giu 3 giay roi sang luot ke tiep.
  await page.screenshot({ path: `${OUT}/V11_25_MH-23-dien-thoai-banner.png` });
  const tran = await page.locator('[role="status"] span, [role="status"] strong').evaluateAll((ds) =>
    ds.filter((d) => d.getBoundingClientRect().right > window.innerWidth + 1).length,
  );
  khang(tran === 0, `banner "xuat trinh giay to" khong tran ngang o 390px (${tran} phan tu tran)`);
  // Do banner va khung trong CUNG mot lan ve: banner doi nguoi moi 3 giay va doi chieu cao, hai lan `boundingBox()`
  // rieng re co the roi vao hai bo cuc khac nhau (truoc day chap chon ~1/5 luot).
  const { banDay, banY, kY } = await page.evaluate(() => {
    const b = document.querySelector('[role="status"]')?.getBoundingClientRect();
    const k = document.querySelector('[data-testid="khung-cho-xac-minh"]')?.getBoundingClientRect();
    return { banDay: b ? b.bottom : null, banY: b ? b.top : null, kY: k ? k.top : null };
  });
  khang(banDay !== null && kY !== null && kY >= banDay - 1, `khung cho xac minh NAM DUOI banner (banner ${Math.round(banY ?? -1)}–${Math.round(banDay ?? -1)}, khung ${Math.round(kY ?? -1)})`);
  khang(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'khong cuon ngang o 390px');
  await khung(page).scrollIntoViewIfNeeded();
  await chup(page, 'V11_26_MH-23-dien-thoai-khung', true);
  await khung(page).locator('.ant-list-item').first().click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Xác nhận đúng người' });
  await hop.waitFor();
  await chup(page, 'V11_27_MH-23-dien-thoai-hop');
  await hop.getByRole('button', { name: /Xác nhận đúng người/ }).click();
  await page.getByText('Đã xác nhận — ghi nhận check-in bằng khuôn mặt').waitFor({ timeout: 15000 });
  khang(true, 'dien thoai: "Giay to khop" bam duoc, ghi nhan thanh cong');
  sach(loi);
  await ctx.close();
}

await browser.close();
ketThuc('Check-in: xac minh giay to (v1.1)');
