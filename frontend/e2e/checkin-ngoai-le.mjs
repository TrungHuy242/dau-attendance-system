// MH-23 — loi va ngoai le cua man check-in (CLAUDE.md muc 6, 7).
// Dung lai 30/09/2026 sau khi ban cu o thu muc tam bi mat. Chay: node e2e/s23-dot3.mjs
import {
  BOC_STREAM,
  GIA_LOI_CAMERA,
  REC,
  banner,
  chup,
  choBanner,
  khang,
  ketThuc,
  khoangGui,
  loiThat,
  moTrinhDuyet,
  vaoCheckin,
} from './lib/chung.mjs';

const browser = await moTrinhDuyet();

console.log('Muc 11.1 — loi camera: tu choi quyen / khong co thiet bi / dang bi chiem');
for (const [ten, tieuDe] of [
  ['NotAllowedError', 'Chưa được cấp quyền dùng camera'],
  ['NotFoundError', 'Không tìm thấy camera'],
  ['NotReadableError', 'Camera đang bị ứng dụng khác sử dụng'],
]) {
  const { ctx, page, req } = await vaoCheckin(browser, { kichBan: 'NO_FACE', them: [GIA_LOI_CAMERA(ten)], choCamera: false });
  await page.getByText(tieuDe).first().waitFor({ timeout: 15000 });
  khang(await page.getByRole('button', { name: /Thử lại/ }).first().isVisible(), `${ten}: bao "${tieuDe}" kem nut Thu lai`);
  await page.waitForTimeout(1500);
  khang(req.length === 0, `${ten}: khong gui khung nao khi khong co camera (${req.length})`);
  await ctx.close();
}

console.log('Muc 11.2 — mat mang: gian nhip 1/2/4/8s (tran 8s), roi phuc hoi');
{
  const { ctx, page, req, loi } = await vaoCheckin(browser, { kichBan: 'NO_FACE', tocDo: 'FAST' });
  await page.waitForTimeout(1200);
  const batDau = req.length;
  await page.evaluate((d) => window.__mock.matMang(d), REC);
  await choBanner(page, /Mất kết nối, đang thử lại/, 10000);
  khang(true, 'tu lan loi thu 3: banner "Mat ket noi, dang thu lai"');
  await chup(page, 'E2E_MH-23_3_mat-ket-noi');
  // Du lau de thay tran 8s hai lan: 3 lan loi o nhip thuong, roi 1 + 2 + 4 + 8 + 8 giay.
  await page.waitForTimeout(24000);
  const loiMang = req.slice(batDau).filter((q) => q.hong);
  const kg = khoangGui(req.slice(batDau));
  console.log(`        khoang gui khi mat mang: ${kg.join(', ')} ms`);
  const gian = kg.filter((k) => k > 800);
  const kyVong = [1000, 2000, 4000, 8000];
  const dungNhip = kyVong.every((k, i) => gian[i] !== undefined && Math.abs(gian[i] - k) <= 400);
  khang(loiMang.length >= 5, `request loi mang duoc ghi nhan (${loiMang.length})`);
  khang(dungNhip, `gian nhip 1s -> 2s -> 4s -> 8s (${gian.slice(0, 4).join(', ')})`);
  khang(gian.slice(4).every((k) => k <= 8400), `khong vuot tran 8s (${gian.slice(4).join(', ') || 'chua toi'})`);
  await page.evaluate(() => window.__mock.thoi());
  await choBanner(page, /Mời bạn tiếp theo đứng vào khung/, 12000);
  khang(true, 'co mang lai -> banner ve binh thuong');
  const truocPhucHoi = req.length;
  await page.waitForTimeout(2000);
  const kgSau = khoangGui(req.slice(truocPhucHoi));
  khang(kgSau.length >= 2 && kgSau.every((k) => k < 800), `phuc hoi nhip thuong (${kgSau.join(', ')})`);
  khang(loiThat(loi).filter((l) => !/ERR_FAILED|net::/.test(l)).length === 0, 'console khong co loi ngoai loi mang co chu dich');
  await ctx.close();
}

