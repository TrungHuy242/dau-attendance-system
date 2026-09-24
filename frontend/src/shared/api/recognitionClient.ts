/**
 * VONG NHAN DIEN S-23 — CLAUDE.md muc 7, dac ta S-23 muc 4.
 *
 * VI SAO KHONG DI QUA `useScopedMutation` — dung "don dep" file nay vao TanStack Query:
 * vong nhan dien la mot LUONG LIEN TUC CO TRANG THAI, khong phai mot mutation bam
 * nut. No can: mot request tai mot thoi diem, bo khung den luc ban (khong xep hang),
 * tran 3 lan/giay, khoa 3 giay sau moi lan thanh cong, va huy request dang bay khi
 * roi trang. Mutation cua Query khong co `signal`, va moi lan `mutate` la mot muc
 * rieng trong MutationCache — giu lai ca chuoi base64 cua anh (xem EnrollmentPanel).
 *
 * File nay KHONG tu quyet gi: moi quyet dinh "co duoc gui khong" la cua reducer
 * thuan `recognitionMachine` (da test bang Vitest). O day chi hoi va lam theo.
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
  sessionId: string;
  /** Chup mot khung, tra base64 hoac null neu camera chua san sang. */
  captureBase64: () => string | null;
  /** Moi phan hoi hop le — noi goi chen ban ghi vao cache, phat am thanh. */
  onResponse: (r: RecognizeResponse) => void;
}

function maLoi(err: unknown): string | null {
  if (!axios.isAxiosError(err)) return null;
  const data = err.response?.data as { code?: unknown } | undefined;
  return typeof data?.code === 'string' ? data.code : null;
}

export function useRecognitionLoop({ sessionId, captureBase64, onResponse }: Options) {
  // Ref de nhip dem luon goi ban MOI NHAT cua callback ma khong phai dung lai interval.
  const chupRef = useRef(captureBase64);
  const nhanRef = useRef(onResponse);
  useEffect(() => {
    chupRef.current = captureBase64;
    nhanRef.current = onResponse;
  });

  useEffect(() => {
    let daRoi = false;
    let dangBay: AbortController | null = null;
    const { dispatch } = useRecognitionStore.getState();

    const nhip = window.setInterval(() => {
      const bayGio = Date.now();
      dispatch({ type: 'TICK', at: bayGio });
      const may = useRecognitionStore.getState().machine;

      // Buoi da khoa: huy request dang bay, khong con gi de doi.
      if (may.phase === PHASE.LOCKED && dangBay) {
        dangBay.abort();
        dangBay = null;
      }

      // Khung den luc khong duoc gui thi BO — khong chup, khong xep hang.
      if (!canSendFrame(may, bayGio)) return;
      const anh = chupRef.current();
      if (!anh) return;

      const than = { imageBase64: anh, ...nextRequest(may) };
      dispatch({ type: 'FRAME_SENT', at: bayGio });

      const ctrl = new AbortController();
      dangBay = ctrl;
      axiosClient
        .post(`/sessions/${sessionId}/recognize`, than, {
          signal: ctrl.signal,
          timeout: TIMEOUT_NHAN_DIEN_MS,
        })
        .then((res) => {
          if (daRoi || ctrl.signal.aborted) return;
          const r = recognizeResponseSchema.parse(res.data);
          useRecognitionStore.getState().dispatch({ type: 'RESPONSE', response: r, at: Date.now() });
          nhanRef.current(r);
        })
        .catch((err: unknown) => {
          if (daRoi || ctrl.signal.aborted || axios.isCancel(err)) return;
          const { dispatch: d } = useRecognitionStore.getState();
          // Buoi bi dong tu noi khac (dac ta muc 11) -> LOCKED.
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
          if (dangBay === ctrl) dangBay = null;
        });
    }, NHIP_KIEM_MS);

    // Roi trang: dung nhip, HUY request dang bay (dac ta muc 11).
    return () => {
      daRoi = true;
      window.clearInterval(nhip);
      dangBay?.abort();
    };
  }, [sessionId]);
}
