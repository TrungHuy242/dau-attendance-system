/** Chuoi tieng Viet cua khoi Quan tri. Khong lam da ngon ngu (CLAUDE.md muc 4). */

export const CLASS_SECTION_ADMIN_LABEL = {
  pageTitle: 'Lớp học phần',
  pageDescription: 'Danh sách lớp học phần của toàn trường',

  code: 'Mã lớp',
  name: 'Tên học phần',
  credits: 'Tín chỉ',
  studentCount: 'Sĩ số',
  lecturer: 'Giảng viên',

  create: 'Thêm lớp học phần',
  edit: 'Sửa',
  searchPlaceholder: 'Tìm theo mã lớp, tên học phần hoặc giảng viên',

  noLecturer: 'Chưa phân công',
  noStudent: 'Chưa có sinh viên',

  modalCreateTitle: 'Thêm lớp học phần',
  modalEditTitle: 'Sửa lớp học phần',

  createSuccess: 'Đã thêm lớp học phần',
  updateSuccess: 'Đã cập nhật lớp học phần',

  errorTitle: 'Không tải được danh sách lớp học phần',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
  empty: 'Chưa có lớp học phần nào trong hệ thống.',
  emptySearch: 'Không tìm thấy lớp học phần nào khớp với từ khóa.',
} as const;

export const USER_ADMIN_LABEL = {
  pageTitle: 'Quản lý tài khoản',
  pageDescription: 'Tài khoản quản trị viên, người quản lý sự kiện và người tham gia',

  fullName: 'Họ tên',
  email: 'Email',
  role: 'Vai trò',
  status: 'Trạng thái',
  createdAt: 'Ngày tạo',

  active: 'Đang hoạt động',
  locked: 'Đã khóa',
  tempPassword: 'Mật khẩu tạm',

  create: 'Thêm tài khoản',
  lock: 'Khóa',
  unlock: 'Mở khóa',
  reset: 'Cấp lại mật khẩu',
  searchPlaceholder: 'Tìm theo họ tên hoặc email',
  allRoles: 'Tất cả vai trò',
  onlyMustChange: 'Chưa đổi mật khẩu lần đầu',

  modalCreateTitle: 'Thêm tài khoản',
  modalLockTitle: 'Khóa tài khoản',
  modalUnlockTitle: 'Mở khóa tài khoản',
  modalResetTitle: 'Cấp lại mật khẩu',

  /** RBAC 4.1 danh 📝 cho ca ba thao tac — ly do la bat buoc. */
  createHint: 'Tài khoản mới được ghi vào Audit Log. Ghi rõ vì sao cần tạo tài khoản này.',
  lockHint:
    'Tài khoản bị khóa không đăng nhập được nữa. Giảng viên đang phụ trách lớp sẽ không mở được buổi điểm danh. Thao tác được ghi vào Audit Log.',
  unlockHint: 'Mở khóa cho phép tài khoản đăng nhập trở lại. Thao tác được ghi vào Audit Log.',
  resetHint:
    'Cấp lại mật khẩu sẽ đăng xuất người dùng khỏi mọi thiết bị đang đăng nhập, và bắt họ đổi mật khẩu ở lần đăng nhập kế tiếp. Thao tác được ghi vào Audit Log.',

  tempPasswordTitle: 'Mật khẩu tạm',
  tempPasswordWarn:
    'Mật khẩu này chỉ hiện một lần. Đóng cửa sổ là không xem lại được — hãy sao chép và chuyển cho người dùng ngay bây giờ.',
  tempPasswordFor: 'Cấp cho tài khoản',
  tempPasswordNote:
    'Người dùng sẽ bị bắt đổi mật khẩu ngay khi đăng nhập, và chưa vào được màn hình nào khác cho tới khi đổi xong.',
  tempPasswordDone: 'Tôi đã sao chép',
  copy: 'Sao chép',
  copied: 'Đã sao chép',

  cannotSelfLock: 'Không tự khóa tài khoản của chính mình.',
  cannotSelfReset: 'Không cấp lại mật khẩu cho chính mình — hãy dùng màn hình Đổi mật khẩu.',
  selfBadge: 'Bạn',

  createSuccess: 'Đã tạo tài khoản',
  lockSuccess: 'Đã cập nhật trạng thái tài khoản',

  errorTitle: 'Không tải được danh sách tài khoản',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
  empty: 'Chưa có tài khoản nào trong hệ thống.',
  emptySearch: 'Không tìm thấy tài khoản nào khớp với bộ lọc.',
} as const;

