/**
 * VONG NHAN DIEN MH-23 — CLAUDE.md muc 7.
 *
 * VI SAO KHONG DI QUA `useScopedMutation` — dung "don dep" file nay vao TanStack Query:
 * vong nhan dien la mot LUONG LIEN TUC CO TRANG THAI, khong phai mot mutation bam
 * nut. No can: mot request tai mot thoi diem, bo khung den luc ban (khong xep hang),
 * tran 3 lan/giay, khoa 3 giay sau moi lan thanh cong, va huy request dang bay khi
 * roi trang. Mutation cua Query khong co `signal`, va moi lan `mutate` la mot muc
 * rieng trong MutationCache — giu lai ca chuoi base64 cua anh.
 *
 * File nay KHONG tu quyet gi: moi quyet dinh "co duoc gui khong" la cua reducer
 * thuan `recognitionMachine` (da test bang Vitest). O day chi hoi va lam theo.
 *
 * N13 (28/11/2026) — `binary`: gui thang byte JPEG (`Content-Type: image/jpeg`), huong + challengeId tren query,
 * nho hon ~25 % so voi base64 trong JSON (mang toi VPS la nut that, do 28/11). Chi bat cho nhan dien su kien (laptop,
 * tram); MH-31 van JSON. `nhanDienDangBay()` cho luong xem truc tiep biet de NHUONG duong tai len.
 */
import { useEffect, useRef } from 'react';
import axios from 'axios';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { recognizeResponseSchema, type RecognizeResponse } from '@/shared/schemas';
import { useRecognitionStore } from '@/shared/stores/recognitionStore';
import { PHASE, canSendFrame, nextRequest } from '@/shared/utils/recognitionMachine';
import { axiosClient } from './axiosClient';

/** Nhip kiem. Nho hon nhieu khoang cach gui toi thieu (334ms) de khong tre them. */
const NHIP_KIEM_MS = 100;
/**
 * Mot request treo khong duoc khoa vong lap mai mai — `inFlight` chi duoc giai
 * phong khi co phan hoi hoac loi. Ngan hon timeout chung 15 giay cua axiosClient.
 */
const TIMEOUT_NHAN_DIEN_MS = 8000;

interface Options {
  /**
   * Noi gui khung. Man check-in: `/sessions/:id/recognize`. Man gui khuon mat (MH-31) dung
   * CUNG vong lap va CUNG may trang thai voi `/me/face-profile/liveness` (BR-25) — khong viet
   * vong thu hai (CLAUDE.md muc 7).
   */
  url: string;
  /**
   * Doi phan hoi cua may chu thanh `RecognizeResponse` cho may trang thai. Mac dinh parse bang
   * schema nhan dien; man gui khuon mat truyen bo chuyen doi rieng.
   */
  parse?: (data: unknown) => RecognizeResponse;
  /** Chup mot khung, tra base64 hoac null neu camera chua san sang. */
  captureBase64: () => string | null;
  /** Moi phan hoi hop le — noi goi chen ban ghi vao cache, phat am thanh. `data` la phan hoi tho. */
  onResponse: (r: RecognizeResponse, data: unknown) => void;
  /**
   * Header gui kem MOI khung. Tram dien thoai (docs/09 muc 3) gui ma tram o `X-Station-Token` — dien thoai
   * khong dang nhap nen khong co Authorization.
   */
  headers?: Record<string, string>;
  /** N13: gui khung nhi phan (endpoint nhan dien su kien ho tro). Mac dinh JSON base64 (MH-31). */
  binary?: boolean;
}

const parseMacDinh = (data: unknown) => recognizeResponseSchema.parse(data);

/** Co khung nhan dien dang tai len khong — luong xem truc tiep (previewSocket) tam nhuong khi dang co. */
let soDangBay = 0;
export const nhanDienDangBay = () => soDangBay > 0;

/** data URL JPEG -> byte (atob: ~1 ms cho 50 KB, re hon nhieu so voi gui them 33 % base64 qua mang). */
export function sangNhiPhan(dataUrl: string): Uint8Array {
  const chuoi = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const ra = new Uint8Array(chuoi.length);
  for (let i = 0; i < chuoi.length; i += 1) ra[i] = chuoi.charCodeAt(i);
  return ra;
}

