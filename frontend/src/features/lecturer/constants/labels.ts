/** Chuoi tieng Viet cua khoi Giang vien. Khong lam da ngon ngu (CLAUDE.md muc 4). */

export const CLASS_SECTION_LABEL = {
  pageTitle: 'Lớp phụ trách',
  pageDescription: 'Các lớp học phần bạn được phân công trong học kỳ này',
  /**
   * Dong phu khi da co du lieu. Ham chu khong phai chuoi, vi con so o giua
   * phai duoc boc bang font mono (CLAUDE.md muc 11).
   */
  countPrefix: 'Bạn đang phụ trách',
  countSuffix: 'lớp học phần trong học kỳ này',

  code: 'Mã lớp',
  name: 'Tên học phần',
  credits: 'Tín chỉ',
  studentCount: 'Sĩ số',
  totalPeriods: 'Tổng tiết',
  absenceThreshold: 'Ngưỡng vắng',
  actions: '',

  detail: 'Xem chi tiết',
  noStudent: 'Chưa có sinh viên',

  /** Trang thai rong: giang vien chua duoc phan cong lop nao. */
  empty: 'Bạn chưa được phân công lớp học phần nào trong học kỳ này.',
  emptyHint: 'Liên hệ quản trị viên của khoa nếu bạn cho rằng đây là nhầm lẫn.',

  errorTitle: 'Không tải được danh sách lớp',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',

  /**
   * BR-09 — he thong CHI CANH BAO, khong tu ket luan cam thi (Phu luc A.1).
   * Cau chu phai noi ro "canh bao" de GV khong hieu nham la ket luan cua he thong.
   */
  thresholdHint:
    'Ngưỡng vắng là mức cảnh báo, tính trên tổng số tiết của học phần. Hệ thống chỉ cảnh báo, không tự kết luận điều kiện dự thi.',
} as const;
