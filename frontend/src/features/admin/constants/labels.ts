/** Chuoi tieng Viet cua khoi Quan tri. Khong lam da ngon ngu (CLAUDE.md muc 4). */

export const CLASS_SECTION_ADMIN_LABEL = {
  pageTitle: 'Lớp học phần',
  pageDescription: 'Danh sách lớp học phần của toàn trường',

  code: 'Mã lớp',
  name: 'Tên học phần',
  credits: 'Tín chỉ',
  studentCount: 'Sĩ số',
  totalPeriods: 'Tổng tiết',
  threshold: 'Ngưỡng vắng',
  lecturer: 'Giảng viên',

  create: 'Thêm lớp học phần',
  edit: 'Sửa',
  searchPlaceholder: 'Tìm theo mã lớp, tên học phần hoặc giảng viên',

  noLecturer: 'Chưa phân công',
  noStudent: 'Chưa có sinh viên',

  modalCreateTitle: 'Thêm lớp học phần',
  modalEditTitle: 'Sửa lớp học phần',

  /**
   * BR-09 mang nhan [XM] — chua doi chieu quy che dao tao cua truong.
   * Cau nay phai o ngay canh o nhap de nguoi dat nguong biet minh dang dat mot
   * con so CHUA duoc van ban nao chot, khong phai mot quy dinh da co hieu luc.
   */
  thresholdHint: 'Tham số chờ đối chiếu quy chế đào tạo',
  thresholdExtra: 'Chỉ quản trị viên sửa được. Tính trên tổng số tiết của học phần.',

  editThreshold: 'Ngưỡng vắng',
  save: 'Lưu',
  thresholdModalTitle: 'Đổi ngưỡng vắng',
  /**
   * Noi ro HAU QUA chu khong chi noi "bat buoc nhap ly do". Nguoi doc can hieu
   * vi sao thao tac nay khac voi sua ten lop.
   */
  thresholdModalHint:
    'Ngưỡng vắng tính trên tổng số tiết vắng đã tích lũy. Đổi ngưỡng giữa học kỳ sẽ thay đổi ngược cảnh báo của mọi buổi đã qua, nên thao tác này bắt buộc nhập lý do và được ghi vào Audit Log.',
  thresholdUnchanged: 'Ngưỡng chưa thay đổi so với giá trị hiện tại.',
  thresholdReadonlyNote: 'Đổi ngưỡng vắng là thao tác riêng, bắt buộc lý do — dùng nút "Ngưỡng vắng" ở dòng tương ứng.',
  thresholdSuccess: 'Đã đổi ngưỡng vắng',

  createSuccess: 'Đã thêm lớp học phần',
  updateSuccess: 'Đã cập nhật lớp học phần',

  errorTitle: 'Không tải được danh sách lớp học phần',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
  empty: 'Chưa có lớp học phần nào trong hệ thống.',
  emptySearch: 'Không tìm thấy lớp học phần nào khớp với từ khóa.',
} as const;

export const ASSIGNMENT_LABEL = {
  pageTitle: 'Phân công giảng viên',
  pageDescription: 'Gán giảng viên phụ trách cho từng lớp học phần',

  assign: 'Phân công',
  reassign: 'Đổi giảng viên',
  unassign: 'Gỡ phân công',

  modalAssignTitle: 'Phân công giảng viên',
  modalUnassignTitle: 'Gỡ phân công giảng viên',

  lecturerLabel: 'Giảng viên',

  /** RBAC danh 📝 cho thao tac nay — ly do la bat buoc, khong phai tuy chon. */
  assignHint:
    'Thao tác này được ghi vào Audit Log. Ghi rõ lý do để người khác đọc lại hiểu được vì sao lớp đổi giảng viên.',
  unassignHint:
    'Gỡ phân công khiến giảng viên không còn mở được buổi điểm danh cho lớp này. Thao tác được ghi vào Audit Log.',

  assignSuccess: 'Đã cập nhật phân công',
  noLecturerAvailable: 'Chưa có tài khoản giảng viên nào trong hệ thống.',

  errorTitle: 'Không tải được danh sách lớp học phần',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
  empty: 'Chưa có lớp học phần nào để phân công.',
} as const;

