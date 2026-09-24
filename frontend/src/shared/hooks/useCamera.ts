import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CAMERA_JPEG_QUALITY,
  CAMERA_MAX_EDGE,
  type CameraErrorKind,
} from '@/shared/constants/camera';
import { classifyCameraError, fitWithinEdge } from '@/shared/utils/camera';

export interface CapturedFrame {
  base64: string;
  blob: Blob;
}

export type CameraState =
  | { kind: 'requesting' }
  | { kind: 'active' }
  | { kind: 'error'; error: CameraErrorKind };

/**
 * Vong doi webcam — CLAUDE.md muc 7.
 *
 * Ba rang buoc khong duoc bo:
 * 1. LUON dung MediaStream khi unmount. Quen la den camera van sang sau khi GV
 *    roi man hinh — nguoi dung thay den sang se nghi he thong van dang quay.
 * 2. `getUserMedia` la bat dong bo. Neu component unmount (hoac StrictMode goi
 *    effect hai lan) TRUOC khi no tra ve, stream ve muon van phai bi dung ngay,
 *    neu khong no mo coi va giu camera mai.
 * 3. KHONG giu anh. `captureFrame` ve len mot canvas tam roi tra chuoi ra; canvas
 *    khong duoc giu lai, va hook khong luu chuoi nao vao state.
 *
 * `useEffect` o day la dung: day la vong doi thiet bi, khong phai goi API. Quy tac
 * "moi goi API di qua TanStack Query" (CLAUDE.md muc 4) noi ve HTTP.
 */
export function useCamera() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [state, setState] = useState<CameraState>({ kind: 'requesting' });
  /** Tang so nay de mo lai camera sau loi (nut Thu lai). */
  const [lanThu, setLanThu] = useState(0);

  useEffect(() => {
    let daHuy = false;
    // Chup lai the video cua LAN CHAY NAY. Doc `videoRef.current` trong ham don dep
    // thi luc do no co the da tro sang the khac (hoac null) — don nham the.
    const video = videoRef.current;
    let stream: MediaStream | null = null;

    const dungStream = (s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop());

    async function moCamera() {
      setState({ kind: 'requesting' });
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new TypeError('mediaDevices khong ton tai');
        }
        const moi = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
          audio: false,
        });
        // Rang buoc 2: component da di roi thi stream ve muon phai tat ngay.
        if (daHuy) {
          dungStream(moi);
          return;
        }
        stream = moi;
        if (video) {
          video.srcObject = moi;
          await video.play().catch(() => undefined);
        }
        setState({ kind: 'active' });
      } catch (err) {
        if (daHuy) return;
        setState({ kind: 'error', error: classifyCameraError(err, window.isSecureContext) });
      }
    }

    void moCamera();

    // Rang buoc 1.
    return () => {
      daHuy = true;
      dungStream(stream);
      if (video) video.srcObject = null;
    };
  }, [lanThu]);

  const retry = useCallback(() => setLanThu((n) => n + 1), []);

  /**
   * Chup mot khung: JPEG, chat luong ~0.8, canh dai <= 640px.
   *
   * Tra CA HAI dang tu CUNG MOT canvas: `base64` de gui may chu (hop dong
   * `imageBase64`), `blob` de lam anh xem truoc bang object URL (S-29). Cung mot
   * lan ve nen anh GV nhin thay chinh la anh di vao ho so — khong phai hai khung
   * hinh cach nhau vai mili giay.
   *
   * Tra `null` neu camera chua san sang (video chua co kich thuoc).
   */
  const captureFrame = useCallback(async (): Promise<CapturedFrame | null> => {
    const video = videoRef.current;
    if (!video || state.kind !== 'active' || video.videoWidth === 0) return null;

    const { width, height } = fitWithinEdge(video.videoWidth, video.videoHeight, CAMERA_MAX_EDGE);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, width, height);

    const base64 = canvas.toDataURL('image/jpeg', CAMERA_JPEG_QUALITY);
    const blob = await new Promise<Blob | null>((xong) =>
      canvas.toBlob(xong, 'image/jpeg', CAMERA_JPEG_QUALITY),
    );
    return blob ? { base64, blob } : null;
  }, [state.kind]);

  return { videoRef, state, retry, captureFrame };
}

export type CameraHandle = ReturnType<typeof useCamera>;
