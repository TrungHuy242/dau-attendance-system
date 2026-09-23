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

/** S-21 — Chi tiet lop hoc phan. */
export const CLASS_DETAIL_LABEL = {
  back: 'Lớp phụ trách',

  credits: 'Tín chỉ',
  studentCount: 'Sĩ số',
  totalPeriods: 'Tổng tiết',
  absenceThreshold: 'Ngưỡng vắng',

  /** Buoi dang mo — dai bang tren dau trang. */
  openBannerTitle: 'Lớp đang có một buổi điểm danh mở',
  openBannerDesc: (openedAt: string, periods: number) =>
    `Mở lúc ${openedAt} · ${periods} tiết. Buổi này chưa đóng nên chưa thể mở buổi mới (BR-02).`,
  goRecognition: 'Vào phiên nhận diện',
  openSession: 'Mở buổi điểm danh',

  tabStudents: 'Sinh viên & hồ sơ khuôn mặt',
  tabSessions: 'Buổi điểm danh',

  // --- Tab sinh vien ---
  studentCode: 'MSSV',
  fullName: 'Họ và tên',
  email: 'Email',
  faceStatus: 'Hồ sơ khuôn mặt',
  faceUpdatedAt: 'Cập nhật',
  verifiedBy: 'Người xác nhận',
  notEnrolledYet: 'Chưa đăng ký',
  studentsEmpty: 'Lớp chưa có sinh viên nào.',
  studentsEmptyHint: 'Danh sách sinh viên do quản trị viên nhập từ file Excel.',
  studentsError: 'Không tải được danh sách sinh viên',
  faceHint:
    'Màn hình này chỉ hiện TRẠNG THÁI hồ sơ. Không có ảnh, không có dữ liệu sinh trắc, không có nút tải ảnh lên (RBAC 4.2).',

  // --- Tab buoi diem danh ---
  openedAt: 'Mở lúc',
  periods: 'Số tiết',
  status: 'Trạng thái',
  present: 'Có mặt',
  absent: 'Vắng',
  byFace: 'Khuôn mặt',
  byManual: 'Thủ công',
  presenceTracking: 'Ra/vào',
  presenceOn: 'Bật',
  presenceOff: 'Tắt',
  lecturerName: 'Giảng viên mở buổi',
  sessionsEmpty: 'Lớp chưa có buổi điểm danh nào.',
  sessionsEmptyHint: 'Mở buổi đầu tiên để bắt đầu ghi nhận chuyên cần.',
  sessionsError: 'Không tải được lịch sử buổi điểm danh',

  notFoundTitle: 'Không tìm thấy lớp học phần',
  notFoundDesc:
    'Lớp này không nằm trong danh sách bạn được phân công, hoặc mã lớp trên đường dẫn không đúng.',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',

  /**
   * Ten GV mo buoi chup lai tai thoi diem mo, khong doc qua phan cong hien tai.
   * Cau nay de GV khong ngac nhien khi thay ten nguoi khac o buoi cu.
   */
  lecturerSnapshotHint:
    'Tên giảng viên là người đã mở buổi tại thời điểm đó, không đổi theo phân công hiện tại.',
} as const;

/** S-22 — Mo buoi diem danh. */
export const OPEN_SESSION_LABEL = {
  pageTitle: 'Mở buổi điểm danh',
  pageDescription: 'Tạo một buổi mới cho lớp bạn phụ trách',

  classSection: 'Lớp học phần',
  classSectionPlaceholder: 'Chọn lớp học phần',
  classSectionRequired: 'Chọn một lớp học phần',

  periods: 'Số tiết của buổi',
  periodsHint: 'Từ 3 đến 5 tiết. Số tiết vắng của sinh viên sẽ tính trong phạm vi này (BR-08).',

  presenceTracking: 'Theo dõi ra/vào',
  presenceTrackingHint:
    'Mặc định tắt (BR-25). Khi bật, hệ thống ghi thời điểm ra/vào để ƯỚC TÍNH thời lượng có mặt — không tự quy đổi thành số tiết vắng.',

  roomId: 'Phòng học',
  roomIdPlaceholder: 'Ví dụ: room-A305',
  roomIdHint: 'Phòng phải đã được cấu hình vạch ảo ở màn hình Cấu hình camera.',
  roomIdRequired: 'Chọn phòng học khi bật theo dõi ra/vào',

  submit: 'Mở buổi điểm danh',
  cancel: 'Hủy',
  /**
   * Duong quay lai o dau trang goi TEN NOI DEN, khong goi la "Huy".
   * Truoc do ca duong dan nay lan nut duoi form deu ghi "Huy" nhung di hai noi
   * khac nhau — cung mot chu, hai hanh vi, la mot cau do khong can thiet.
   */
  backToClass: 'Chi tiết lớp',
  backToList: 'Lớp phụ trách',

  successTitle: 'Đã mở buổi điểm danh',
  successDesc: 'Chuyển sang phiên nhận diện.',

  /**
   * Tieu de TRUNG TINH cho moi loi may chu tra ve khi mo buoi.
   *
   * Truoc day o day ghi cung "Lop nay dang co mot buoi chua dong" (BR-02). Nhung
   * endpoint con tu choi vi ly do khac — phong chua cau hinh vach ao (A.11) —
   * va khi do tieu de noi NGUOC lai noi dung ngay ben duoi no. Tieu de khong
   * duoc doan ly do; ly do la viec cua thong diep may chu.
   */
  submitErrorTitle: 'Không mở được buổi điểm danh',

  noClassTitle: 'Bạn chưa được phân công lớp nào',
  noClassDesc: 'Không có lớp học phần nào để mở buổi điểm danh.',
  errorTitle: 'Không tải được danh sách lớp',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;
