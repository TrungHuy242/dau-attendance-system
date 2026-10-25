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
export function registrationLinkOf(eventId: string): string {
  const goc = (import.meta.env.VITE_PUBLIC_BASE_URL as string | undefined)?.trim() || window.location.origin;
  return `${goc.replace(/\/+$/, '')}/dk/${encodeURIComponent(eventId)}`;
}
