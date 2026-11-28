// MH-23 — luong chinh cua vong nhan dien o man check-in (CLAUDE.md muc 7, 8).
// Dung lai 30/09/2026 sau khi ban cu o thu muc tam bi mat. Chay: node e2e/s23-dot2.mjs
import { EV_MO, REC, banner, chu, chup, choBanner, khang, ketThuc, khoangGui, loiThat, moTrinhDuyet, vaoCheckin } from './lib/chung.mjs';

const browser = await moTrinhDuyet();
/** Nhip toi thieu giua hai lan gui: tran 3 lan/giay = 334ms, tru sai so dong ho. */
const NHIP_MIN = 320;

console.log('Mot request tai mot thoi diem (toc do CHAM 600ms, khung moi den trong luc dang ban)');
{
  const { ctx, page, req, loi } = await vaoCheckin(browser, { kichBan: 'NO_FACE', tocDo: 'SLOW' });
  await page.waitForTimeout(6000);
  const xong = req.filter((q) => q.kt !== null);
  // Hai request CHONG nhau neu cai sau bat dau truoc khi cai truoc xong.
  const chong = xong.slice(1).filter((q, i) => q.bd < xong[i].kt - 5).length;
  khang(xong.length >= 4, `co du request de kiem (${xong.length})`);
  khang(chong === 0, `KHONG co hai request cung bay (${chong} cap chong nhau)`);
  const kg = khoangGui(req);
  khang(kg.every((k) => k >= NHIP_MIN), `khoang gui >= 334ms (nho nhat ${Math.min(...kg)}ms)`);
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('Tran 3 lan/giay o toc do NHANH (150ms) — tran tren, khong phai nhip co dinh');
{
  const { ctx, page, req } = await vaoCheckin(browser, { kichBan: 'NO_FACE', tocDo: 'FAST' });
  await page.waitForTimeout(4000);
  const kg = khoangGui(req);
  const tocDo = req.length / 4;
  khang(kg.every((k) => k >= NHIP_MIN), `khoang gui nho nhat ${Math.min(...kg)}ms (>= 334ms)`);
  khang(tocDo <= 3.2, `toc do ${tocDo.toFixed(2)} lan/giay (<= 3)`);
  await ctx.close();
}

console.log('Thu thach -> Da diem danh, roi KHOA 3 giay');
{
  const { ctx, page, req, loi } = await vaoCheckin(browser, { kichBan: 'CHAIN_ACCEPT', tocDo: 'FAST' });
  const truoc = await page.locator('section[aria-label="Đã check-in"] > div > div').count();
  await choBanner(page, /hãy chớp mắt|quay đầu sang/);
  khang(true, 'CHALLENGE_PENDING: banner hien thu thach kem ten');
  await chup(page, 'E2E_MH-23_1_thu-thach');
  await choBanner(page, /Đã check-in$/);
  // Dem NGAY luc ACCEPTED dau tien — kich ban CHAIN_ACCEPT se ghi nhan nguoi tiep theo sau khoa.
  const sauSo = await page.locator('section[aria-label="Đã check-in"] > div > div').count();
  const dongs = (await banner(page)).split('\n').map((s) => s.trim()).filter(Boolean);
  khang(
    dongs.some((d) => /Khoa|Trường|Viện|Phòng|giả lập/.test(d)) && !/\d{10}|@/.test(dongs.join(' ')),
    `ACCEPTED: ho ten + don vi, khong MSSV, khong email (${dongs.join(' | ')})`,
  );
  khang(dongs.every((d) => !d.endsWith('·')), 'ACCEPTED: khong con dau "·" cuoi dong');
  await chup(page, 'E2E_MH-23_2_da-check-in');
  // Khoa 3 giay: request ke tiep sau phan hoi ACCEPTED phai cach it nhat ~3s.
  await page.waitForTimeout(4000);
  const iA = req.findIndex((q) => q.outcome === 'ACCEPTED');
  // Do bang Resource Timing TRONG trinh duyet, khong dung su kien cua Playwright: su kien `response` den muon toi
  // ~330ms (06/11/2026 do cung luot: Playwright 2712ms, trong trinh duyet 3043ms), nen ngay truoc phai ha nguong
  // xuong 2800 ma van truot oan. Do trong trinh duyet thi kiem dung nguong 3000 cua quy tac.
  const moc = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      // N13: khung nhi phan mang huong / challengeId tren query -> khop ca "?..." sau duong dan.
      .filter((e) => /\/recognize(\?|$)/.test(e.name))
      .map((e) => [e.startTime, e.responseEnd]),
  );
  const gian = iA >= 0 && moc[iA + 1] ? Math.round(moc[iA + 1][0] - moc[iA][1]) : null;
  khang(gian !== null && gian >= 3000, `khoa 3 giay sau ACCEPTED (request ke tiep sau ${gian}ms)`);
  const ganNhat = await page.getByText('5 lượt gần nhất').locator('..').innerText();
  khang(/\p{L}/u.test(ganNhat.replace('5 lượt gần nhất', '')), 'danh sach "5 luot gan nhat" co nguoi vua diem danh');
  khang(sauSo === truoc + 1, `ban ghi chen thang vao danh sach Da diem danh (${truoc} -> ${sauSo})`);
  khang(!/\b\d{10}\b/.test(await chu(page)), 'man hinh cong khai KHONG lo MSSV day du');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('ALREADY_RECORDED: tone trung tinh, KHONG them dong moi');
{
  const { ctx, page } = await vaoCheckin(browser, { kichBan: 'ALREADY_RECORDED', tocDo: 'FAST' });
  const truoc = await page.locator('section[aria-label="Đã check-in"] > div > div').count();
  await choBanner(page, /đã check-in lúc \d{2}:\d{2}$/);
  await page.waitForTimeout(1500);
  const sau = await page.locator('section[aria-label="Đã check-in"] > div > div').count();
  khang(sau === truoc, `khong them dong moi (${truoc} -> ${sau})`);
  const nen = await page.locator('[role="status"]').first().evaluate((el) => getComputedStyle(el).backgroundColor);
  khang(nen !== 'rgb(226, 246, 232)', `KHONG to xanh nhu thanh cong (nen ${nen})`);
  await ctx.close();
}

console.log('Diem danh thu cong: mo modal -> vong nhan dien TU TAM DUNG');
{
  const { ctx, page, req } = await vaoCheckin(browser, { kichBan: 'NO_FACE', tocDo: 'FAST' });
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Check-in thủ công' }).click();
  const modal = page.locator('.ant-modal').filter({ hasText: 'Check-in thủ công' });
  await modal.waitFor();
  const soLucMo = req.length;
  await page.waitForTimeout(2000);
  khang(req.length - soLucMo <= 1, `trong luc modal mo khong gui them khung (${req.length - soLucMo})`);
  // Chon bang ban phim (mo o -> Enter chon muc dang sang): tranh bam nham dropdown dang dong.
  for (const i of [0, 1]) {
    await modal.locator('.ant-select').nth(i).click();
    await page.waitForTimeout(250);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(250);
  }
  await modal.locator('textarea').fill('Camera không nhận ra, đã đối chiếu thẻ');
  await modal.getByRole('button', { name: 'Ghi nhận' }).click();
  await modal.waitFor({ state: 'hidden' });
  const tc = await page.locator('section[aria-label="Đã check-in"] .ant-tag', { hasText: 'Thủ công' }).count();
  khang(tc >= 1, `ban ghi thu cong mang nhan "Thu cong" (${tc})`);
  const soKhuonMat = await page.locator('section[aria-label="Đã check-in"] .ant-tag', { hasText: 'Khuôn mặt' }).count();
  khang(soKhuonMat === 0, 'danh sach Da diem danh chi nhan cho Thu cong');
  await ctx.close();
}

console.log('Ket thuc phien -> sang man hinh ket qua');
{
  const { ctx, page } = await vaoCheckin(browser, { kichBan: 'NO_FACE', tocDo: 'FAST' });
  await page.getByRole('button', { name: 'Kết thúc phiên' }).click();
  const hop = page.locator('.ant-modal').filter({ hasText: 'Kết thúc phiên check-in?' });
  await hop.waitFor();
  khang(
    (await hop.innerText()).includes('Sau khi kết thúc, camera dừng nhận diện. Người đến muộn sẽ được check-in thủ công ở màn hình kết quả.'),
    'hop thoai dung cau chu da chot',
  );
  await hop.getByRole('button', { name: 'Kết thúc phiên' }).click();
  await page.waitForURL(new RegExp(`/events/${EV_MO}/results$`), { timeout: 15000 });
  khang(true, 'ket thuc xong -> MH-24 ket qua');
  await ctx.close();
}

void REC;
await browser.close();
ketThuc('Check-in: luong chinh');
