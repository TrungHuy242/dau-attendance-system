// Dot 3b — MH-23 tren dien thoai, bo cuc DOC 390x844 (CLAUDE.md muc 7): camera truoc,
// camera tren, banner duoi, danh sach ben canh va dai "5 luot gan nhat" an.
// Chay: node e2e/dien-thoai.mjs
import { choBanner, chup, khang, ketThuc, loiThat, moTrinhDuyet, vaoCheckin } from './lib/chung.mjs';

const browser = await moTrinhDuyet();
const DOC = { width: 390, height: 844 };
/** Ghi lai rang buoc getUserMedia de kiem camera TRUOC (facingMode: user). */
const GHI_RANG_BUOC = `(() => {
  const goc = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  window.__rangBuoc = [];
  navigator.mediaDevices.getUserMedia = (c) => { window.__rangBuoc.push(c); return goc(c); };
})();`;

/** Khong co phan tu nao tran ngang khoi khung nhin (khong cuon ngang). */
const khongCuonNgang = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const hop = (page, sel) => page.locator(sel).first().boundingBox();

console.log('MH-23 dien thoai — bo cuc doc, camera truoc');
{
  const { ctx, page, loi } = await vaoCheckin(browser, { kichBan: 'CHAIN_ACCEPT', viewport: DOC, them: [GHI_RANG_BUOC] });
  const rb = await page.evaluate(() => window.__rangBuoc);
  khang(rb.length > 0 && rb.every((c) => c.video?.facingMode === 'user'), `camera TRUOC: facingMode "user" (${JSON.stringify(rb.map((c) => c.video?.facingMode))})`);

  const cam = await hop(page, '[data-testid="khung-huong-dan"]');
  const ban = await hop(page, '[role="status"]');
  khang(cam && ban && cam.y + cam.height <= ban.y + 1, `camera NAM TREN banner (camera ${Math.round(cam?.y ?? -1)}, banner ${Math.round(ban?.y ?? -1)})`);
  khang((await page.locator('section[aria-label="Đã check-in"]').count()) === 0, 'danh sach ben canh AN tren bo cuc doc');
  khang((await page.getByText('5 lượt gần nhất').count()) === 0, 'dai "5 luot gan nhat" AN tren bo cuc doc');
  khang(await khongCuonNgang(page), 'khong cuon ngang o 390px');
  const hd = await hop(page, '.ant-layout-header');
  const tren = await page.locator('.ant-layout-header *').evaluateAll((ds) =>
    ds.filter((d) => { const r = d.getBoundingClientRect(); return r.width > 0 && (r.bottom > 57 || r.right > window.innerWidth + 1); }).length,
  );
  khang(hd?.height === 56 && tren === 0, `header giu 56px, khong phan tu nao tran ra ngoai (${tren})`);
  khang(await page.locator('.ant-layout-header img[alt^="Logo"]').isVisible(), 'header: logo van hien');

  await choBanner(page, /Đã check-in$/);
  const tran = await page.locator('[role="status"] span, [role="status"] strong').evaluateAll((ds) =>
    ds.filter((d) => d.getBoundingClientRect().right > window.innerWidth + 1).length,
  );
  khang(tran === 0, `banner: ho ten + don vi khong tran man hinh (${tran} phan tu tran)`);
  const dong = (await page.locator('[role="status"]').first().innerText()).split('\n').map((s) => s.trim()).filter(Boolean);
  khang(dong.length >= 3 && !/\d{10}|@/.test(dong.join(' ')), `banner: ten / don vi / "Da check-in", khong MSSV, khong email (${dong.join(' | ')})`);
  await chup(page, 'DOT3B_02_MH-23-dien-thoai-da-check-in', true);
  khang(await khongCuonNgang(page), 'khong cuon ngang sau khi banner doi trang thai');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('MH-23 dien thoai — thu thach chong gia mao');
{
  const { ctx, page, loi } = await vaoCheckin(browser, { kichBan: 'CHAIN_ACCEPT', tocDo: 'SLOW', viewport: DOC });
  await choBanner(page, /hãy chớp mắt|quay đầu sang/);
  // Treo moi request nhan dien sau do: vong lap chi gui MOT request mot luc, nen banner
  // dung yen o trang thai thu thach du lau de chup (khong doi sang "Da check-in").
  // N13: o pha thu thach challengeId nam tren query -> khop ca "?...".
  await page.route(/\/api\/sessions\/[^/]+\/recognize(\?|$)/, () => {});
  const t = await page.locator('[role="status"]').first().innerText();
  khang(/Chào/.test(t) && !/\d{10}|@/.test(t), `thu thach: chao kem ten, khong MSSV / email (${t.replace(/\s+/g, ' ')})`);
  await chup(page, 'DOT3B_01_MH-23-dien-thoai-thu-thach', true);
  const w = await hop(page, 'button:has(.anticon-experiment)');
  const nut = await hop(page, 'button:has(.anticon-edit)');
  const chong = w && nut && !(w.x + w.width <= nut.x || nut.x + nut.width <= w.x || w.y + w.height <= nut.y || nut.y + nut.height <= w.y);
  khang(!chong, 'widget dev khong de len nut "Check-in thu cong"');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('MH-23 dien thoai — nguoi chua dang ky (B4: chua nhan ra), thanh dieu khien');
{
  const { ctx, page, loi } = await vaoCheckin(browser, { kichBan: 'UNREGISTERED', viewport: DOC });
  await choBanner(page, /Chưa nhận ra/);
  const t = await page.locator('[role="status"]').first().innerText();
  khang(t.includes('gặp ban tổ chức') && !t.includes('Bạn chưa đăng ký sự kiện này') && !/\d{10}|@/.test(t), 'B4: "chua nhan ra... gap ban to chuc", khong ket qua "chua dang ky", khong danh tinh');
  for (const ten of ['Tạm dừng', 'Check-in thủ công', 'Kết thúc phiên']) {
    const nut = page.getByRole('button', { name: ten });
    const b = await nut.boundingBox();
    khang(b !== null && b.x >= 0 && b.x + b.width <= DOC.width, `nut "${ten}" nam tron trong man hinh`);
  }
  await chup(page, 'DOT3B_03_MH-23-dien-thoai-chua-dang-ky', true);
  khang(await khongCuonNgang(page), 'khong cuon ngang o 390px');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('MH-23 man ngang — van giu danh sach ben canh va 5 luot gan nhat');
{
  const { ctx, page } = await vaoCheckin(browser, { kichBan: 'NO_FACE' });
  khang((await page.locator('section[aria-label="Đã check-in"]').count()) === 1, 'man rong: danh sach ben canh HIEN');
  khang((await page.getByText('5 lượt gần nhất').count()) === 1, 'man rong: dai "5 luot gan nhat" HIEN');
  await ctx.close();
}

await browser.close();
ketThuc('Dien thoai (dot 3b)');
