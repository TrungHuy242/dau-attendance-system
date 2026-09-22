/** Tap ma loi DONG. STEP5 Phu luc A.4 — khong them gia tri moi. */

export const API_ERROR_CODE = {
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  SESSION_CLOSED: 'SESSION_CLOSED',
  CONFLICT: 'CONFLICT',
  BUSINESS_RULE_VIOLATION: 'BUSINESS_RULE_VIOLATION',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  /**
   * Tai khoan dang dung mat khau tam do Admin cap lai. Moi endpoint deu tra ma
   * nay, TRU nhom /auth toi thieu can de doi mat khau. Them 22/09/2026, mo rong
   * tap dong 8 ma cua Phu luc A.4.
   */
  PASSWORD_CHANGE_REQUIRED: 'PASSWORD_CHANGE_REQUIRED',
} as const;

export type ApiErrorCode = (typeof API_ERROR_CODE)[keyof typeof API_ERROR_CODE];

/** Cau du phong khi backend khong gui `message`. Uu tien dung `message` tu server. */
export const API_ERROR_FALLBACK_MESSAGE: Record<ApiErrorCode, string> = {
  UNAUTHORIZED: 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  NOT_FOUND: 'Không tìm thấy dữ liệu yêu cầu.',
  VALIDATION_ERROR: 'Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại.',
  SESSION_CLOSED: 'Buổi điểm danh đã đóng, không thay đổi được nữa.',
  CONFLICT: 'Thao tác xung đột với trạng thái hiện tại.',
  BUSINESS_RULE_VIOLATION: 'Thao tác vi phạm quy tắc nghiệp vụ.',
  INTERNAL_ERROR: 'Hệ thống gặp sự cố. Vui lòng thử lại sau.',
  PASSWORD_CHANGE_REQUIRED: 'Bạn đang dùng mật khẩu tạm. Hãy đổi mật khẩu trước khi tiếp tục.',
};
