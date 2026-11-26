// MH-25 — bao cao ra / vao (docs/09 muc 5, N4): the so, bieu do luot vao / ra, bang so lieu, xuat CSV luot.
// Chay: npm run dev:mock (hoac BASE=https://localhost:5199) roi node e2e/bao-cao-ra-vao.mjs
// Mock reset khi tai lai trang: check-in / check-out o MH-23 roi chuyen trang TRONG ung dung (pushState) de giu du lieu.
import { chu, chup, choBanner, khang, ketThuc, loiThat, moTrinhDuyet, vaoCheckin } from './lib/chung.mjs';

const browser = await moTrinhDuyet();
const { ctx, page, loi } = await vaoCheckin(browser, { kichBan: 'CHAIN_ACCEPT', tocDo: 'FAST' });

console.log('Tao du lieu: 1 check-in + 1 check-out o MH-23');
await choBanner(page, /Đã check-in$/);
await page.getByText('Cửa RA', { exact: true }).click();
await choBanner(page, /Đã check-out — tạm biệt/);
khang(true, 'co 1 luot vao moi + 1 luot ra');

console.log('Sang MH-25 (khong tai lai trang): the ra / vao + bieu do + bang so lieu');
await page.evaluate(() => {
  window.history.pushState({}, '', '/organizer/reports?eventId=ev-01');
  window.dispatchEvent(new PopStateEvent('popstate'));
});
// Lan dau mo trang bao cao, vite con dong goi recharts: cho rong tay.
await page.getByText('Lượt vào / ra mỗi 10 phút').waitFor({ timeout: 40000 });
await page.locator('.recharts-surface').nth(1).waitFor({ timeout: 10000 });
const t = await chu(page);
khang(/Đang trong hội trường theo thời gian/.test(t), 'bieu do 1: dang trong hoi truong theo thoi gian');
khang(/Vào/.test(t) && /Ra/.test(t), 'chu giai Vao / Ra bang chu (khong chi mau)');
khang((await page.locator('.recharts-bar-rectangle').count()) > 0, 'co cot luot vao / ra');
khang(/Có mặt trung bình/.test(t) && /Về sớm/.test(t), 'the so ra / vao hien (co mat trung binh, ve som)');
khang(/Giờ ra cuối/.test(t) && /Có mặt/.test(t), 'bang co cot "Gio ra cuoi", "Co mat"');

await page.getByText('Bảng số liệu').click();
const bang = page.locator('.ant-collapse-content table');
await bang.waitFor();
const dong = await bang.locator('tbody tr').count();
khang(dong >= 1, `bang so lieu thay cho bieu do (${dong} dong co luot)`);
await chup(page, 'E2E_MH-25_RV8_bao-cao-ra-vao', true);

console.log('Xuat CSV "Luot ra vao"');
const [tai] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Xuất lượt ra vào' }).click()]);
khang(/^luot-ra-vao-.+\.csv$/.test(tai.suggestedFilename()), `ten file ${tai.suggestedFilename()}`);

const rong = await page.evaluate(() => document.documentElement.scrollWidth);
khang(rong <= 1440, `khong cuon ngang o 1440px (scrollWidth ${rong})`);
khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
await ctx.close();
await browser.close();
ketThuc('bao-cao-ra-vao');
