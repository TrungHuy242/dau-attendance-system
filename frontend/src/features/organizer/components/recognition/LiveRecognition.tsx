import { useCallback, useEffect } from 'react';
import { useGuiLuongXem } from '@/shared/api/previewSocket';
import { useRecognitionLoop } from '@/shared/api/recognitionClient';
import { CameraView } from '@/shared/components/CameraView';
import { CENTER_ZONE, RECOGNITION_JPEG_QUALITY } from '@/shared/constants/camera';
import { useCamera } from '@/shared/hooks/useCamera';
import type { RecognizeResponse } from '@/shared/schemas';
import { useRecognitionStore } from '@/shared/stores/recognitionStore';
import { PAUSE_REASON, PHASE } from '@/shared/utils/recognitionMachine';

/** Khung camera MH-23 — rong hon man gui khuon mat vi day la trung tam man hinh, xem tu 1,5-2 m. */
const KHUNG_CAMERA = 960;

interface Props {
  sessionId: string;
  onResponse: (r: RecognizeResponse) => void;
  /** Dien thoai cam doc: khung 3:4 cho thay tron khuon mat; man ngang: 16:9. */
  aspectRatio?: string;
  /** Tram dien thoai (docs/09): gui toi `/stations/recognize` kem ma tram, thay cho endpoint cua phien. */
  url?: string;
  headers?: Record<string, string>;
  /** Tram dien thoai: gui them luong hinh xem truoc (~10 hinh / giay) toi man quan ly (docs/09 BR-78). */
  previewToken?: string;
}

/**
 * Phan "song" cua MH-23: camera + vong nhan dien. Tach rieng de trang cha chi can
 * THOI render component nay la camera tat va request dang bay bi huy (khi phien bi
 * khoa, khi roi trang) — khong phai nho tat tung thu.
 */
export function LiveRecognition({ sessionId, onResponse, aspectRatio = '16 / 9', url, headers, previewToken }: Props) {
  const camera = useCamera();
  useGuiLuongXem(camera.videoRef, previewToken ?? null);
  const dispatch = useRecognitionStore((s) => s.dispatch);
  const phase = useRecognitionStore((s) => s.machine.phase);
  const pauseReason = useRecognitionStore((s) => s.machine.pauseReason);

  // Camera san sang lan dau (hoac vua hoi phuc sau loi) -> bat dau quet.
  // Tam dung do nguoi quan ly, do tab an, do modal thu cong thi KHONG tu chay lai.
  useEffect(() => {
    if (camera.state.kind === 'active' && phase === PHASE.PAUSED &&
        (pauseReason === PAUSE_REASON.INITIAL || pauseReason === PAUSE_REASON.CAMERA)) {
      dispatch({ type: 'RESUME', at: Date.now() });
    }
    if (camera.state.kind === 'error' && phase !== PHASE.LOCKED) {
      dispatch({ type: 'PAUSE', reason: PAUSE_REASON.CAMERA, at: Date.now() });
    }
  }, [camera.state.kind, phase, pauseReason, dispatch]);

  // Tab bi an -> PAUSED, dung gui khung. Hien lai thi nguoi quan ly phai bam Tiep tuc.
  useEffect(() => {
    const khiDoi = () => {
      if (document.visibilityState === 'hidden') {
        dispatch({ type: 'PAUSE', reason: PAUSE_REASON.HIDDEN, at: Date.now() });
      }
    };
    document.addEventListener('visibilitychange', khiDoi);
    return () => document.removeEventListener('visibilitychange', khiDoi);
  }, [dispatch]);

  // N13: khung nhan dien nen nhe hon anh ho so va gui nhi phan (mang toi may chu la nut that).
  const captureBase64 = useCallback(() => camera.captureBase64(RECOGNITION_JPEG_QUALITY), [camera]);
  useRecognitionLoop({ url: url ?? `/sessions/${sessionId}/recognize`, captureBase64, onResponse, headers, binary: true });

  return <CameraView camera={camera} mirror guideZone={CENTER_ZONE} maxWidth={KHUNG_CAMERA} aspectRatio={aspectRatio} />;
}
