// N12 (28/11/2026) — sau buoi test tay camera:
//  1. Check-in thu cong: chi chon nguyen nhan, KHONG ghi ly do van ghi nhan duoc (o ly do "khong bat buoc").
//  2. Man check-in co the "Luot ra/vao" o cot phai: DU cac luot cua phien, moi nhat o tren.
//  3. Tram dien thoai: xoay NGANG -> camera 16:9 ben trai, nhan cua ben phai; de DOC -> nhac xoay ngang.
// Chay: npm run dev:mock (hoac BASE=https://localhost:5199) roi node e2e/n12-camera-thu-cong.mjs
import { chu, chup, khang, ketThuc, loiThat, moTrang, moTrinhDuyet, vaoCheckin } from './lib/chung.mjs';

const browser = await moTrinhDuyet();

console.log('Check-in thu cong khong ghi ly do -> the "Luot ra/vao" co luot do');
{
  const { ctx, page, loi } = await vaoCheckin(browser, { kichBan: 'NO_FACE', tocDo: 'FAST' });
  await page.getByRole('button', { name: 'Check-in thủ công' }).click();
  const hop = page.getByRole('dialog', { name: 'Check-in thủ công' });
  await hop.waitFor();
  khang((await hop.innerText()).includes('Lý do (không bắt buộc)'), 'o ly do ghi ro "khong bat buoc"');
  await hop.locator('#tc-participant').click();
  const lua = page.locator('.ant-select-dropdown:visible .ant-select-item-option').first();
  // O chon hien "Ho ten · Don vi" — chi lay ho ten.
  const ten = (await lua.innerText()).split('\n')[0].split(' · ')[0].trim();
  await lua.click();
  const nut = hop.getByRole('button', { name: 'Ghi nhận' });
  khang(await nut.isDisabled(), 'chua chon nguyen nhan -> nut Ghi nhan con khoa');
  await hop.locator('#lydo-category').click();
  await page.locator('.ant-select-dropdown:visible').getByText('Lỗi camera', { exact: true }).click();
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll('.ant-modal button')].find((x) => x.textContent?.includes('Ghi nhận'));
    return b && !b.disabled;
  }, null, { timeout: 5000 });
  khang(true, 'chon nguyen nhan, de trong ly do -> nut Ghi nhan mo');
  await chup(page, 'E2E_N12_1_thu-cong-khong-ly-do');
  await nut.click();
  await hop.waitFor({ state: 'hidden', timeout: 10000 });
  khang(true, `ghi nhan check-in thu cong cho ${ten} ma khong can ly do`);

  await page.getByRole('tab', { name: 'Lượt ra/vào' }).click();
  const ds = page.locator('[data-testid="ds-luot-ra-vao"]');
  await ds.waitFor({ timeout: 15000 });
  await page.waitForFunction((n) => document.querySelector('[data-testid="ds-luot-ra-vao"]')?.textContent?.includes(n), ten, { timeout: 15000 });
  const dong = ds.locator(':scope > div').filter({ hasText: ten }).first();
  const t = await dong.innerText();
  khang(t.includes('Vào (check-in)') && t.includes('Thủ công'), `the "Luot ra/vao" co luot vua ghi: Vao (check-in) · Thu cong (${t.replace(/\n/g, ' | ')})`);
  // So theo THOI DIEM day du (data-at), khong so chuoi HH:mm:ss — chay qua nua dem thi "00:25" < "23:50" (29/11).
  const luc = await ds.locator(':scope > div[data-at]').evaluateAll((d) => d.map((x) => Date.parse(x.getAttribute('data-at') ?? '')));
  khang(luc.length > 0 && luc.every((t, i) => i === 0 || luc[i - 1] >= t), `moi nhat o tren (${luc.length} luot)`);
  khang(!/@|\b\d{10}\b/.test(await ds.innerText()), 'danh sach luot khong co email / MSSV (BR-16)');
  await chup(page, 'E2E_N12_2_the-luot-ra-vao');
  khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
  await ctx.close();
}

console.log('Tram dien thoai xoay NGANG (844x390): camera 16:9 ben trai, nhan cua ben phai');
{
  const t = await moTrang(browser, { email: '', vao: '/tram/e2e-ra', kichBan: 'NO_FACE', viewport: { width: 844, height: 390 } });
  await t.page.getByText('CỬA RA').waitFor({ timeout: 20000 });
  await t.page.locator('[data-testid="khung-huong-dan"]').waitFor({ timeout: 20000 });
  const video = await t.page.locator('video').first().boundingBox();
  const nhan = await t.page.getByText('CỬA RA').boundingBox();
  const tiLe = video ? video.width / video.height : 0;
  khang(Math.abs(tiLe - 16 / 9) < 0.08, `khung camera 16:9 nhu laptop (${tiLe.toFixed(2)})`);
  khang(video && nhan && nhan.x > video.x + video.width - 1, 'nhan cua nam ben PHAI camera (bo cuc ngang)');
  khang(!(await chu(t.page)).includes('Xoay ngang điện thoại'), 'da ngang thi khong nhac xoay');
  const rong = await t.page.evaluate(() => document.documentElement.scrollWidth);
  khang(rong <= 844, `khong cuon ngang (scrollWidth ${rong})`);
  await chup(t.page, 'E2E_N12_3_tram-ngang');
  khang(loiThat(t.loi).length === 0, `console sach (${loiThat(t.loi).join(' | ')})`);
  await t.ctx.close();
}

console.log('Tram dien thoai de DOC (390x844): nhac xoay ngang');
{
  const t = await moTrang(browser, { email: '', vao: '/tram/e2e-ra', kichBan: 'NO_FACE', viewport: { width: 390, height: 844 } });
  await t.page.getByText('CỬA RA').waitFor({ timeout: 20000 });
  khang((await chu(t.page)).includes('Xoay ngang điện thoại'), 'de doc -> nhac "Xoay ngang dien thoai…"');
  await chup(t.page, 'E2E_N12_4_tram-doc-nhac-xoay');
  await t.ctx.close();
}

await browser.close();
ketThuc('n12-camera-thu-cong');
