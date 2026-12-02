// Chay bo kiem Playwright. Can dev server CHE DO MOCK dang chay: `npm run dev:mock`.
// (`npm run dev` mac dinh goi backend that — cac bo nay can du lieu gia + kich ban ep ket qua nhan dien.)
//
//   npm run e2e                 -> chay het
//   npm run e2e -- checkin      -> chi chay bo ten chua "checkin"
//   BASE=https://localhost:5174 npm run e2e   -> dev server o cong khac
//
// Moi bo la mot tien trinh Node rieng; ma thoat khac 0 neu co bo nao truot.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const THU_MUC = path.dirname(fileURLToPath(import.meta.url));
const BO = ['checkin-luong-chinh', 'checkin-ngoai-le', 'giao-dien-dau', 'phan-trang', 'mock-bi-bo-qua', 'chuyen-huong', 'su-kien', 'dien-thoai', 'cong-khai', 'nguoi-tham-gia', 'quan-tri', 'checkin-xac-minh', 'dang-ky-qua-link', 'ban-to-chuc',
  // Nang cap sau 26/11 (docs/09): N2-N6
  'ra-vao', 'tram', 'bao-cao-ra-vao', 'bieu-mau', 'ban-to-chuc-sinh-vien', 'camera-cua', 'nhat-ky-ra-vao',
  // N12 (28/11): ly do thu cong tuy chon, the Luot ra/vao, tram dien thoai ngang
  'n12-camera-thu-cong',
  // BR-79 (02/12): mac dinh chi check-in, cong tac "Co check-out"
  'che-do-check-out'];

const loc = process.argv.slice(2);
const chon = loc.length ? BO.filter((b) => loc.some((l) => b.includes(l))) : BO;
if (chon.length === 0) {
  console.error(`Khong co bo nao khop "${loc.join(' ')}". Co: ${BO.join(', ')}`);
  process.exit(2);
}

const ketQua = [];
for (const b of chon) {
  console.log(`\n========== ${b} ==========`);
  const r = spawnSync(process.execPath, [path.join(THU_MUC, `${b}.mjs`)], { stdio: 'inherit' });
  ketQua.push([b, r.status]);
}

console.log('\n========== TONG ==========');
for (const [b, ma] of ketQua) console.log(`${ma === 0 ? 'DAT  ' : 'TRUOT'} ${b}${ma === 0 ? '' : ` (ma thoat ${ma})`}`);
process.exit(ketQua.some(([, ma]) => ma !== 0) ? 1 : 0);
