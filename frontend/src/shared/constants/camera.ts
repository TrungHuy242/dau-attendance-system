/**
 * Camera — CLAUDE.md muc 7.
 * Dung chung cho MH-31 (gui khuon mat) va MH-23 (check-in).
 */

/** JPEG chat luong ~0.8, canh dai toi da 640px. */
export const CAMERA_JPEG_QUALITY = 0.8;
export const CAMERA_MAX_EDGE = 640;
/**
 * N13 (28/11/2026): vong nhan dien MH-23 (laptop + tram dien thoai) nen 0.7 — khung nhe hon ~25-30 %, mang toi VPS la
 * nut that (do 28/11). Van 640px nen khong mat mat o xa. Anh gui khuon mat (MH-31) giu 0.8: anh ho so can net.
 */
export const RECOGNITION_JPEG_QUALITY = 0.7;

/**
 * Cac ly do camera khong chay duoc. Moi ly do mot cach xu ly khac nhau cho nguoi
 * dung, nen khong gop thanh mot "loi camera" chung.
 */
export const CAMERA_ERROR = {
  /** Trang khong chay tren HTTPS/localhost — `getUserMedia` khong ton tai. */
  INSECURE: 'INSECURE',
  /** Nguoi dung (hoac chinh sach trinh duyet) tu choi quyen. */
  DENIED: 'DENIED',
  /** Khong co thiet bi nao. */
  NO_DEVICE: 'NO_DEVICE',
  /** Co thiet bi nhung ung dung khac dang giu (Zoom, Teams...). */
  BUSY: 'BUSY',
  UNKNOWN: 'UNKNOWN',
} as const;

export type CameraErrorKind = (typeof CAMERA_ERROR)[keyof typeof CAMERA_ERROR];

/**
 * VUNG TRUNG TAM — luat 2 cua man check-in. MOT hang so, DUNG CHUNG:
 * - FE ve khung huong dan theo no (MH-23),
 * - may chu (mock) loc khuon mat theo no truoc khi so khop.
 * Lech nhau thi nguoi tham gia dung dung khung huong dan ma van bi bao NO_FACE, va khong ai
 * hieu tai sao.
 *
 * Ty le theo KHUNG HINH (0..1), khong theo pixel man hinh. Can giua ca hai chieu,
 * nen DOI XUNG theo chieu ngang: lat guong (x -> 1 - x) khong lam lech vung.
 */
export const CENTER_ZONE = {
  widthRatio: 0.5,
  heightRatio: 0.7,
} as const;

export type CenterZone = typeof CENTER_ZONE;

/**
 * Tieu de + huong dan cho tung ly do. Huong dan phai la viec NGUOI DUNG LAM DUOC,
 * khong phai ten loi cua trinh duyet — "NotReadableError" khong giup ai ca.
 */
export const CAMERA_ERROR_TEXT: Record<CameraErrorKind, { title: string; hint: string }> = {
  INSECURE: {
    title: 'Trang chưa chạy trên kết nối an toàn',
    hint: 'Trình duyệt chỉ cho mở camera trên HTTPS hoặc localhost. Mở lại trang bằng địa chỉ https://.',
  },
  DENIED: {
    title: 'Chưa được cấp quyền dùng camera',
    hint: 'Bấm biểu tượng ổ khóa trên thanh địa chỉ, cho phép Camera, rồi bấm Thử lại.',
  },
  NO_DEVICE: {
    title: 'Không tìm thấy camera',
    hint: 'Cắm webcam vào máy rồi bấm Thử lại.',
  },
  BUSY: {
    title: 'Camera đang bị ứng dụng khác sử dụng',
    hint: 'Tắt Zoom, Teams, Meet hoặc tab khác đang dùng camera, rồi bấm Thử lại.',
  },
  UNKNOWN: {
    title: 'Không mở được camera',
    hint: 'Tải lại trang rồi thử lại. Nếu vẫn lỗi, nhờ người quản lý check-in thủ công.',
  },
};

export const CAMERA_TEXT = {
  requesting: 'Đang mở camera…',
  retry: 'Thử lại',
} as const;
