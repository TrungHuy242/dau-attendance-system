import { CAMERA_ERROR, type CameraErrorKind } from '@/shared/constants/camera';

/**
 * Ham THUAN cua tang camera — tach khoi `useCamera` de test duoc bang Vitest ma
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

// ---------------------------------------------------------------------------
// Hinh hoc vung trung tam — luat 2 cua man check-in. Dung chung FE va mock.
// ---------------------------------------------------------------------------

export interface Size {
  width: number;
  height: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Bien cua vung trung tam, theo ty le khung hinh (0..1). Can giua ca hai chieu. */
export function zoneBounds(zone: { widthRatio: number; heightRatio: number }) {
  const left = (1 - zone.widthRatio) / 2;
  const top = (1 - zone.heightRatio) / 2;
  return { left, top, right: left + zone.widthRatio, bottom: top + zone.heightRatio };
}

/**
 * Khuon mat (hop chuan hoa 0..1 theo khung hinh) co nam trong vung trung tam
 * khong — xet TAM cua khuon mat. Dung o phia may chu (mock) de loc truoc khi so khop.
 */
export function isFaceInZone(face: Rect, zone: { widthRatio: number; heightRatio: number }): boolean {
  const b = zoneBounds(zone);
  const cx = face.x + face.width / 2;
  const cy = face.y + face.height / 2;
  return cx >= b.left && cx <= b.right && cy >= b.top && cy <= b.bottom;
}

/**
 * Phan ANH THAT trong mot the `object-fit: contain` — khong phai ca the.
 *
 * `contain` de lai dai trong (hai ben neu video rong hon hop, tren duoi neu cao
 * hon). Ve khung huong dan theo kich thuoc THE la lech dung bang be rong dai trong.
 * Bai hoc tu vu objectFit o man dang ky khuon mat cu.
 */
export function containedMediaRect(box: Size, media: Size): Rect {
  if (box.width <= 0 || box.height <= 0 || media.width <= 0 || media.height <= 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  const tiLe = Math.min(box.width / media.width, box.height / media.height);
  const width = media.width * tiLe;
  const height = media.height * tiLe;
  return { x: (box.width - width) / 2, y: (box.height - height) / 2, width, height };
}

/** Khung huong dan tinh bang PIXEL trong the video, dat dung tren phan anh that. */
export function guideRectOnScreen(
  box: Size,
  media: Size,
  zone: { widthRatio: number; heightRatio: number },
): Rect {
  const anh = containedMediaRect(box, media);
  const b = zoneBounds(zone);
  return {
    x: anh.x + b.left * anh.width,
    y: anh.y + b.top * anh.height,
    width: zone.widthRatio * anh.width,
    height: zone.heightRatio * anh.height,
  };
}
