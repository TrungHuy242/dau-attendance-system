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

  const [{ setupWorker }, { handlers }] = await Promise.all([
    import('msw/browser'),
    import('./handlers'),
  ]);

  const worker = setupWorker(...handlers);

  await worker.start({
    // Request khong khop handler nao thi di ra mang that, khong bao loi do.
    onUnhandledRequest: 'bypass',
    serviceWorker: { url: '/mockServiceWorker.js' },
    quiet: false,
  });
}
