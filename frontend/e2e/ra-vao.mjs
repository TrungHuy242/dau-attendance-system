// MH-23 — ra / vao (docs/09, N2): tram VAO / RA, ba con so, banner Tam biet, nhan "Da ra", check-out thu cong,
// tram RA tren dien thoai. Chay: npm run dev:mock (hoac BASE=https://localhost:5199) roi node e2e/ra-vao.mjs
import { banner, chu, chup, choBanner, khang, ketThuc, loiThat, moTrinhDuyet, vaoCheckin } from './lib/chung.mjs';

const browser = await moTrinhDuyet();

/** Doc ba con so tren thanh tram: Da vao / Dang trong hoi truong / Da ra. */
async function demTram(page) {
  const t = await chu(page);
  const so = (nhan) => Number(new RegExp(`${nhan}\\s+(\\d+)`).exec(t)?.[1] ?? NaN);
  return { vao: so('Đã vào'), trong: so('Đang trong hội trường'), ra: so('Đã ra') };
}

console.log('Tram VAO: check-in nhu cu, thanh tram hien huong + ba con so');
const { ctx, page, req, loi } = await vaoCheckin(browser, { kichBan: 'CHAIN_ACCEPT', tocDo: 'FAST' });
{
  const truoc = await demTram(page);
  khang(Number.isFinite(truoc.vao) && truoc.trong + truoc.ra === truoc.vao, `ba con so khop nhau (${JSON.stringify(truoc)})`);
  khang(truoc.ra === 0, 'seed chua ai ra');
  await choBanner(page, /Đã check-in$/);
  const sau = await demTram(page);
  khang(sau.vao === truoc.vao + 1 && sau.trong === truoc.trong + 1, `check-in tang Da vao + Dang trong (${JSON.stringify(sau)})`);
  // N13: khung gui NHI PHAN (image/jpeg), huong tren query; tram VAO khong gui direction (mac dinh IN).
  khang(req.length > 0 && req.every((q) => q.r.headers()['content-type'] === 'image/jpeg'), `khung nhan dien gui nhi phan image/jpeg (${req.length} request)`);
  khang(req.every((q) => !new URL(q.r.url()).searchParams.has('direction')), 'tram VAO KHONG gui direction');
  await chup(page, 'E2E_MH-23_RV1_tram-vao');
}

console.log('Doi sang tram RA: banner moi, gui direction=OUT, check-out qua thu thach');
{
  await page.getByText('Cửa RA', { exact: true }).click();
  await choBanner(page, /Ra về\? Mời bạn đứng vào khung để check-out|hãy chớp mắt|quay đầu sang/);
  const truoc = await demTram(page);
  await choBanner(page, /Đã check-out — tạm biệt/);
  const bn = await banner(page);
  khang(!/\d{10}|@/.test(bn), `banner check-out: ho ten + don vi, khong MSSV / email (${bn.replace(/\n/g, ' | ')})`);
  const sau = await demTram(page);
  khang(sau.ra === truoc.ra + 1 && sau.trong === truoc.trong - 1 && sau.vao === truoc.vao, `check-out: Da ra +1, Dang trong -1 (${JSON.stringify(sau)})`);
  const guiRa = req.filter((q) => new URL(q.r.url()).searchParams.get('direction') === 'OUT');
  khang(guiRa.length > 0, `tram RA gui direction=OUT (${guiRa.length} request)`);
  const t = await chu(page);
  khang(/Ra\s+\S/.test(t.split('5 lượt gần nhất')[1] ?? ''), '"5 luot gan nhat" co luot mang chu "Ra"');
  khang(/Đã ra \d{2}:\d{2}/.test(t), 'cot phai hien nhan "Da ra HH:mm"');
  await chup(page, 'E2E_MH-23_RV2_da-check-out');
}

console.log('Check-out thu cong: tu tam dung, bat buoc nguyen nhan + ly do, them luot');
{
  await page.getByRole('button', { name: 'Check-out thủ công' }).click();
  const hop = page.getByRole('dialog');
  await hop.waitFor();
  khang(/Tạm dừng|Đang tạm dừng/.test(await banner(page)), 'mo hop thi vong nhan dien tu tam dung');
  await chup(page, 'E2E_MH-23_RV3_hop-check-out-thu-cong');
  const truoc = await demTram(page);
  await hop.locator('#rv-participant').click();
  await page.locator('.ant-select-dropdown:visible .ant-select-item-option').first().click();
  await hop.locator('#lydo-category').click();
  await page.locator('.ant-select-dropdown:visible').getByText('Quên check-out', { exact: true }).click();
  await hop.locator('textarea').fill('Ra bằng cửa phụ, không qua camera');
  await hop.getByRole('button', { name: 'Ghi nhận' }).click();
  await hop.waitFor({ state: 'hidden' });
  // Mock dang CHAIN_ACCEPT: sau khi dong hop vong nhan dien chay tiep va co the check-out them nguoi -> >= +1.
  const sau = await demTram(page);
  khang(sau.ra >= truoc.ra + 1, `check-out thu cong: Da ra tang (${truoc.ra} -> ${sau.ra})`);
}

console.log('Doi ve tram VAO: nut thu cong doi chu, banner cau cu');
{
  await page.getByText('Cửa VÀO', { exact: true }).click();
  khang(await page.getByRole('button', { name: 'Check-in thủ công' }).isVisible(), 'tram VAO: nut "Check-in thu cong"');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('Dien thoai (390x844): tram RA, bo cuc doc, khong danh sach ben canh');
{
  const t = await vaoCheckin(browser, { kichBan: 'CHAIN_ACCEPT', tocDo: 'FAST', viewport: { width: 390, height: 844 } });
  await t.page.getByText('Cửa RA', { exact: true }).click();
  await choBanner(t.page, /Đã check-out — tạm biệt/);
  const rongTrang = await t.page.evaluate(() => document.documentElement.scrollWidth);
  khang(rongTrang <= 390, `khong cuon ngang tren dien thoai (scrollWidth ${rongTrang})`);
  khang(!(await t.page.locator('section[aria-label="Đã check-in"]').isVisible()), 'bo cuc doc: an cot danh sach');
  await chup(t.page, 'E2E_MH-23_RV4_dien-thoai-tram-ra');
  khang(loiThat(t.loi).length === 0, `console sach (${loiThat(t.loi).join(' | ')})`);
  await t.ctx.close();
}

await browser.close();
ketThuc('ra-vao');
