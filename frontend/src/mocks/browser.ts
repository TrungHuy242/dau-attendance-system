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

  const [{ setupWorker }, { handlers }, { luuDb }] = await Promise.all([
    import('msw/browser'),
    import('./handlers'),
    import('./db'),
  ]);

  const worker = setupWorker(...handlers);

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
}