export const USER_ADMIN_LABEL = {
  pageTitle: 'Quản lý tài khoản',
  pageDescription: 'Tài khoản quản trị viên, giảng viên và sinh viên',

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

export const IMPORT_LABEL = {
  pageTitle: 'Import sinh viên',
  pageDescription: 'Nhập danh sách sinh viên vào một lớp học phần từ file Excel',

  stepClass: 'Chọn lớp',
  stepFile: 'Chọn file',
  stepPreview: 'Xem trước',
  stepDone: 'Hoàn tất',

  classLabel: 'Lớp học phần đích',
  classPlaceholder: 'Chọn lớp học phần',

  downloadTemplate: 'Tải file mẫu',
  templateHint: 'File mẫu có sẵn 4 cột đúng thứ tự. Giữ nguyên dòng tiêu đề.',

  pickFile: 'Chọn file Excel',
  fileHint: 'Chỉ nhận .xlsx, tối đa 500 dòng và 2 MB.',
  fileWrongType: 'Chỉ nhận file .xlsx',
  fileTooBig: 'File vượt quá 2 MB',

  /**
   * Cau nay phai o NGAY TREN bang xem truoc (STEP6 muc 5). Nguoi dung can biet
   * import khong dong bo hai chieu truoc khi bam xac nhan, khong phai sau.
   */
  /**
   * Noi ro mat khau ban dau NGAY TREN man hinh xem truoc. Nguoi bam nhap la
   * nguoi phai phat mat khau cho sinh vien — ho can biet truoc, khong phai
   * doan sau.
   */
  initialPasswordNote:
    'Tài khoản mới dùng MSSV làm mật khẩu ban đầu và bắt buộc đổi ở lần đăng nhập đầu tiên.',

  addOnlyNote:
    'Import chỉ THÊM sinh viên vào lớp. Sinh viên đang có trong lớp mà không xuất hiện trong file sẽ được giữ nguyên, không bị xóa.',

  colRow: 'Dòng',
  colKind: 'Phân loại',
  colStudentCode: 'MSSV',
  colFullName: 'Họ và tên',
  colEmail: 'Email',
  colNote: 'Ghi chú',

  nameMismatch: 'Họ tên trong file khác dữ liệu đang lưu',
  nameMismatchDetail: (dangLuu: string) => `Đang lưu: ${dangLuu}. Thông tin cũ sẽ không bị ghi đè.`,

  summaryNew: 'Mới',
  summaryExisting: 'Đã có',
  summaryError: 'Lỗi',
  summaryTotal: 'Tổng dòng',

  /** STEP6 muc 4 — khong nhap mot phan. */
  blockedByErrors:
    'File còn dòng lỗi nên chưa nhập được. Hệ thống không nhập một phần: nhập một nửa rồi sửa file nhập lại là cách nhanh nhất sinh dữ liệu trùng. Hãy sửa file rồi tải lại.',

  confirm: 'Xác nhận nhập',
  back: 'Chọn file khác',
  startOver: 'Nhập lớp khác',

  expiresIn: (phut: number) => `Bản xem trước còn hiệu lực ${phut} phút`,
  expired: 'Bản xem trước đã hết hạn. Vui lòng tải lại file.',

  doneTitle: 'Đã nhập xong',
  doneDetail: (moi: number, daCo: number, taiKhoan: number, siSo: number) =>
    `Tạo mới ${moi} sinh viên, thêm ${daCo} sinh viên đã có vào lớp, tạo ${taiKhoan} tài khoản đăng nhập. Sĩ số lớp hiện tại: ${siSo}.`,

  previewFailed: 'Không đọc được file.',
  commitFailed: 'Không nhập được danh sách.',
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
  ABSENCE_THRESHOLD_UPDATE: 'Đổi ngưỡng vắng',
  LECTURER_ASSIGN: 'Phân công giảng viên',
  STUDENT_IMPORT: 'Import sinh viên',
  FACE_PROFILE_CONFIRM: 'Xác nhận hồ sơ khuôn mặt',
  FACE_PROFILE_DISABLE: 'Vô hiệu hóa hồ sơ khuôn mặt',
  FACE_PROFILE_DELETE: 'Xóa dữ liệu khuôn mặt',
  FACE_PROFILE_REPLACE: 'Đăng ký lại khuôn mặt',
  SESSION_OPEN: 'Mở buổi điểm danh',
  SESSION_CLOSE: 'Đóng buổi điểm danh',
  SESSION_CONFIRM: 'Xác nhận buổi điểm danh',
  ATTENDANCE_MANUAL: 'Điểm danh thủ công',
  ATTENDANCE_UPDATE: 'Sửa kết quả điểm danh',
  PRESENCE_EVENT_UPDATE: 'Sửa sự kiện ra/vào',
  PRESENCE_TRACKING_ENABLE: 'Bật theo dõi ra/vào',
};

export const TARGET_TYPE_LABEL: Record<string, string> = {
  User: 'Tài khoản',
  ClassSection: 'Lớp học phần',
  FaceProfile: 'Hồ sơ khuôn mặt',
  Session: 'Buổi điểm danh',
  AttendanceRecord: 'Bản ghi điểm danh',
  PresenceEvent: 'Sự kiện ra/vào',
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
  overThreshold: 'Sinh viên vượt ngưỡng vắng',
  manualRate: 'Tỷ lệ điểm danh thủ công',

  faceProfileSub: (soActive: number, tong: number) => `${soActive} trên ${tong} sinh viên`,
  openSessionSub: 'Mỗi lớp tối đa một buổi mở cùng lúc',
  overThresholdSub: 'Hệ thống chỉ cảnh báo, không kết luận điều kiện dự thi',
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
