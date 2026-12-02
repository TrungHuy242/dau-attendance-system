// MH-23 — cong tac "Co check-out" (docs/09 muc 3.7, BR-79): mac dinh chi check-in, Truong ban bat khi can ra / vao.
// Chay: npm run dev:mock (hoac BASE=https://localhost:5199) roi node e2e/che-do-check-out.mjs
// Phien seed ses-01 dang BAT (de cac e2e ra / vao cu chay nhu truoc) -> bai nay tat roi bat lai.
import { chu, chup, choBanner, khang, ketThuc, loiThat, moTrinhDuyet, vaoCheckin } from './lib/chung.mjs';

const browser = await moTrinhDuyet();
const { ctx, page, loi } = await vaoCheckin(browser, { kichBan: 'CHAIN_ACCEPT', tocDo: 'FAST' });
const congTac = page.getByRole('switch', { name: 'Có check-out (theo dõi ra / vào)' });

console.log('Tat check-out: man chi con cua VAO, mot con so "Da check-in", khong chon che do cua RA');
{
  khang(await congTac.isChecked(), 'phien seed dang bat check-out');
  await congTac.click();
  await page.getByText('Chỉ check-in', { exact: true }).waitFor();
  const t = await chu(page);
  khang(!(await page.getByText('Cửa RA', { exact: true }).isVisible()), 'khong con cong tac "Cua RA"');
  khang(/Đã check-in\s+\d+/.test(t), 'thanh tram hien "Da check-in N"');
  khang(!t.includes('Đang trong hội trường') && !/Đã ra\s+\d/.test(t), 'khong con "Dang trong hoi truong" / "Da ra"');
  khang(!t.includes('Cửa ra'), 'khong con chon chong gia mao cua ra');
  khang(await page.getByRole('button', { name: 'Check-in thủ công' }).isVisible(), 'nut thu cong la "Check-in thu cong"');
  await choBanner(page, /Đã check-in$/);
  await chup(page, 'E2E_MH-23_CO1_chi-check-in');
}

console.log('Hop "Tram dien thoai": cua RA khoa kem ly do bang chu');
{
  await page.getByRole('button', { name: 'Trạm điện thoại' }).click();
  const hop = page.getByRole('dialog');
  await hop.waitFor();
  const ra = hop.locator('.ant-segmented-item', { hasText: 'Cửa RA' });
  khang((await ra.getAttribute('class'))?.includes('ant-segmented-item-disabled'), 'lua chon Cua RA bi khoa');
  khang((await hop.innerText()).includes('bật "Có check-out"'), 'co dong ly do vi sao khoa');
  await chup(page, 'E2E_MH-23_CO2_tram-chi-cua-vao');
  await page.keyboard.press('Escape');
  await hop.waitFor({ state: 'hidden' });
}

console.log('Bat lai, check-out mot nguoi, roi tat -> may chu chan kem ly do');
{
  await congTac.click();
  await page.getByText('Cửa RA', { exact: true }).waitFor();
  await page.getByText('Cửa RA', { exact: true }).click();
  await choBanner(page, /Đã check-out — tạm biệt/);
  await congTac.click();
  const bao = page.locator('.ant-message-notice', { hasText: 'không tắt check-out được nữa' });
  await bao.waitFor({ timeout: 10000 });
  khang(/Đã có \d+ lượt ra/.test(await bao.innerText()), 'bao "Da co N luot ra — khong tat check-out duoc nua"');
  khang(await congTac.isChecked(), 'cong tac van BAT sau khi bi chan');
  await chup(page, 'E2E_MH-23_CO3_khong-tat-duoc');
}

khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
await ctx.close();
await browser.close();
ketThuc('che-do-check-out');
