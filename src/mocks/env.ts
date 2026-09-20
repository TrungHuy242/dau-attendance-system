/**
 * Tach rieng khoi `browser.ts` de nhung noi chi can BIET mock co bat hay khong
 * (vi du widget chuyen kich ban) khong keo theo ca thu vien msw vao ban build.
 */
export const isMockEnabled = () =>
  import.meta.env.DEV && import.meta.env.VITE_USE_MOCK === 'true';
