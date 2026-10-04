import { useEffect, useState } from 'react';

/**
 * Dong ho cho giao dien phu thuoc gio (nut mo phien BR-11, canh bao het han dang ky).
 * Tinh lai moi `nhipMs` — khong goi `Date.now()` trong render (ham khong thuan).
 */
export function useNow(nhipMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), nhipMs);
    return () => window.clearInterval(t);
  }, [nhipMs]);
  return now;
}