export const FACE_PROFILE_ADMIN_LABEL = {
  pageTitle: 'Hồ sơ khuôn mặt',
  pageDescription: 'Trạng thái hồ sơ khuôn mặt của sinh viên',

  studentCode: 'MSSV',
  fullName: 'Họ tên',
  status: 'Trạng thái',
  consent: 'Đã đồng ý',
  version: 'Phiên bản',
  verifiedBy: 'Người xác nhận',
  updatedAt: 'Cập nhật',

  hasConsent: 'Đã đồng ý',
  noConsent: 'Chưa đồng ý',
  notVerified: 'Chưa xác nhận',

  disable: 'Vô hiệu hóa',
  remove: 'Xóa dữ liệu',

  allClasses: 'Tất cả lớp học phần',
  allStatuses: 'Tất cả trạng thái',
  searchPlaceholder: 'Tìm theo MSSV hoặc họ tên',

  modalDisableTitle: 'Vô hiệu hóa hồ sơ khuôn mặt',
  modalDeleteTitle: 'Xóa dữ liệu khuôn mặt',

  disableHint:
    'Hồ sơ bị vô hiệu hóa sẽ không dùng để nhận diện nữa; sinh viên phải điểm danh thủ công cho tới khi đăng ký lại. Thao tác được ghi vào Audit Log.',
  /** Xoa la khong dao nguoc duoc — cau chu phai noi that ro dieu do. */
  deleteHint:
    'Thao tác này xóa vĩnh viễn dữ liệu khuôn mặt của sinh viên và KHÔNG khôi phục được. Trạng thái hồ sơ sẽ về "Chưa đăng ký" và sinh viên phải đăng ký lại từ đầu. Thao tác được ghi vào Audit Log.',
  deleteConfirmLabel: 'Gõ lại MSSV để xác nhận',
  deleteConfirmWrong: 'MSSV chưa khớp',

  disableSuccess: 'Đã vô hiệu hóa hồ sơ',
  deleteSuccess: 'Đã xóa dữ liệu khuôn mặt',

  /**
   * BR-13 / file 01 muc 4.2 — man hinh nay CHI hien trang thai. Cau nay de o
   * cuoi trang de nguoi doc biet day la thiet ke co chu dich, khong phai thieu sot.
   */
  noImageNote:
    'Màn hình này chỉ hiển thị trạng thái. Hệ thống không cho xem, tải hay xuất ảnh khuôn mặt và vector đặc trưng — kể cả với quản trị viên.',

  errorTitle: 'Không tải được danh sách hồ sơ',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
  empty: 'Chưa có hồ sơ khuôn mặt nào.',
  emptyFilter: 'Không có hồ sơ nào khớp với bộ lọc.',
} as const;

