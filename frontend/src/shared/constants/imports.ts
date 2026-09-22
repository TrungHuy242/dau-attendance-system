/** Rang buoc cua file import danh sach sinh vien (UC-04, S-13). */

export const IMPORT_ROW_KIND = {
  /** Sinh vien chua co trong he thong — tao moi va them vao lop. */
  NEW: 'NEW',
  /** MSSV da ton tai — CHI them vao lop, khong sua thong tin cu. */
  EXISTING: 'EXISTING',
  /** Dong khong dung duoc: thieu MSSV, MSSV trung trong file, email sai dinh dang. */
  ERROR: 'ERROR',
} as const;

export type ImportRowKind = (typeof IMPORT_ROW_KIND)[keyof typeof IMPORT_ROW_KIND];

export const IMPORT_ROW_KIND_LABEL: Record<ImportRowKind, string> = {
  NEW: 'Mới',
  EXISTING: 'Đã có',
  ERROR: 'Lỗi',
};

/**
 * Doc file Excel la viec cua BACKEND. FE chi kiem phan nhin duoc truoc khi gui
 * (duoi file, dung luong) de nguoi dung khong phai cho mot vong len xuong chi
 * de biet minh chon nham file — backend van kiem lai day du.
 */
export const IMPORT_ACCEPT = '.xlsx';
export const IMPORT_MAX_ROWS = 500;
export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;

/** Cot co dinh, dung thu tu nay trong file mau. */
export const IMPORT_COLUMNS = ['STT', 'MSSV', 'Họ và tên', 'Email'] as const;

/** Duong dan file mau, sinh bang tools/tao_file_mau_import.py. */
export const IMPORT_TEMPLATE_URL = '/templates/mau-import-sinh-vien.xlsx';

/** Ban xem truoc chi dung duoc mot lan va het han sau khoang nay. */
export const IMPORT_PREVIEW_TTL_MINUTES = 15;
