import { useEffect } from 'react';

/** Phim Space o o nhap / nut / modal thi de yen cho chinh phan tu do. */
const laPhanTuTuongTac = (el: EventTarget | null) =>
  el instanceof HTMLElement && el.closest('input, textarea, select, button, [role="dialog"], [contenteditable]') !== null;

/** MH-23 — phim tat Space: Tam dung / Tiep tuc. `tat` = dang co hop thoai hoac phien da khoa. */
export function usePhimTamDung(doiTamDung: () => void, tat: boolean) {
  useEffect(() => {
    const khiBam = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || tat || laPhanTuTuongTac(e.target)) return;
      e.preventDefault();
      doiTamDung();
    };
    window.addEventListener('keydown', khiBam);
    return () => window.removeEventListener('keydown', khiBam);
  }, [doiTamDung, tat]);
}
