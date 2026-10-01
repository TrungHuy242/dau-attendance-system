/** Chuoi tieng Viet cua khoi Sinh vien. Noi voi SV, xung "ban". */

/** S-40 — Trang chinh. */
export const HOME_LABEL = {
  greeting: (ten: string) => `Xin chào, ${ten}`,
  description: 'Chuyên cần của bạn trong học kỳ này',

  faceTitle: 'Hồ sơ khuôn mặt',
  faceHint: 'Màn hình chỉ hiện trạng thái hồ sơ. Không có ảnh hay dữ liệu sinh trắc.',
  faceNotActive: 'Bạn cần đăng ký khuôn mặt với giảng viên (có đối chiếu thẻ sinh viên) để điểm danh bằng khuôn mặt.',
  faceUpdatedAt: 'Cập nhật',

  classesTitle: 'Chuyên cần theo lớp',
  classesHint: 'Chỉ tính các buổi giảng viên đã xác nhận.',
  code: 'Mã lớp',
  name: 'Học phần',
  sessions: 'Buổi đã xác nhận',
  present: 'Có mặt',
  absent: 'Vắng',
  classesEmpty: 'Bạn chưa thuộc lớp học phần nào.',

  recentTitle: 'Buổi gần đây',
  recentEmpty: 'Chưa có buổi nào đã kết thúc.',
  viewAll: 'Xem toàn bộ lịch sử',

  errorTitle: 'Không tải được dữ liệu',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** S-41 — Lich su diem danh (UC-16). */
export const HISTORY_LABEL = {
  pageTitle: 'Lịch sử điểm danh',
  pageDescription: 'Các buổi đã kết thúc của bạn, mới nhất trước',
  classFilter: 'Lớp học phần',
  allClasses: 'Tất cả lớp',
  date: 'Buổi',
  classSection: 'Lớp',
  status: 'Trạng thái',
  source: 'Nguồn',
  notRecorded: 'Chưa ghi nhận',
  view: 'Chi tiết',
  empty: 'Chưa có buổi nào đã kết thúc.',
  emptyFiltered: 'Lớp này chưa có buổi nào đã kết thúc.',
} as const;

/** S-42 — Chi tiet mot buoi cua Sinh vien. */
export const SESSION_DETAIL_LABEL = {
  back: 'Lịch sử điểm danh',
  title: (code: string) => `Buổi học · ${code}`,
  openedAt: 'Mở lúc',

  resultTitle: 'Kết quả của bạn',
  status: 'Trạng thái',
  source: 'Nguồn',
  manualReason: 'Nguyên nhân thủ công',
  recordedAt: 'Ghi nhận lúc',
  notRecorded: 'Chưa ghi nhận',
  corrected: 'Kết quả này đã được giảng viên điều chỉnh sau khi xác nhận buổi.',

  errorTitle: 'Không tải được buổi học',
} as const;