/** Nhan tieng Viet cua tung hanh dong trong Audit Log. */
export const AUDIT_ACTION_LABEL: Record<string, string> = {
  USER_CREATE: 'Tạo tài khoản',
  USER_UPDATE: 'Sửa tài khoản',
  USER_LOCK: 'Khóa tài khoản',
  USER_UNLOCK: 'Mở khóa tài khoản',
  USER_RESET_PASSWORD: 'Cấp lại mật khẩu',
  CLASS_SECTION_CREATE: 'Tạo lớp học phần',
  CLASS_SECTION_UPDATE: 'Sửa lớp học phần',
  FACE_PROFILE_CONFIRM: 'Xác nhận hồ sơ khuôn mặt',
  FACE_PROFILE_DISABLE: 'Vô hiệu hóa hồ sơ khuôn mặt',
  FACE_PROFILE_DELETE: 'Xóa dữ liệu khuôn mặt',
  FACE_PROFILE_REPLACE: 'Đăng ký lại khuôn mặt',
  SESSION_OPEN: 'Mở buổi điểm danh',
  SESSION_CLOSE: 'Đóng buổi điểm danh',
  SESSION_CONFIRM: 'Xác nhận buổi điểm danh',
  ATTENDANCE_MANUAL: 'Điểm danh thủ công',
  ATTENDANCE_UPDATE: 'Sửa kết quả điểm danh',
};

export const TARGET_TYPE_LABEL: Record<string, string> = {
  User: 'Tài khoản',
  ClassSection: 'Lớp học phần',
  FaceProfile: 'Hồ sơ khuôn mặt',
  Session: 'Buổi điểm danh',
  AttendanceRecord: 'Bản ghi điểm danh',
};

export const AUDIT_LABEL = {
  pageTitle: 'Audit Log',
  pageDescription: 'Nhật ký thao tác của toàn hệ thống',

  time: 'Thời gian',
  actor: 'Người thao tác',
  action: 'Hành động',
  target: 'Đối tượng',
  reason: 'Lý do',

  allRoles: 'Tất cả vai trò',
  allActions: 'Tất cả hành động',
  allTargets: 'Tất cả đối tượng',
  dateRange: 'Khoảng thời gian',
  searchPlaceholder: 'Tìm theo người thao tác, đối tượng hoặc lý do',

  noReason: 'Không bắt buộc lý do',
  detailTitle: 'Chi tiết thao tác',
  changeTitle: 'Giá trị thay đổi',
  changeField: 'Trường',
  changeOld: 'Giá trị cũ',
  changeNew: 'Giá trị mới',
  changeEmpty: 'Không tìm thấy lịch sử thay đổi cho bản ghi này.',
  changeBy: 'Người sửa',

  /**
   * File 01 muc 4.4 — Audit Log CHI DOC. Cau nay de o cuoi trang de nguoi doc
   * biet viec khong co nut sua/xoa la rang buoc, khong phai tinh nang con thieu.
   */
  readOnlyNote:
    'Nhật ký chỉ đọc. Hệ thống không cho sửa, xóa hay xuất file nhật ký — kể cả với quản trị viên. Dữ liệu chỉ được ghi thêm, không bao giờ bị thay đổi.',

  errorTitle: 'Không tải được nhật ký',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
  empty: 'Chưa có thao tác nào được ghi nhận.',
  emptyFilter: 'Không có thao tác nào khớp với bộ lọc.',
} as const;

export const OVERVIEW_LABEL = {
  pageTitle: 'Tổng quan',
  pageDescription: 'Số liệu tổng hợp của toàn trường',

  classSections: 'Lớp học phần',
  students: 'Sinh viên',
  faceProfiles: 'Hồ sơ khuôn mặt hợp lệ',
  openSessions: 'Buổi đang mở',
  manualRate: 'Tỷ lệ điểm danh thủ công',

  faceProfileSub: (soActive: number, tong: number) => `${soActive} trên ${tong} sinh viên`,
  openSessionSub: 'Mỗi lớp tối đa một buổi mở cùng lúc',
  manualRateSub: (thuCong: number, tong: number) =>
    `${thuCong} trên ${tong} lượt (sinh viên, buổi) đã xác nhận`,

  /** NFR-01 — 20% la tin hieu can phan tich, khong phai nguong that bai. */
  manualRateNote:
    'NFR-01: tỷ lệ thủ công trên 20% là tín hiệu cần phân tích nguyên nhân, không phải kết luận hệ thống hỏng.',

  generatedAt: 'Số liệu tính lúc',
  goDetail: 'Xem chi tiết',

  errorTitle: 'Không tải được số liệu tổng quan',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;
