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
