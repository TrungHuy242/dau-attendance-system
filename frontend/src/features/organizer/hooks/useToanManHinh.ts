import { useCallback, useEffect, useState } from 'react';

/** `screen.orientation.lock` chua co trong lib.dom cua moi phien ban TypeScript — khai bao dung phan can. */
type HuongKhoaDuoc = ScreenOrientation & { lock?: (huong: 'landscape') => Promise<void> };

/**
 * N12 — tram dien thoai: vao toan man hinh va KHOA HUONG NGANG neu trinh duyet cho phep (Chrome Android cho khoa khi
 * dang toan man hinh; iOS Safari khong co ca hai -> `coTheDung` false, trang chi nhac xoay ngang bang chu).
 */
export function useToanManHinh() {
  const coTheDung = typeof document !== 'undefined' && document.fullscreenEnabled === true;
  const [dangMo, setDangMo] = useState(false);

  useEffect(() => {
    const doi = () => setDangMo(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', doi);
    return () => document.removeEventListener('fullscreenchange', doi);
  }, []);

  const bat = useCallback(async () => {
    try {
      await document.documentElement.requestFullscreen();
      await (screen.orientation as HuongKhoaDuoc).lock?.('landscape');
    } catch {
      // Khong khoa duoc huong (hoac nguoi dung tu choi): van giu toan man hinh, nguoi dung tu xoay may.
    }
  }, []);

  const tat = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  }, []);

  return { coTheDung, dangMo, bat, tat };
}
