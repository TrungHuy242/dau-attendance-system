/**
 * LUONG HINH XEM TRUC TIEP tu tram dien thoai toi man quan ly — docs/09 muc 3.6, N11, BR-78.
 *
 * VI SAO KHONG DI QUA TanStack Query: day la LUONG WebSocket lien tuc (~10 hinh / giay), khong phai mot lan hoi -
 * dap. Query giu du lieu trong cache; o day khong giu gi ngoai khung moi nhat cua moi tram (object URL trong bo
 * nho, thu hoi ngay khi co khung moi — CLAUDE.md muc 7: khong luu anh).
 *
 * Tach HAN khoi vong nhan dien (`recognitionClient`, van POST mot request tai mot thoi diem, tran 3 lan / giay):
 * luong nay chi de NHIN, anh nho (canh dai ~320px), khong qua mo hinh, may chu chi chuyen tiep.
 *
 * Token gui trong TIN NHAN DAU, khong dat tren URL (URL hay lot vao log cua proxy).
 *
 * N12 (28/11/2026) — XAC NHAN TUNG KHUNG, KHONG DON: ban N11 gui deu 10 khung / giay, khung cu xep trong bo dem cua
 * WebSocket, may chu, Caddy, proxy nen hinh tre 5-6 giay. Nay moi chang chi co MOT khung tren duong: dien thoai gui
 * khung ke khi may chu da tra "k"; man quan ly nhan khung xong tra "k:<ma tram>" thi may chu moi gui khung moi nhat.
 * Dung "don dep" ve gui deu theo nhip: do tre se quay lai.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useAuthStore } from '@/shared/stores/authStore';
import { nhanDienDangBay } from './recognitionClient';

/**
 * Nhip KIEM gui khung xem (~6 hinh / giay khi mang nhanh; mang cham thi tu cham theo xac nhan). May chu chan tren 15.
 * N13: tu 10 xuong ~6 va NHUONG khi khung nhan dien dang tai len — dien thoai di 4G / Wi-Fi yeu, hai luong gianh duong
 * tai len lam nhan dien cham (do 28/11). Nhin thua hon mot chut nhung khong tre; nhan dien quan trong hon.
 */
const NHIP_GUI_MS = 160;
/** Canh dai anh xem truoc va chat luong JPEG — du nhin, nhe mang (~10-20 KB / khung). */
const CANH_DAI = 320;
const CHAT_LUONG = 0.6;
/** Mang cham: con dong cho gui qua muc nay thi bo khung (khong xep hang) — lop an toan thu hai, sau xac nhan. */
const TOI_DA_CHO_GUI = 64_000;
/** May chu khong tra "k" sau ngan nay ms (mat goi) thi coi nhu da nhan, khong ket luong. */
const HET_HAN_XAC_NHAN_MS = 2000;
/** Tin xac nhan (khop backend xem_truc_tiep.py). */
const XAC_NHAN_DIEN_THOAI = 'k';
const XAC_NHAN_MAN = 'k:';
/** Mat ket noi thi thu lai sau. */
const THU_LAI_MS = 2000;
/** 36 byte dau cua moi goi tu may chu = ma tram (uuid). */
const DO_DAI_MA_TRAM = 36;

export const wsUrl = (duong: string) =>
  `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/api${duong}`;

/** Chup mot khung NHO tu the video dang chay (khong mo camera lan hai). */
function chupKhungNho(video: HTMLVideoElement, canvas: HTMLCanvasElement): Promise<Blob | null> {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) return Promise.resolve(null);
  const ty = Math.min(1, CANH_DAI / Math.max(w, h));
  canvas.width = Math.round(w * ty);
  canvas.height = Math.round(h * ty);
  canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise((ok) => canvas.toBlob((b) => ok(b), 'image/jpeg', CHAT_LUONG));
}

/**
 * Dien thoai (MH-23b): gui luong hinh xem truoc cua camera dang chay toi man quan ly. `stationToken` null = tat.
 * Mat ket noi tu thu lai; tram bi go thi may chu dong (4403) va khong thu lai nua.
 */
