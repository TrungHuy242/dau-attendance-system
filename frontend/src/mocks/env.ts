/**
 * Tach rieng khoi `browser.ts` de nhung noi chi can BIET mock co bat hay khong
 * (vi du widget chuyen kich ban) khong keo theo ca thu vien msw vao ban build.
 *
 * Tu 23/10/2026 mac dinh goi BACKEND THAT. Mock chi bat khi:
 *  - chay `npm run dev:mock` (`--mode mock`) — duong danh cho bo e2e, can kich ban ep ket qua nhan dien
 *    ma webcam gia cua Playwright khong tao duoc tren backend that;
 *  - hoac dat `VITE_USE_MOCK=true` de ep `npm run dev` chay mock.
 * Ban build (`import.meta.env.DEV = false`) khong bao gio bat mock.
 */
export const isMockEnabled = () =>
  import.meta.env.DEV && (import.meta.env.MODE === 'mock' || import.meta.env.VITE_USE_MOCK === 'true');
