import { CAMERA_ERROR, type CameraErrorKind } from '@/shared/constants/camera';

/**
 * Ham THUAN cua lop camera — tach khoi `useCamera` de test duoc bang Vitest ma
 * khong can trinh duyet (CLAUDE.md muc 2: chi test ham logic).
 */

/**
 * Kich thuoc anh xuat ra: giu ti le, canh dai KHONG VUOT `maxEdge`.
 * Anh nho hon tran thi giu nguyen — phong to khong them thong tin, chi them byte.
 */
export function fitWithinEdge(
  width: number,
  height: number,
  maxEdge: number,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const canhDai = Math.max(width, height);
  if (canhDai <= maxEdge) return { width, height };
  const tiLe = maxEdge / canhDai;
  return { width: Math.round(width * tiLe), height: Math.round(height * tiLe) };
}

/**
 * Doi loi cua `getUserMedia` thanh ly do nguoi dung hieu duoc.
 *
 * `isSecureContext` kiem TRUOC ten loi: tren HTTP, co trinh duyet nem
 * `SecurityError`, co trinh duyet thi `navigator.mediaDevices` khong ton tai va
 * loi la `TypeError`. Ca hai deu la cung mot chuyen: trang khong chay tren HTTPS.
 */
export function classifyCameraError(error: unknown, isSecureContext: boolean): CameraErrorKind {
  if (!isSecureContext) return CAMERA_ERROR.INSECURE;

  const ten = error instanceof Error ? error.name : '';
  switch (ten) {
    case 'NotAllowedError':
    case 'PermissionDeniedError': // ten cu cua Chrome
    case 'SecurityError':
      return CAMERA_ERROR.DENIED;
    case 'NotFoundError':
    case 'DevicesNotFoundError': // ten cu cua Chrome
    case 'OverconstrainedError':
      return CAMERA_ERROR.NO_DEVICE;
    case 'NotReadableError':
    case 'TrackStartError': // ten cu cua Chrome
    case 'AbortError':
      return CAMERA_ERROR.BUSY;
    default:
      return CAMERA_ERROR.UNKNOWN;
  }
}