function maLoi(err: unknown): string | null {
  if (!axios.isAxiosError(err)) return null;
  const data = err.response?.data as { code?: unknown } | undefined;
  return typeof data?.code === 'string' ? data.code : null;
}

export function useRecognitionLoop({ url, parse = parseMacDinh, captureBase64, onResponse, headers, binary = false }: Options) {
  // Ref de nhip dem luon goi ban MOI NHAT cua callback ma khong phai dung lai interval.
  const chupRef = useRef(captureBase64);
  const nhanRef = useRef(onResponse);
  const parseRef = useRef(parse);
  const headerRef = useRef(headers);
  useEffect(() => {
    chupRef.current = captureBase64;
    nhanRef.current = onResponse;
    parseRef.current = parse;
    headerRef.current = headers;
  });

  useEffect(() => {
    let daRoi = false;
    let dangBay: AbortController | null = null;
    /**
     * RTT (round-trip time) do trinh duyet do o luot truoc bang performance.now().
     * Luot hien tai chua xong thi chua the biet thoi gian khu hoi, nen phai gui
     * so cua luot truoc. May chu chi dung so nay de thong ke, khong anh huong logic.
     * Luot dau tien chua co so (null) thi khong kem header.
     */
    let lastRttMs: number | null = null;
    const { dispatch } = useRecognitionStore.getState();

    const nhip = window.setInterval(() => {
      const bayGio = Date.now();
      dispatch({ type: 'TICK', at: bayGio });
      const may = useRecognitionStore.getState().machine;

      // Phien da khoa: huy request dang bay, khong con gi de doi.
      if (may.phase === PHASE.LOCKED && dangBay) {
        dangBay.abort();
        dangBay = null;
      }

      // Khung den luc khong duoc gui thi BO — khong chup, khong xep hang.
      if (!canSendFrame(may, bayGio)) return;
      const anh = chupRef.current();
      if (!anh) return;

      const thamSo = nextRequest(may);
      const than = binary ? sangNhiPhan(anh) : { imageBase64: anh, ...thamSo };
      dispatch({ type: 'FRAME_SENT', at: bayGio });

      const ctrl = new AbortController();
      dangBay = ctrl;
      soDangBay += 1;
      const t0 = performance.now();
      axiosClient
        .post(url, than, {
          signal: ctrl.signal,
          timeout: TIMEOUT_NHAN_DIEN_MS,
          params: binary ? thamSo : undefined,
          headers: {
            ...headerRef.current,
            ...(binary ? { 'Content-Type': 'image/jpeg' } : {}),
            ...(lastRttMs !== null ? { 'X-Client-Rtt-Ms': String(lastRttMs) } : {}),
          },
        })
        .then((res) => {
          if (daRoi || ctrl.signal.aborted) return;
          lastRttMs = Math.round(performance.now() - t0);
          const r = parseRef.current(res.data);
          useRecognitionStore.getState().dispatch({ type: 'RESPONSE', response: r, at: Date.now() });
          nhanRef.current(r, res.data);
        })
        .catch((err: unknown) => {
          if (daRoi || ctrl.signal.aborted || axios.isCancel(err)) return;
          const { dispatch: d } = useRecognitionStore.getState();
          // Phien bi dong tu noi khac -> LOCKED.
          if (maLoi(err) === API_ERROR_CODE.SESSION_CLOSED) {
            d({ type: 'SESSION_CLOSED', at: Date.now() });
            return;
          }
          /**
           * Mat mang = khong co phan hoi (rot mang, het gio) hoac 5xx. 4xx la may chu
           * TU CHOI — mang van tot, khong duoc gian nhip vi no. 401 da duoc interceptor
           * xu ly truoc khi toi day (lam moi token roi gui lai).
           */
          const status = axios.isAxiosError(err) ? err.response?.status : undefined;
          const matMang = status === undefined || status >= 500;
          d({ type: 'REQUEST_FAILED', at: Date.now(), reason: matMang ? 'NETWORK' : 'REJECTED' });
        })
        .finally(() => {
          soDangBay -= 1;
          if (dangBay === ctrl) dangBay = null;
        });
    }, NHIP_KIEM_MS);

    // Roi trang: dung nhip, HUY request dang bay.
    return () => {
      daRoi = true;
      window.clearInterval(nhip);
      dangBay?.abort();
    };
  }, [url, binary]);
}
