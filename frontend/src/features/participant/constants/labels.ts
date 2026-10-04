/** Chuoi tieng Viet cua khoi Nguoi tham gia. Noi voi nguoi dung, xung "ban". */

/** Trang chinh nguoi tham gia. */
export const HOME_LABEL = {
  greeting: (ten: string) => `Xin chào, ${ten}`,
  description: 'Hồ sơ khuôn mặt và kết quả tham gia sự kiện của bạn',

  faceTitle: 'Hồ sơ khuôn mặt',
  faceHint: 'Màn hình chỉ hiện trạng thái hồ sơ. Không có ảnh hay dữ liệu sinh trắc.',
  faceNotActive: 'Chưa có hồ sơ khuôn mặt hợp lệ. Tới sự kiện, bạn báo ban tổ chức để được check-in thủ công.',
  /** BR-26 — nguoi gui KHONG thay trung voi ai. */
  facePendingReview: 'Hồ sơ đang chờ quản trị viên xem xét.',
  faceUpdatedAt: 'Cập nhật',

  recentTitle: 'Sự kiện gần đây',
  recentEmpty: 'Chưa có sự kiện nào đã kết thúc.',
  viewAll: 'Xem toàn bộ lịch sử',

  errorTitle: 'Không tải được dữ liệu',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-32 — Lich su tham gia. */
export const HISTORY_LABEL = {
  pageTitle: 'Lịch sử tham gia',
  pageDescription: 'Các sự kiện đã đóng phiên check-in, mới nhất trước',
  date: 'Thời gian',
  event: 'Sự kiện',
  status: 'Trạng thái',
  source: 'Nguồn',
  notRecorded: 'Chưa ghi nhận',
  view: 'Chi tiết',
  empty: 'Chưa có sự kiện nào đã kết thúc.',
} as const;

/** MH-32 (dong mo rong) — Chi tiet ket qua cua minh o mot su kien. */
export const SESSION_DETAIL_LABEL = {
  back: 'Lịch sử tham gia',
  openedAt: 'Mở phiên lúc',

  resultTitle: 'Kết quả của bạn',
  status: 'Trạng thái',
  source: 'Nguồn',
  manualReason: 'Nguyên nhân thủ công',
  recordedAt: 'Ghi nhận lúc',
  notRecorded: 'Chưa ghi nhận',
  corrected: 'Kết quả này đã được người quản lý điều chỉnh sau khi xác nhận danh sách.',

  errorTitle: 'Không tải được kết quả',
} as const;
