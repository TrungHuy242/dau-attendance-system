/**
 * Ket qua nhap ma cua luong dang ky qua link / QR (docs/05, BR-37..BR-42) — khop dung chuoi backend
 * (`app/schemas/registration_request.py`).
 */
export const REGISTRATION_OUTCOME = {
  REGISTERED: 'REGISTERED',
  ALREADY_REGISTERED: 'ALREADY_REGISTERED',
} as const;

export type RegistrationOutcome = (typeof REGISTRATION_OUTCOME)[keyof typeof REGISTRATION_OUTCOME];

/**
 * Dia chi goc in vao link / ma QR dang ky. Demo tren laptop thi `localhost` trong QR dien thoai KHONG mo
 * duoc — dat `VITE_PUBLIC_BASE_URL=https://192.168.x.x:5173` (dia chi mang LAN cua laptop). De trong thi
 * dung dia chi trang hien tai.
 */
export function diaChiGoc(): string {
  const goc = (import.meta.env.VITE_PUBLIC_BASE_URL as string | undefined)?.trim() || window.location.origin;
  return goc.replace(/\/+$/, '');
}

export function registrationLinkOf(eventId: string): string {
  return `${diaChiGoc()}/dk/${encodeURIComponent(eventId)}`;
}

/** Link trang chi tiet cong khai (MH-06) — dung cung dia chi goc voi link dang ky. */
export function publicEventLinkOf(eventId: string): string {
  return `${diaChiGoc()}/events/${encodeURIComponent(eventId)}`;
}

/** Nut "Them vao lich" (file .ics) — dung o MH-06, MH-08, MH-30, MH-32. */
export const CALENDAR_LABEL = {
  add: 'Thêm vào lịch',
  hint: 'Tải file lịch: điện thoại nhắc bạn trước 1 ngày và trước 1 giờ.',
  done: 'Đã tải file lịch — mở file để thêm vào lịch của bạn.',
} as const;
