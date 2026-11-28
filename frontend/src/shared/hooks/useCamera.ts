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
 * 1. LUON dung MediaStream khi unmount. Quen la den camera van sang sau khi nguoi dung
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

  /** Ve khung hien tai len mot canvas TAM (canh dai <= 640px). Canvas khong duoc giu lai. */
  const veKhung = useCallback((): HTMLCanvasElement | null => {
    const video = videoRef.current;
    if (!video || state.kind !== 'active' || video.videoWidth === 0) return null;
    const { width, height } = fitWithinEdge(video.videoWidth, video.videoHeight, CAMERA_MAX_EDGE);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, width, height);
    return canvas;
  }, [state.kind]);

  /**
   * Chup mot khung, tra CA base64 (gui may chu) lan Blob (anh xem truoc MH-31) tu
   * CUNG MOT lan ve — anh nguoi gui thay chinh la anh vao ho so.
   */
  const captureFrame = useCallback(async (): Promise<CapturedFrame | null> => {
    const canvas = veKhung();
    if (!canvas) return null;
    const base64 = canvas.toDataURL('image/jpeg', CAMERA_JPEG_QUALITY);
    const blob = await new Promise<Blob | null>((xong) =>
      canvas.toBlob(xong, 'image/jpeg', CAMERA_JPEG_QUALITY),
    );
    return blob ? { base64, blob } : null;
  }, [veKhung]);

  /**
   * Chi lay base64 — cho vong nhan dien MH-23 (toi 3 lan/giay). Khong tao Blob:
   * khong ai xem anh, tao ra roi bo la lang phi. Canvas lat guong bang CSS KHONG
   * anh huong: `drawImage` doc tu the video, ra khung hinh goc chua lat.
   */
  const captureBase64 = useCallback(
    (chatLuong: number = CAMERA_JPEG_QUALITY): string | null => {
      const canvas = veKhung();
      return canvas ? canvas.toDataURL('image/jpeg', chatLuong) : null;
    },
    [veKhung],
  );

  return { videoRef, state, retry, captureFrame, captureBase64 };
}

export type CameraHandle = ReturnType<typeof useCamera>;
