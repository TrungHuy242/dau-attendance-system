import { HttpResponse } from 'msw';
import { API_ERROR_CODE, type ApiErrorCode } from '@/shared/constants/errors';
import type { ApiError } from '@/shared/schemas';

/**
 * Do tre gia 400-900ms cho MOI handler, khong rieng endpoint nhan dien.
 * Khong co do tre thi man hinh nao cung "xong ngay", va trang thai cho
 * (Skeleton, nut dang xu ly) khong bao gio duoc nhin thay du chi mot lan.
 */
export const MOCK_DELAY_MIN_MS = 400;
export const MOCK_DELAY_MAX_MS = 900;

/** Tre dung `ms` mili giay. Dung cho endpoint co rang buoc nhip rieng. */
export function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function mockDelay(): Promise<void> {
  const ms =
    MOCK_DELAY_MIN_MS + Math.floor(Math.random() * (MOCK_DELAY_MAX_MS - MOCK_DELAY_MIN_MS + 1));
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Ma HTTP tuong ung voi tung ma loi nghiep vu. */
const HTTP_STATUS: Record<ApiErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  SESSION_CLOSED: 409,
  BUSINESS_RULE_VIOLATION: 422,
  INTERNAL_ERROR: 500,
  PASSWORD_CHANGE_REQUIRED: 403,
};

export function errorResponse(
  code: ApiErrorCode,
  message: string,
  details?: Record<string, string>,
): Response {
  const body: ApiError = details ? { code, message, details } : { code, message };
  return HttpResponse.json(body, { status: HTTP_STATUS[code] });
}

/**
 * N12 (28/11/2026) — ly do chu cua thao tac thu cong luc phien dang chay la TUY CHON (khop `_kiem_ly_do_tuy_chon` cua
 * backend): tra loi neu qua 300 ky tu, gia tri luu (rong -> null).
 */
export function lyDoTuyChon(ghiChu: unknown): { loi: string | null; giaTri: string | null } {
  if (ghiChu !== undefined && ghiChu !== null && typeof ghiChu !== 'string') return { loi: 'Lý do phải là chữ', giaTri: null };
  const t = (ghiChu ?? '').trim();
  if (t.length > 300) return { loi: 'Lý do tối đa 300 ký tự', giaTri: null };
  return { loi: null, giaTri: t || null };
}

export const notFound = (what = 'Không tìm thấy dữ liệu yêu cầu.') =>
  errorResponse(API_ERROR_CODE.NOT_FOUND, what);

export const forbidden = (why = 'Bạn không có quyền truy cập dữ liệu này.') =>
  errorResponse(API_ERROR_CODE.FORBIDDEN, why);

export const validationError = (message: string, details?: Record<string, string>) =>
  errorResponse(API_ERROR_CODE.VALIDATION_ERROR, message, details);

export const businessRuleViolation = (message: string, details?: Record<string, string>) =>
  errorResponse(API_ERROR_CODE.BUSINESS_RULE_VIOLATION, message, details);

export interface ListParams {
  page: number;
  pageSize: number;
  search: string;
  sortField: string | null;
  sortDir: 'asc' | 'desc';
}

export function readListParams(request: Request): ListParams {
  const url = new URL(request.url);
  const sort = url.searchParams.get('sort') ?? '';
  const [sortField, sortDir] = sort.split(':');

  return {
    page: Math.max(1, Number(url.searchParams.get('page') ?? 1)),
    pageSize: Math.min(200, Math.max(1, Number(url.searchParams.get('pageSize') ?? 20))),
    search: (url.searchParams.get('search') ?? '').trim().toLowerCase(),
    sortField: sortField || null,
    sortDir: sortDir === 'desc' ? 'desc' : 'asc',
  };
}

export const queryParam = (request: Request, name: string) =>
  new URL(request.url).searchParams.get(name);

/** Bo dau tieng Viet de tim kiem khong phu thuoc dau. */
export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

/** Bao phan trang chung cho moi endpoint danh sach. */
export function paginate<T>(
  items: T[],
  params: ListParams,
  options: {
    searchable?: (item: T) => string[];
    sortValue?: (item: T, field: string) => string | number | null;
  } = {},
) {
  let rows = items;

  if (params.search && options.searchable) {
    const needle = normalize(params.search);
    rows = rows.filter((item) =>
      options.searchable!(item).some((field) => normalize(field).includes(needle)),
    );
  }

  if (params.sortField && options.sortValue) {
    const field = params.sortField;
    const dir = params.sortDir === 'desc' ? -1 : 1;
    rows = [...rows].sort((a, b) => {
      const av = options.sortValue!(a, field);
      const bv = options.sortValue!(b, field);
      if (av === bv) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      return (av < bv ? -1 : 1) * dir;
    });
  }

  const start = (params.page - 1) * params.pageSize;

  return {
    items: rows.slice(start, start + params.pageSize),
    total: rows.length,
    page: params.page,
    pageSize: params.pageSize,
  };
}

/** Doc JSON body, tra ve null neu body rong hoac hong. */
export async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}