export function useGuiLuongXem(videoRef: RefObject<HTMLVideoElement | null>, stationToken: string | null) {
  useEffect(() => {
    if (!stationToken) return undefined;
    let dung = false;
    let ws: WebSocket | null = null;
    let hen: ReturnType<typeof setTimeout> | undefined;
    let nhip: ReturnType<typeof setInterval> | undefined;
    const canvas = document.createElement('canvas');

    const mo = () => {
      ws = new WebSocket(wsUrl('/ws/stations/preview'));
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => ws?.send(JSON.stringify({ stationToken }));
      // Moc gui khung dang cho xac nhan (0 = khong co khung nao tren duong).
      let guiLuc = 0;
      let dangChup = false;
      ws.onmessage = (e) => {
        if (e.data === XAC_NHAN_DIEN_THOAI) {
          guiLuc = 0; // may chu da nhan khung truoc -> duoc gui khung moi nhat
          return;
        }
        // Tin con lai la {"ok": true} sau khi xac thuc -> bat dau vong gui.
        if (nhip) return;
        nhip = setInterval(() => {
          const video = videoRef.current;
          const bayGio = Date.now();
          if (guiLuc && bayGio - guiLuc < HET_HAN_XAC_NHAN_MS) return; // con khung tren duong: KHONG gui them
          if (nhanDienDangBay()) return; // N13: khung nhan dien dang tai len -> nhuong duong
          if (!video || !ws || ws.readyState !== WebSocket.OPEN || dangChup || ws.bufferedAmount > TOI_DA_CHO_GUI) return;
          dangChup = true;
          // Chup NGAY luc duoc gui -> luon la khung moi nhat cua camera.
          void chupKhungNho(video, canvas).then((b) => {
            dangChup = false;
            if (b && ws?.readyState === WebSocket.OPEN) {
              guiLuc = Date.now();
              ws.send(b);
            }
          });
        }, NHIP_GUI_MS);
      };
      ws.onclose = (e) => {
        if (nhip) clearInterval(nhip);
        nhip = undefined;
        if (!dung && e.code !== 4403) hen = setTimeout(mo, THU_LAI_MS);
      };
    };
    mo();
    return () => {
      dung = true;
      if (hen) clearTimeout(hen);
      if (nhip) clearInterval(nhip);
      ws?.close();
    };
  }, [videoRef, stationToken]);
}

/**
 * Man quan ly (MH-23): nhan luong hinh cua moi tram trong phien. Tra { maTram: objectURL } cua khung MOI NHAT —
 * URL cu thu hoi ngay khi co khung moi va khi roi man. `enabled` false = dong ket noi.
 */
export function useXemLuongTram(sessionId: string, enabled: boolean): Record<string, string> {
  const [anh, setAnh] = useState<Record<string, string>>({});
  const anhRef = useRef<Record<string, string>>({});

  useEffect(() => {
    if (!enabled) return undefined;
    let dung = false;
    let ws: WebSocket | null = null;
    let hen: ReturnType<typeof setTimeout> | undefined;
    const giaiMa = new TextDecoder('ascii');

    const mo = () => {
      ws = new WebSocket(wsUrl(`/ws/sessions/${sessionId}/preview`));
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => ws?.send(JSON.stringify({ accessToken: useAuthStore.getState().accessToken ?? '' }));
      const nhanGoi = (buf: ArrayBuffer) => {
        if (dung || buf.byteLength <= DO_DAI_MA_TRAM) return;
        const ma = giaiMa.decode(buf.slice(0, DO_DAI_MA_TRAM));
        const url = URL.createObjectURL(new Blob([buf.slice(DO_DAI_MA_TRAM)], { type: 'image/jpeg' }));
        const cu = anhRef.current[ma];
        anhRef.current = { ...anhRef.current, [ma]: url };
        setAnh(anhRef.current);
        if (cu) URL.revokeObjectURL(cu);
        // N12: bao may chu da nhan khung cua tram nay -> may chu gui khung MOI NHAT tiep theo (khong don).
        if (ws?.readyState === WebSocket.OPEN) ws.send(`${XAC_NHAN_MAN}${ma}`);
      };
      ws.onmessage = (e) => {
        // binaryType = arraybuffer; Blob chi de phong trinh duyet / proxy giao kieu khac.
        if (e.data instanceof ArrayBuffer) nhanGoi(e.data);
        else if (e.data instanceof Blob) void e.data.arrayBuffer().then(nhanGoi);
      };
      ws.onclose = (e) => {
        if (!dung && e.code !== 4403 && e.code !== 4401) hen = setTimeout(mo, THU_LAI_MS);
      };
    };
    mo();
    return () => {
      dung = true;
      if (hen) clearTimeout(hen);
      ws?.close();
      Object.values(anhRef.current).forEach((u) => URL.revokeObjectURL(u));
      anhRef.current = {};
    };
  }, [sessionId, enabled]);

  return enabled ? anh : {};
}
