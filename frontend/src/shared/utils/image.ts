import { CAMERA_JPEG_QUALITY, CAMERA_MAX_EDGE } from '@/shared/constants/camera';
import { UPLOAD_ACCEPTED_TYPES, UPLOAD_MAX_BYTES } from '@/shared/constants/face';
import { fitWithinEdge } from './camera';

/**
 * Anh TAI LEN o MH-31 (BR-24). Tep goc KHONG BAO GIO duoc gui di: trinh duyet ve lai anh qua
 * canvas, xuat JPEG moi — canvas khong mang theo thong tin an nao cua tep goc (EXIF, GPS, ten may,
 * gio chup), va canh dai thu ve toi da 640px nhu khung camera (CLAUDE.md muc 7).
 */

export type FileProblem = 'TYPE' | 'SIZE';

/** Kiem tep TRUOC khi doc: chi JPG / PNG, toi da 5 MB. Tra null neu dat. */
export function checkUploadFile(file: { type: string; size: number }): FileProblem | null {
  if (!(UPLOAD_ACCEPTED_TYPES as readonly string[]).includes(file.type)) return 'TYPE';
  if (file.size > UPLOAD_MAX_BYTES) return 'SIZE';
  return null;
}

/**
 * Tep anh con mang thong tin an khong: JPEG co doan APP1 "Exif", hoac PNG co khoi "eXIf".
 * Dung de KIEM: anh sau `redrawImage` phai tra false.
 */
export function hasExif(bytes: Uint8Array): boolean {
  const la = (i: number, chu: string) => [...chu].every((c, k) => bytes[i + k] === c.charCodeAt(0));
  const laJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const laPng = bytes[0] === 0x89 && la(1, 'PNG');
  for (let i = 0; i + 4 <= bytes.length; i++) {
    if (laJpeg && bytes[i] === 0xff && bytes[i + 1] === 0xe1 && la(i + 4, 'Exif')) return true;
    if (laPng && la(i, 'eXIf')) return true;
  }
  return false;
}

/** Doc base64 cua data URL thanh byte — de kiem `hasExif` tren dung thu se gui di. */
export function dataUrlBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const nhiPhan = atob(b64);
  const ra = new Uint8Array(nhiPhan.length);
  for (let i = 0; i < nhiPhan.length; i++) ra[i] = nhiPhan.charCodeAt(i);
  return ra;
}

/** Nen cho anh PNG trong suot — JPEG khong co kenh trong suot, de trong thi thanh den. */
const NEN_TRONG_SUOT = 'rgb(245, 245, 245)';

/**
 * Ve lai anh qua canvas: ap huong xoay EXIF (de anh dung chieu) ROI bo han EXIF, thu canh dai ve
 * <= 640px, xuat JPEG ~0.8. Tra ca blob (de xem truoc bang object URL) va base64 (de gui).
 */
export async function redrawImage(file: Blob): Promise<{ blob: Blob; base64: string; width: number; height: number }> {
  const anh = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const { width, height } = fitWithinEdge(anh.width, anh.height, CAMERA_MAX_EDGE);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ vẽ ảnh.');
    ctx.fillStyle = NEN_TRONG_SUOT;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(anh, 0, 0, width, height);
    const base64 = canvas.toDataURL('image/jpeg', CAMERA_JPEG_QUALITY);
    const blob = await new Promise<Blob>((xong, hong) =>
      canvas.toBlob((b) => (b ? xong(b) : hong(new Error('Không xuất được ảnh.'))), 'image/jpeg', CAMERA_JPEG_QUALITY),
    );
    return { blob, base64, width, height };
  } finally {
    anh.close();
  }
}
