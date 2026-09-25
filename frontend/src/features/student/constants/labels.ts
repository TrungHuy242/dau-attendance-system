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
  classesHint:
    'Chỉ tính các buổi giảng viên đã xác nhận. Vắng có phép vẫn tính vào tổng tiết vắng (BR-10). Hệ thống chỉ cảnh báo, không kết luận điều kiện dự thi (BR-09).',
  code: 'Mã lớp',
  name: 'Học phần',
  sessions: 'Buổi đã xác nhận',
  absent: 'Tiết vắng',
  excused: (n: number) => `trong đó ${n} có phép`,
  percent: 'Tỷ lệ vắng',
  threshold: (t: number) => `ngưỡng ${t}%`,
  level: 'Cảnh báo',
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
  periods: 'Số tiết',
  status: 'Trạng thái',
  source: 'Nguồn',
  absentPeriods: 'Tiết vắng',
  pending: 'Chờ giảng viên xác nhận',
  excused: 'có phép',
  notRecorded: 'Chưa ghi nhận',
  view: 'Chi tiết',
  empty: 'Chưa có buổi nào đã kết thúc.',
  emptyFiltered: 'Lớp này chưa có buổi nào đã kết thúc.',
  pendingHint: 'Số tiết vắng chỉ có sau khi giảng viên xác nhận buổi (BR-08).',
} as const;

/** S-42 — Chi tiet mot buoi cua Sinh vien. */
export const SESSION_DETAIL_LABEL = {
  back: 'Lịch sử điểm danh',
  title: (code: string) => `Buổi học · ${code}`,
  openedAt: 'Mở lúc',
  periods: 'Số tiết',

  resultTitle: 'Kết quả của bạn',
  status: 'Trạng thái',
  source: 'Nguồn',
  manualReason: 'Nguyên nhân thủ công',
  recordedAt: 'Ghi nhận lúc',
  absentPeriods: 'Số tiết vắng',
  pending: 'Chờ giảng viên xác nhận buổi',
  excused: 'Có phép',
  excusedYes: 'Có',
  excusedNo: 'Không',
  notRecorded: 'Chưa ghi nhận',
  corrected: 'Kết quả này đã được giảng viên điều chỉnh sau khi xác nhận buổi.',

  presenceTitle: 'Thời lượng có mặt (ước tính)',
  presenceValue: (phut: number) => `~${phut} phút`,
  presenceCorrected: (n: number) => `${n} sự kiện ra/vào đã được giảng viên hiệu chỉnh`,
  presenceNone: 'Hệ thống không ghi nhận sự kiện ra/vào nào của bạn trong buổi này.',
  presenceHint: 'Chỉ là ước tính từ camera cửa, không tự quy đổi thành số tiết vắng (BR-24).',
  noTracking: 'Buổi này không bật theo dõi ra/vào.',

  errorTitle: 'Không tải được buổi học',
} as const;
