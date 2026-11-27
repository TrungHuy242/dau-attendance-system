// N6 — sinh vien lam thanh vien ban to chuc (docs/09 muc 6, BR-51 sua) + cot Gio vao / Gio ra o khach moi (muc 7).
// Mot tab duy nhat (du lieu mock giu theo tab): Truong ban them sinh vien qua giao dien -> dang xuat -> sinh vien
// dang nhap bang MSSV -> menu "Ban to chuc", su kien cua minh, khong Tao su kien, /events/new -> 403, xem khach moi.
// Chay: npm run dev:mock (hoac BASE=https://localhost:5199) roi node e2e/ban-to-chuc-sinh-vien.mjs
import { chu, chup, khang, ketThuc, loiThat, moTrang, moTrinhDuyet, QL } from './lib/chung.mjs';

const MSSV = '2100000021';
const TEN_SV = 'sv.2100000021@dau.edu.vn';
const choXong = (page) =>
  page.waitForFunction(() => document.querySelectorAll('.ant-skeleton, .ant-spin-spinning').length === 0, null, { timeout: 20000 });

const browser = await moTrinhDuyet();
const { ctx, page, loi } = await moTrang(browser, { email: QL, vao: '/organizer/events/ev-01?tab=members' });

console.log('MH-22 (Truong ban): tim sinh vien theo MSSV, them vao Nhom Check-in');
await choXong(page);
await page.locator('.ant-select-show-search').first().click();
await page.keyboard.type(MSSV);
const luaChon = page.locator('.ant-select-item-option').filter({ hasText: `MSSV ${MSSV}` });
await luaChon.first().waitFor({ timeout: 10000 });
const goiY = (await luaChon.first().innerText()).trim();
khang(goiY.includes('Sinh viên') && !goiY.includes(TEN_SV), `goi y hien "Sinh vien · MSSV", khong hien email (${goiY})`);
await chup(page, 'E2E_MH-22_SV1_tim-sinh-vien', true);
await luaChon.first().click();
await page.getByRole('button', { name: 'Thêm thành viên' }).click();
const hangMoi = page.locator('.ant-table-row').filter({ hasText: 'Nhóm Check-in' }).filter({ hasNotText: 'Trần Văn Vận Hành' });
await hangMoi.first().waitFor({ timeout: 10000 });
khang(true, 'them sinh vien vao Nhom Check-in');

console.log('Dang xuat -> sinh vien dang nhap bang MSSV');
await page.locator('header span[role="button"]').click();
await page.getByText('Đăng xuất', { exact: true }).click();
await page.waitForURL((u) => u.pathname === '/login', { timeout: 20000 });
await page.locator('#dn-email').fill(MSSV);
await page.locator('input[type="password"]').fill('123456');
await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
await page.getByText('Ban tổ chức', { exact: true }).first().waitFor({ timeout: 20000 });
let t = await chu(page);
khang(t.includes('Sự kiện tôi trong ban tổ chức') && !t.includes('Tạo sự kiện'), 'menu sinh vien: nhom "Ban to chuc", khong co "Tao su kien"');

console.log('MH-20 (sinh vien): su kien cua minh, tu cach Nhom Check-in, khong nut Tao su kien');
await page.getByText('Sự kiện tôi trong ban tổ chức', { exact: true }).click();
await page.waitForURL((u) => u.pathname === '/organizer', { timeout: 20000 });
await choXong(page);
const hang = page.locator('.ant-table-row');
khang((await hang.count()) === 1, `chi 1 su kien (${await hang.count()})`);
khang((await hang.first().innerText()).includes('Nhóm Check-in'), 'tu cach hien "Nhom Check-in"');
khang((await page.getByRole('button', { name: 'Tạo sự kiện' }).count()) === 0, 'khong co nut Tao su kien');
await chup(page, 'E2E_MH-20_SV2_su-kien-cua-toi', true);

console.log('Go thang /organizer/events/new -> 403 (giao dien; may chu cung chan POST /events)');
await page.goto(new URL('/organizer/events/new', page.url()).toString());
await page.getByText('Bạn không có quyền truy cập trang này.').waitFor({ timeout: 20000 });
khang(true, '/organizer/events/new -> trang 403');

console.log('MH-22 (sinh vien, Nhom Check-in): mo su kien, khach moi co cot Gio vao / Gio ra');
await page.goto(new URL('/organizer/events/ev-01?tab=invitations', page.url()).toString());
await choXong(page);
await page.getByRole('columnheader', { name: /Giờ vào/ }).waitFor({ timeout: 20000 });
khang((await page.getByRole('columnheader', { name: /Giờ ra/ }).count()) === 1, 'cot "Gio vao" + "Gio ra"');
const dong = await page.locator('.ant-table-row').allInnerTexts();
khang(dong.some((d) => /\d{2}:\d{2} \d{2}\/\d{2}/.test(d)), 'it nhat mot khach da den co gio vao HH:mm DD/MM');
khang(dong.some((d) => d.includes('—')), 'khach chua den hien "—"');
khang(!dong.some((d) => d.includes('@')), 'Nhom Check-in khong thay email khach moi');
khang((await page.getByRole('button', { name: /Thêm khách mời/ }).count()) === 0, 'Nhom Check-in khong co nut Them khach moi');
await chup(page, 'E2E_MH-22_SV3_khach-moi-gio-vao-ra', true);

khang(loiThat(loi).length === 0, `console sach (${loiThat(loi).join(' | ')})`);
await ctx.close();
await browser.close();
ketThuc('ban-to-chuc-sinh-vien');
