import { diaChiGoc } from './registration';

/**
 * Tram camera ghep bang ma QR (docs/09 muc 3, BR-70..BR-73) — khop chuoi backend `app/models/station.py`.
 * Trang thai TINH RA tu cac moc thoi gian, may chu khong luu.
 */
export const STATION_STATUS = {
  /** Chua quet ma, ma con han. */
  WAITING: 'WAITING',
  /** Chua quet ma, ma da het han. */
  EXPIRED: 'EXPIRED',
  /** Da ghep, dang dung duoc. */
  ACTIVE: 'ACTIVE',
  /** Nguoi quan ly da go. */
  REVOKED: 'REVOKED',
} as const;

export type StationStatus = (typeof STATION_STATUS)[keyof typeof STATION_STATUS];

export const STATION_STATUS_LABEL: Record<StationStatus, string> = {
  WAITING: 'Chờ quét mã',
  EXPIRED: 'Mã đã hết hạn',
  ACTIVE: 'Đã ghép',
  REVOKED: 'Đã gỡ',
};

/** Header mang ma tram. KHONG dung Authorization: dien thoai tram khong dang nhap. */
export const STATION_TOKEN_HEADER = 'X-Station-Token';

/** Ma ghep het han sau 10 phut neu chua quet (khop backend STATION_PAIR_TTL_MINUTES). */
export const STATION_PAIR_TTL_MINUTES = 10;

/**
 * Link in vao ma QR. Dien thoai mo link qua mang LAN nen dung cung dia chi goc voi link dang ky
 * (`VITE_PUBLIC_BASE_URL`), khong dung `localhost`.
 */
export function stationLinkOf(pairCode: string): string {
  return `${diaChiGoc()}/tram/${encodeURIComponent(pairCode)}`;
}
