// N5 — bieu mau dang ky theo mau truong (docs/09 muc 4): nguoi quan ly dung bieu mau (MH-21) -> khach dien (MH-08)
// -> loi theo tung o, dien dung -> loi cam on -> nguoi quan ly xem cau tra loi + xuat CSV (MH-22).
// Chay: npm run dev:mock (hoac BASE=https://localhost:5199) roi node e2e/bieu-mau.mjs
import { QL, chu, chup, khang, ketThuc, loiThat, moTrang, moTrinhDuyet } from './lib/chung.mjs';

const browser = await moTrinhDuyet();
const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-07/edit' });

console.log('MH-21: bat bieu mau, MSSV bat buoc, them cau "Chon mot", loi cam on, luu');
await page.getByText('Biểu mẫu đăng ký', { exact: true }).waitFor({ timeout: 30000 });
await page.locator('#bm-bat').click();
await page.getByText('MSSV', { exact: true }).locator('xpath=..').getByText('Bắt buộc', { exact: true }).click();
await page.getByText('Lớp / Chi đoàn', { exact: true }).locator('xpath=..').getByText('Không bắt buộc', { exact: true }).click();
await page.getByRole('button', { name: 'Thêm câu hỏi' }).click();
await page.locator('#bm-cau-q1').fill('Bạn đã từng tham gia giao lưu quốc tế chưa?');
// Doi kieu sang "Chon mot": Select nam trong the cau hoi.
const the = page.locator('.ant-card-small', { has: page.locator('#bm-cau-q1') });
await the.locator('.ant-select').click();
await page.locator('.ant-select-dropdown:visible').getByText('Chọn một', { exact: true }).click();
await the.getByLabel('Lựa chọn 1').fill('Rồi');
await the.getByLabel('Lựa chọn 2').fill('Chưa');
await the.locator('.ant-switch').first().click(); // Bat buoc
await page.locator('#bm-cam-on').fill('Kết quả tuyển chọn sẽ được thông báo qua email nhé!');
await chup(page, 'E2E_MH-21_BM1_dung-bieu-mau', true);
await page.getByRole('button', { name: 'Lưu', exact: true }).click();
await page.waitForURL((u) => u.pathname === '/organizer/events/ev-07', { timeout: 20000 });
khang(true, 'luu su kien kem bieu mau');

console.log('MH-08 (khach, khong dang nhap): o them hien, gui thieu -> loi tung o');
await page.locator('header span[role="button"]').click();
await page.getByText('Đăng xuất', { exact: true }).click();
await page.waitForURL((u) => u.pathname === '/login', { timeout: 20000 });
await page.goto(page.url().replace('/login', '/dk/ev-07'));
await page.getByRole('button', { name: 'Gửi đăng ký' }).waitFor({ timeout: 20000 });
let t = await chu(page);
khang(t.includes('MSSV') && t.includes('Lớp / Chi đoàn') && t.includes('Bạn đã từng tham gia giao lưu quốc tế chưa?'), 'bieu mau co o MSSV, Lop va cau hoi rieng');
await page.locator('#dkl-fullName').fill('Đỗ Khách Biểu Mẫu');
await page.locator('#dkl-email').fill('khach.bieumau@truong-ngoai.test');
await page.locator('#dkl-organization').fill('Trường Mẫu');
await page.getByRole('button', { name: 'Gửi đăng ký' }).click();
await page.getByText('Biểu mẫu chưa đủ thông tin — xem các ô được đánh dấu.').waitFor({ timeout: 10000 });
t = await chu(page);
khang((t.match(/Câu này bắt buộc/g) ?? []).length === 2, 'thieu MSSV + cau bat buoc -> 2 loi "Cau nay bat buoc" dung o');
await chup(page, 'E2E_MH-08_BM2_loi-tung-o', true);

console.log('Dien dung -> dang ky xong, hien loi cam on');
await page.locator('#bm-studentCode').fill('2100000999');
await page.getByText('Chưa', { exact: true }).click();
await page.getByRole('button', { name: 'Gửi đăng ký' }).click();
await page.getByText(/Đã đăng ký thành công/).first().waitFor({ timeout: 20000 });
khang((await chu(page)).includes('Kết quả tuyển chọn sẽ được thông báo qua email'), 'trang xong hien loi cam on cua su kien');
await chup(page, 'E2E_MH-08_BM3_xong-loi-cam-on', true);

console.log('MH-22 (Truong ban): cot "Cau tra loi", xem, xuat CSV');
// Khach moi vua duoc cap phien (de gui anh): dang xuat ngay trong tab (du lieu mock luu theo tab) roi dang nhap quan ly.
// Vao khu nguoi tham gia (luon co menu tai khoan tren header) roi Dang xuat.
await page.goto(new URL('/participant', page.url()).toString());
await page.locator('header span[role="button"]').click({ timeout: 20000 });
await page.getByText('Đăng xuất', { exact: true }).click();
await page.waitForURL((u) => u.pathname === '/login', { timeout: 20000 });
await page.locator('#dn-email').waitFor({ timeout: 20000 });
await page.locator('#dn-email').fill(QL);
await page.locator('input[type="password"]').fill('123456');
await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
await page.waitForURL((u) => !u.pathname.startsWith('/login'));
await page.goto(new URL('/organizer/events/ev-07', page.url()).toString());
// Bang xep theo gio dang ky TANG dan, 20 dong / trang: nguoi vua dang ky o trang cuoi. Bam tieu de cot de dao thu tu.
await page.getByRole('columnheader', { name: /Câu trả lời/ }).waitFor({ timeout: 20000 });
khang(true, 'bang dang ky co cot "Cau tra loi" (chi khi co nguoi tra loi)');
await page.getByRole('columnheader', { name: /Đăng ký lúc/ }).click();
const xem = page.getByRole('button', { name: 'Xem' }).first();
await xem.waitFor({ timeout: 20000 });
await xem.click();
const hop = page.getByRole('dialog');
await hop.waitFor();
const noiDung = await hop.innerText();
khang(noiDung.includes('2100000999') && noiDung.includes('Chưa'), 'hop cau tra loi hien MSSV + lua chon da chon');
await chup(page, 'E2E_MH-22_BM4_cau-tra-loi', true);
await page.keyboard.press('Escape');
const [tai] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Xuất danh sách đăng ký' }).click()]);
khang(/^dang-ky-.+\.csv$/.test(tai.suggestedFilename()), `xuat CSV ${tai.suggestedFilename()}`);

khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
await ctx.close();
await browser.close();
ketThuc('bieu-mau');
