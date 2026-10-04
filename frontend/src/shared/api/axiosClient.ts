import axios from 'axios';
import { API_ERROR_FALLBACK_MESSAGE, type ApiErrorCode } from '@/shared/constants/errors';
import { attachAuthInterceptors } from './authRefresh';

export const axiosClient = axios.create({
  baseURL: '/api',
  withCredentials: true, // refresh token nam o cookie httpOnly do backend set
  timeout: 15000,
});

attachAuthInterceptors(axiosClient);

interface ServerError {
  code?: ApiErrorCode;
  message?: string;
  details?: Record<string, string>;
}

/**
 * Lay cau thong bao de hien cho nguoi dung tu mot loi bat ky.
 * Uu tien `message` cua server; khong co thi tra ve cau du phong theo ma loi.
 */
export function apiErrorMessage(error: unknown, fallback = 'Đã xảy ra lỗi. Vui lòng thử lại.'): string {
  if (!axios.isAxiosError(error)) return fallback;

  const data = error.response?.data as ServerError | undefined;
  if (data?.message) return data.message;
  if (data?.code) return API_ERROR_FALLBACK_MESSAGE[data.code];

  // Khong co response nghia la request khong toi duoc server (mat mang, timeout).
  if (!error.response) return 'Không kết nối được máy chủ. Vui lòng kiểm tra đường truyền.';
  return fallback;
}

/** Loi theo tung truong cua form, vi du { email: "Email da ton tai" }. */
export function apiFieldErrors(error: unknown): Record<string, string> {
  if (!axios.isAxiosError(error)) return {};
  return (error.response?.data as ServerError | undefined)?.details ?? {};
}

/** Ma HTTP cua loi (404, 403…); khong co response (mat mang) thi undefined. */
export function apiErrorStatus(error: unknown): number | undefined {
  return axios.isAxiosError(error) ? error.response?.status : undefined;
}
