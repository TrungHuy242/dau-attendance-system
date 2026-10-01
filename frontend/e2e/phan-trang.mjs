// Moi bang co phan trang phai noi tieng Viet ("20 / trang"), khong "20 / page".
// Loi goc (30/09/2026): locale vi_VN ban CommonJS qua bo gop Vite 8. Chay: node e2e/phan-trang.mjs
import { ADMIN, GV, SV, khang, ketThuc, moTrang, moTrinhDuyet } from './lib/chung.mjs';

const browser = await moTrinhDuyet();
const DANH_SACH = [
  [ADMIN, ['/admin/classes', '/admin/face-profiles', '/admin/audit-log']],
  [GV, ['/organizer/classes/cls-05', '/organizer/reports?classSectionId=cls-05']],
  [SV, ['/participant/history']],
];

for (const [email, duongs] of DANH_SACH) {
  // Moi vai mot phien rieng: dung chung phien thi /login bi day ve trang cua vai truoc.
  const { ctx, page } = await moTrang(browser, { email });
  for (const d of duongs) {
    await page.goto(new URL(d, page.url()).href);
    const o = page.locator('.ant-pagination').first();
    try {
      await o.waitFor({ timeout: 15000 });
    } catch {
      khang(false, `${d}: khong thay dai phan trang`);
      continue;
    }
    await page.waitForTimeout(800);
    const chu = (await o.innerText()).replace(/\s+/g, ' ').trim();
    khang(!/page/i.test(chu), `${d}: "${chu}"`);
  }
  await ctx.close();
}

await browser.close();
ketThuc('Phan trang tieng Viet');