console.log('Muc 11.3 — token het han giua chung: lam moi MOT lan, gui lai, khong dang xuat');
{
  const { ctx, page, req, refresh } = await vaoCheckin(browser, { kichBan: 'NO_FACE', tocDo: 'FAST' });
  await page.waitForTimeout(1000);
  const moc = req.length;
  const lamMoiTruoc = refresh.length;
  await page.evaluate((d) => window.__mock.traMotLan(d, { code: 'UNAUTHORIZED', message: 'Token hết hạn' }, 401), REC);
  await page.waitForTimeout(3000);
  const sau = req.slice(moc);
  khang(sau.some((q) => q.ma === 401), 'co mot request nhan 401');
  khang(refresh.length - lamMoiTruoc === 1, `goi /auth/refresh dung MOT lan (${refresh.length - lamMoiTruoc})`);
  khang(sau.filter((q) => q.ma === 200).length >= 2, 'sau khi lam moi, vong nhan dien chay tiep (200)');
  khang(page.url().includes('/checkin'), 'van o MH-23, KHONG bi day ve dang nhap');
  khang(!/Mất kết nối/.test(await banner(page)), '401 khong bi tinh la mat mang');
  await ctx.close();
}

console.log('Phien bi dong tu noi khac: 409 SESSION_CLOSED -> khoa, ngung gui');
{
  const { ctx, page, req } = await vaoCheckin(browser, { kichBan: 'NO_FACE', tocDo: 'FAST', them: [BOC_STREAM] });
  await page.waitForTimeout(1000);
  await page.evaluate((d) => window.__mock.tra(d, { code: 'SESSION_CLOSED', message: 'Phiên đã đóng' }, 409), REC);
  await choBanner(page, /Phiên check-in đã kết thúc/, 10000);
  khang(true, 'banner "Phien check-in da ket thuc"');
  const moc = req.length;
  await page.waitForTimeout(2500);
  khang(req.length === moc, `khong gui them khung nao (${req.length - moc})`);
  await chup(page, 'E2E_MH-23_4_phien-da-dong');
  await ctx.close();
}

console.log('Mo man check-in cho phien KHONG con mo: khoa ngay, khong xin camera');
{
  const { ctx, page, req } = await vaoCheckin(browser, {
    kichBan: 'NO_FACE',
    them: [BOC_STREAM],
    choCamera: false,
    vao: '/organizer/events/ev-05/checkin',
  });
  await choBanner(page, /Phiên check-in đã kết thúc/);
  await page.waitForTimeout(1500);
  const soStream = await page.evaluate(() => window.__streams.length);
  khang(soStream === 0, `KHONG goi getUserMedia cho phien da dong (${soStream} lan)`);
  khang(req.length === 0, `khong gui khung nao (${req.length})`);
  await ctx.close();
}

console.log('Nguoi quan ly roi trang: huy request dang bay, dung camera, khong gui them');
{
  const { ctx, page, req } = await vaoCheckin(browser, { kichBan: 'NO_FACE', tocDo: 'SLOW', them: [BOC_STREAM] });
  const dangBay = () => req.some((q) => q.kt === null);
  // Man check-in thu menu trai vao nut ☰ (ra soat 24/11/2026). Mo menu TRUOC, cho hieu ung xong, roi moi cho co
  // request dang bay: mo menu sau thi request kip xong trong luc menu truot ra, khong con gi de kiem "bi huy".
  await page.getByRole('button', { name: 'Mở menu' }).click();
  const mucMenu = page.getByRole('menuitem', { name: 'Sự kiện của tôi' });
  await mucMenu.waitFor();
  await page.waitForTimeout(400);
  for (let i = 0; i < 60 && !dangBay(); i += 1) await page.waitForTimeout(50);
  khang(dangBay(), 'co mot request dang bay truoc khi roi trang');
  await mucMenu.click();
  const luiRoi = Date.now();
  await page.waitForTimeout(2500);
  const huy = req.filter((q) => q.hong);
  khang(huy.some((q) => /ABORT|abort|cancel/i.test(q.hong)), `request dang bay bi HUY (${huy.map((q) => q.hong).join(', ') || 'khong co'})`);
  khang(req.filter((q) => q.bd > luiRoi).length === 0, 'khong gui them khung nao sau khi roi trang');
  const track = await page.evaluate(() => window.__streams.flatMap((s) => s.getTracks().map((t) => t.readyState)));
  khang(track.length > 0 && track.every((t) => t === 'ended'), `moi track camera "ended" (${track.join(', ')})`);
  await ctx.close();
}

await browser.close();
ketThuc('Check-in: loi va ngoai le');
