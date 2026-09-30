import type { SetupWorker } from 'msw/browser';
import { FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { isMockEnabled } from './env';

export { isMockEnabled };

/**
 * PHAI `await` truoc khi render, neu khong request dau tien lot ra ngoai
 * truoc luc Service Worker kip kiem soat trang (STEP5 muc 8).
 *
 * `import.meta.env.DEV` duoc Vite thay bang hang so luc build, nen o ban
 * production ca than ham nay tro thanh code chet va BI LOAI BO — msw cung
 * toan bo du lieu mau khong di vao bundle. Do la ly do dung dynamic import
 * thay vi `import` o dau file.
 */
export async function startMockWorker(): Promise<void> {
  if (!import.meta.env.DEV) return;
  if (!isMockEnabled()) return;

  const [{ setupWorker }, { http, HttpResponse }, { handlers }, { luuDb }] = await Promise.all([
    import('msw/browser'),
    import('msw'),
    import('./handlers'),
    import('./db'),
  ]);

  // Nam trong bo handler GOC nen `thoi()` (resetHandlers) khong xoa mat no.
  const ping = http.get('*/api/__mock/ping', () => HttpResponse.json({ mock: true }));
  const worker = setupWorker(...handlers, ping);

  /**
   * Luu db sau MOI request lam thay doi du lieu, o dung mot cho.
   *
   * Goi `luuDb()` trong tung handler thi chi can mot handler moi quen goi la
   * mot duong mat du lieu, va khong ai phat hien ra cho toi khi F5. Moc vao su
   * kien cua MSW thi handler viet sau nay tu dong duoc luu.
   */
  worker.events.on('response:mocked', ({ request }) => {
    if (request.method !== 'GET') luuDb();
  });

  await worker.start({
    // Request khong khop handler nao thi di ra mang that, khong bao loi do.
    onUnhandledRequest: 'bypass',
    serviceWorker: { url: '/mockServiceWorker.js' },
    quiet: false,
  });

  await kiemMockCoChan();
  await ganMocKiemThu(worker);
}

const KHOA_DA_TAI_LAI = 'dau.mock.daTaiLai';

/**
 * MSW in "Mocking enabled" ca khi trinh duyet dang BO QUA Service Worker — luc do
 * moi request /api di thang ra proxy cua Vite toi backend that (chua co) va nhan
 * 502. Hai ca hay gap (30/09/2026, loi dang nhap 502):
 *   1. Tai lai cung (Ctrl+F5 / Ctrl+Shift+R): trang KHONG duoc worker dieu khien.
 *      -> tu tai lai THUONG mot lan la het.
 *   2. DevTools > Application > Service Workers bat "Bypass for network": worker
 *      van dieu khien trang nhung request bi bo qua -> tai lai khong cuu duoc,
 *      phai bao ro cho nguoi dung.
 * Gui mot request thu toi duong CHI mock tra loi; khong duoc thi hien dai canh bao.
 */
async function kiemMockCoChan(): Promise<void> {
  if (!navigator.serviceWorker.controller) {
    if (!sessionStorage.getItem(KHOA_DA_TAI_LAI)) {
      sessionStorage.setItem(KHOA_DA_TAI_LAI, '1');
      window.location.reload();
      // Treo o day: trang sap tai lai, khong render nua.
      await new Promise(() => undefined);
    }
  }
  const chan = await fetch('/api/__mock/ping')
    .then(async (r) => r.ok && ((await r.json()) as { mock?: boolean }).mock === true)
    .catch(() => false);
  if (chan) {
    sessionStorage.removeItem(KHOA_DA_TAI_LAI);
    return;
  }
  hienCanhBaoBoQua();
}

function hienCanhBaoBoQua(): void {
  const dai = document.createElement('div');
  dai.setAttribute('role', 'alert');
  dai.style.cssText = [
    'position:fixed',
    'inset:0 0 auto 0',
    'z-index:2000',
    `padding:${SPACE.md}px ${SPACE.base}px`,
    `background:${PALETTE.errorBg}`,
    `color:${PALETTE.textPrimary}`,
    `border-bottom:1px solid ${PALETTE.errorBorder}`,
    `font:${FONT_SIZE.sm}px/1.5 system-ui, sans-serif`,
  ].join(';');
  dai.textContent =
    '⚠ API giả (MSW) đang bị trình duyệt bỏ qua — mọi request đi ra backend thật (chưa có) nên trả lỗi 502, không đăng nhập được. ' +
    'Thường do DevTools › Application › Service Workers đang bật "Bypass for network", hoặc vừa tải lại cứng (Ctrl+F5). ' +
    'Cách sửa: tắt "Bypass for network" rồi tải lại bình thường bằng F5.';
  document.body.prepend(dai);
}

/**
 * Moc dev-only de CHUP duoc trang thai LOI va DANG TAI.
 *
 * Vi sao can: MSW tra loi ngay trong trang, khong he phat mot request mang nao
 * cho cac duong da co handler. Nen `page.route()` cua Playwright — von chan o
 * tang mang — KHONG cham toi duoc chung. Khong co moc nay thi hai trong bon
 * trang thai bat buoc cua moi man hinh (CLAUDE.md muc 4) khong the chup, va
 * "du 4 trang thai" chi con la loi noi.
 *
 * Dung tu Playwright:
 *   await window.__mock.loi('/class-sections');   // moi duong khop -> 500
 *   await window.__mock.cham('/face-profiles', 20000);
 *   window.__mock.thoi();                          // go het, ve binh thuong
 *
 * CHI ton tai o DEV. O ban production ca ham nay nam trong nhanh
 * `import.meta.env.DEV` da bi Vite cat bo.
 */
async function ganMocKiemThu(worker: SetupWorker): Promise<void> {
  const { http, HttpResponse, delay } = await import('msw');

  /**
   * Hai mau, khong phai mot. Mot mau khop DUNG duong do (query string khong
   * tinh), mau kia them dau sao o cuoi de khop moi duong con ben duoi. Chi dang
   * ky mot trong hai thi hoac bo sot duong chinh xac, hoac bo sot duong con —
   * da dinh dung cai bay nay khi chup trang thai rong cua S-21.
   *
   * (Khong viet vi du co dau sao va dau gach cheo trong chu thich khoi nay:
   * cap ky tu do dong chu thich giua chung, va ca file hong ngay tai do.)
   */
  const khop = (duong: string) => [`*/api${duong}`, `*/api${duong}*`];

  Object.defineProperty(window, '__mock', {
    configurable: true,
    value: {
      loi(duong: string, status = 500) {
        worker.use(
          ...khop(duong).map((mau) =>
            http.all(mau, () =>
              HttpResponse.json(
                { code: 'INTERNAL_ERROR', message: 'Ep loi de chup man hinh.' },
                { status },
              ),
            ),
          ),
        );
      },
      cham(duong: string, ms = 20_000) {
        worker.use(
          ...khop(duong).map((mau) =>
            http.all(mau, async () => {
              await delay(ms);
              return HttpResponse.json({ code: 'INTERNAL_ERROR', message: 'Cho.' }, { status: 500 });
            }),
          ),
        );
      },
      /**
       * MAT MANG THAT (S-23 muc 11): request khong nhan duoc phan hoi nao — khac
       * voi mot ma 5xx. `thoi()` la "co mang lai".
       */
      matMang(duong: string) {
        worker.use(...khop(duong).map((mau) => http.all(mau, () => HttpResponse.error())));
      },
      /**
       * Tra `body` DUNG MOT LAN roi ve binh thuong (`once`). De gia lap token het
       * han giua chung: lan dau 401, interceptor lam moi token, lan gui lai thanh cong.
       */
      traMotLan(duong: string, body: GiaTriJson, status: number) {
        // DUNG MOT mau (duong chinh xac), khong phai hai nhu `khop()`: hai handler
        // `once` thi request dau tieu mot cai, lan gui lai sau khi lam moi token dung
        // cai thu hai va lai nhan loi — khong con la "mot lan" nua.
        worker.use(http.all(`*/api${duong}`, () => HttpResponse.json(body, { status }), { once: true }));
      },
      /** Ep mot duong tra ve dung `body` — de chup trang thai RONG. */
      tra(duong: string, body: GiaTriJson, status = 200) {
        worker.use(...khop(duong).map((mau) => http.all(mau, () => HttpResponse.json(body, { status }))));
      },
      /**
       * Ep loi SONG QUA lan tai lai trang.
       *
       * Can cho trang thai loi cua man hinh tai du lieu ngay khi mo: cache dat
       * `staleTime: 30s`, nen gan handler roi dieu huong trong SPA se khong lam
       * Query goi lai — no van dung du lieu cu con tuoi. Chi lan nap nguoi lanh
       * moi thuc su goi, ma nap lai thi handler gan bang tay da mat.
       */
      loiQuaF5(duong: string) {
        const cu = docDanhSachLoi();
        sessionStorage.setItem(KHOA_LOI, [...new Set([...cu, duong])].join(','));
      },
      thoi() {
        sessionStorage.removeItem(KHOA_LOI);
        worker.resetHandlers();
      },
    },
  });

  // Ap lai cac duong da dat ep loi truoc khi trang goi request dau tien.
  for (const duong of docDanhSachLoi()) {
    (window as unknown as { __mock: { loi: (d: string) => void } }).__mock.loi(duong);
  }
}

/** Hinh dang du lieu JSON. `unknown` khong dung duoc: HttpResponse.json doi JSON that. */
type GiaTriJson = string | number | boolean | null | GiaTriJson[] | { [khoa: string]: GiaTriJson };

const KHOA_LOI = 'dau.mock.epLoi';

function docDanhSachLoi(): string[] {
  try {
    return (sessionStorage.getItem(KHOA_LOI) ?? '').split(',').filter(Boolean);
  } catch {
    return [];
  }
}

