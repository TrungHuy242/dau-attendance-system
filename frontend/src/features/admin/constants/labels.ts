/** Chuoi tieng Viet cua khoi Quan tri. Khong lam da ngon ngu (CLAUDE.md muc 4). */

/** MH-12 — Tat ca su kien. Admin chi xem va doi nguoi quan ly (BR-05). */
export const EVENT_ADMIN_LABEL = {
  pageTitle: 'Tất cả sự kiện',

  code: 'Mã',
  name: 'Sự kiện',
  time: 'Thời gian',
  status: 'Trạng thái',
  organizer: 'Người quản lý',
  registered: 'Đăng ký',
  session: 'Phiên check-in',
  noSession: 'Chưa mở',
  unlimited: 'không giới hạn',
  searchPlaceholder: 'Tìm theo mã, tên sự kiện, người quản lý hoặc địa điểm',

  changeOrganizer: 'Đổi người quản lý',
  changeShort: 'Đổi',
  changeTitle: (code: string) => `Đổi người quản lý · ${code}`,
  newOrganizer: 'Người quản lý mới',
  newOrganizerPlaceholder: 'Chọn người quản lý sự kiện',
  currentOrganizer: (ten: string) => `Hiện tại: ${ten}`,
  /** BR-09 — khoa kem ly do bang chu. */
  lockedEnded: 'Sự kiện đã kết thúc',
  lockedOpen: 'Phiên đang mở — đóng phiên trước',
  changed: 'Đã đổi người quản lý',

  errorTitle: 'Không tải được danh sách sự kiện',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
  empty: 'Chưa có sự kiện nào trong hệ thống.',
  emptySearch: 'Không tìm thấy sự kiện nào khớp với từ khóa.',
} as const;

export const USER_ADMIN_LABEL = {
  pageTitle: 'Quản lý tài khoản',

  fullName: 'Họ tên',
  email: 'Email',
  organization: 'Đơn vị',
  /** BR-45, BR-47 — MSSV la ten dang nhap cua sinh vien; can bo bo trong, dang nhap bang email. */
  fullNamePlaceholder: 'Nguyễn Văn A',
  emailPlaceholder: 'email của giảng viên, cán bộ',
  emailAuto: 'Tự sinh từ tên cuối và MSSV.',
  emailPending: 'Nhập họ tên và MSSV để xem email',
  accountKind: 'Loại tài khoản',
  studentCode: 'MSSV',
  studentCodeHint: 'MSSV là tên đăng nhập và mật khẩu ban đầu.',
  studentCodePlaceholder: '10 chữ số',
  createdWithStudentCode: (mssv: string) => `Đã tạo tài khoản — mật khẩu ban đầu là MSSV ${mssv}, đổi ở lần đăng nhập đầu`,
  importButton: 'Nhập danh sách',
  /** MH-11 — cap / thu quyen Nguoi quan ly su kien (BR-01), bat buoc ly do. */
  grantOrganizer: 'Cấp quyền quản lý',
  revokeOrganizer: 'Thu quyền quản lý',
  modalGrantTitle: (ten: string) => `Cấp quyền người quản lý sự kiện · ${ten}`,
  modalRevokeTitle: (ten: string) => `Thu quyền người quản lý sự kiện · ${ten}`,
  revokeHint: 'Chỉ thu được khi người này không còn quản lý sự kiện nào chưa kết thúc. Lý do được ghi vào nhật ký.',
  organizerChanged: 'Đã cập nhật quyền người quản lý',
  adminNoRole: 'Tài khoản quản trị viên không kiêm vai trò khác',
  organizationPlaceholder: 'Khoa Kiến trúc, Phòng Đào tạo…',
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
  rowActions: (ten: string) => `Thao tác với tài khoản ${ten}`,
  searchPlaceholder: 'Tìm theo họ tên, email hoặc MSSV',
  allRoles: 'Tất cả vai trò',
  onlyMustChange: 'Chưa đổi mật khẩu lần đầu',

  roleCreateHint: 'Cần người quản lý sự kiện: tạo tài khoản Sinh viên hoặc Giảng viên, cán bộ, rồi bấm "Cấp quyền quản lý".',
  modalCreateTitle: 'Thêm tài khoản',
  modalLockTitle: 'Khóa tài khoản',
  modalUnlockTitle: 'Mở khóa tài khoản',
  modalResetTitle: 'Cấp lại mật khẩu',

  resetHint:
    'Sinh viên: mật khẩu về MSSV. Tài khoản không có MSSV: mật khẩu tạm ngẫu nhiên. Người dùng bị đăng xuất khỏi mọi thiết bị và phải đổi mật khẩu ở lần đăng nhập kế tiếp. Thao tác được ghi vào Nhật ký thao tác.',
  resetToStudentCode: (mssv: string) => `Đã cấp lại — mật khẩu về MSSV ${mssv}, đổi ở lần đăng nhập kế tiếp.`,

  tempPasswordTitle: 'Mật khẩu tạm',
  tempPasswordWarn:
    'Mật khẩu này chỉ hiện một lần. Đóng cửa sổ là không xem lại được — hãy sao chép và chuyển cho người dùng ngay bây giờ.',
  tempPasswordFor: 'Cấp cho tài khoản',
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

/** MH-11 — loai tai khoan khi them moi. Khong luu xuong CSDL: chi quyet dinh o nhap nao hien va vai tro gui di. */
export const ACCOUNT_KIND = { STUDENT: 'STUDENT', STAFF: 'STAFF', ADMIN: 'ADMIN' } as const;
export type AccountKind = (typeof ACCOUNT_KIND)[keyof typeof ACCOUNT_KIND];
export const ACCOUNT_KIND_LABEL: Record<AccountKind, string> = {
  STUDENT: 'Sinh viên',
  STAFF: 'Giảng viên, cán bộ',
  ADMIN: 'Quản trị viên',
};

/** MH-11 — Nhap danh sach sinh vien tu CSV (BR-48, docs/06). */
export const IMPORT_LABEL = {
  title: 'Nhập danh sách sinh viên',
  pick: 'Chọn file CSV',
  pickHint: 'Cột: Họ tên, Đơn vị, MSSV — đủ cả 3 cột. Email tự sinh. Tối đa 200 dòng.',
  template: 'Tải file mẫu',
  templateName: 'mau-nhap-tai-khoan.csv',
  another: 'Chọn file khác',
  summary: (n: number, loi: number) => (loi ? `${n} dòng · ${loi} dòng lỗi` : `${n} dòng hợp lệ`),
  fixFile: 'Sửa các dòng lỗi trong file rồi chọn lại. Chưa tạo tài khoản nào.',
  passwordNote: 'Sinh viên đăng nhập bằng MSSV, mật khẩu ban đầu là MSSV và phải đổi ở lần đăng nhập đầu.',
  reason: 'Lý do',
  reasonPlaceholder: 'Ví dụ: Phòng đào tạo cấp tài khoản khóa 2022',
  reasonError: 'Nhập lý do, tối thiểu 5 ký tự',
  submit: (n: number) => `Tạo ${n} tài khoản`,
  working: 'Đang tạo tài khoản — có thể mất vài chục giây với danh sách dài.',
  doneTitle: (n: number) => `Đã tạo ${n} tài khoản`,
  skipped: (n: number) => `Bỏ qua ${n} dòng vì MSSV đã có tài khoản:`,
  close: 'Đóng',
  colRow: 'Dòng',
  colError: 'Lỗi',
  rowOk: 'Hợp lệ',
  readFailed: 'Không đọc được file. Lưu file dạng CSV UTF-8 rồi thử lại.',
  errEmptyFile: 'File không có dòng dữ liệu nào.',
  errHeader: 'Dòng đầu phải là tiêu đề: Họ tên, Đơn vị, MSSV.',
  errTooMany: (n: number, max: number) => `File có ${n} dòng — tối đa ${max} dòng một lần, hãy chia nhỏ.`,
  errName: 'Thiếu họ tên',
  errOrg: 'Thiếu đơn vị',
  errMssvFormat: 'MSSV gồm 10 chữ số',
  errMssvMissing: 'Thiếu MSSV',
  errDupMssv: (d: number) => `Trùng MSSV với dòng ${d}`,
} as const;

export const FACE_PROFILE_ADMIN_LABEL = {
  pageTitle: 'Hồ sơ khuôn mặt',

  fullName: 'Họ tên',
  organization: 'Đơn vị',
  email: 'Email',
  status: 'Trạng thái',
  consent: 'Đã đồng ý',
  version: 'Phiên bản',
  updatedAt: 'Cập nhật',

  hasConsent: 'Đã đồng ý',
  noConsent: 'Chưa đồng ý',
  /** Ho so "Cho xac minh": ly do hien ngay duoi trang thai, chi tiet o the "Cho xac minh" (test tay 12/11/2026). */
  pendingReason: (lyDo: string) => `Lý do: ${lyDo}`,
  seeReview: 'Xem chi tiết',

  disable: 'Vô hiệu hóa',
  remove: 'Xóa dữ liệu',

  allStatuses: 'Tất cả trạng thái',
  searchPlaceholder: 'Tìm theo họ tên, email hoặc đơn vị',

  modalDisableTitle: 'Vô hiệu hóa hồ sơ khuôn mặt',
  modalDeleteTitle: 'Xóa dữ liệu khuôn mặt',

  disableHint:
    'Hồ sơ bị vô hiệu hóa sẽ không dùng để nhận diện nữa; người tham gia phải được check-in thủ công cho tới khi gửi khuôn mặt lại. Thao tác được ghi vào Nhật ký thao tác.',
  /** Xoa la khong dao nguoc duoc — cau chu phai noi that ro dieu do. */
  deleteHint:
    'Thao tác này xóa vĩnh viễn dữ liệu khuôn mặt của người này và KHÔNG khôi phục được. Trạng thái hồ sơ sẽ về "Chưa có hồ sơ" và họ phải gửi khuôn mặt lại từ đầu. Thao tác được ghi vào Nhật ký thao tác.',
  deleteConfirmLabel: 'Gõ lại email để xác nhận',
  deleteConfirmWrong: 'Email chưa khớp',

  disableSuccess: 'Đã vô hiệu hóa hồ sơ',
  deleteSuccess: 'Đã xóa dữ liệu khuôn mặt',


  errorTitle: 'Không tải được danh sách hồ sơ',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
  empty: 'Chưa có hồ sơ khuôn mặt nào.',
  emptyFilter: 'Không có hồ sơ nào khớp với bộ lọc.',
} as const;

/** Nhan tieng Viet cua tung hanh dong trong Nhat ky thao tac (Audit Log). */
export const AUDIT_ACTION_LABEL: Record<string, string> = {
  USER_CREATE: 'Tạo tài khoản',
  USER_UPDATE: 'Sửa tài khoản',
  USER_LOCK: 'Khóa tài khoản',
  USER_UNLOCK: 'Mở khóa tài khoản',
  USER_RESET_PASSWORD: 'Cấp lại mật khẩu',
  USER_GRANT_ORGANIZER: 'Cấp quyền người quản lý',
  USER_REVOKE_ORGANIZER: 'Thu quyền người quản lý',
  EVENT_CREATE: 'Tạo sự kiện',
  EVENT_UPDATE: 'Sửa sự kiện',
  EVENT_PUBLISH: 'Công bố sự kiện',
  EVENT_ORGANIZER_CHANGE: 'Đổi người quản lý sự kiện',
  EVENT_DELETE: 'Xóa bản nháp sự kiện',
  FACE_PROFILE_CONFIRM: 'Duyệt hồ sơ khuôn mặt',
  FACE_PROFILE_DISABLE: 'Vô hiệu hóa hồ sơ khuôn mặt',
  FACE_PROFILE_DELETE: 'Xóa dữ liệu khuôn mặt',
  FACE_PROFILE_REPLACE: 'Gửi lại khuôn mặt',
  FACE_PROFILE_SELF_DELETE: 'Người dùng tự xóa dữ liệu khuôn mặt',
  FACE_VERIFY_MATCH: 'Xác nhận đúng người tại sự kiện',
  FACE_VERIFY_MISMATCH: 'Xác nhận tại sự kiện: không đúng người',
  FACE_DUPLICATE_FLAG: 'Hồ sơ trùng khuôn mặt — chuyển về chờ xác minh',
  SESSION_OPEN: 'Mở phiên check-in',
  SESSION_CLOSE: 'Đóng phiên check-in',
  SESSION_CONFIRM: 'Xác nhận danh sách tham gia',
  SESSION_LIVENESS_CHANGE: 'Bật / tắt chống giả mạo một cửa',
  SESSION_CHECKOUT_CHANGE: 'Bật / tắt check-out của phiên',
  ATTENDANCE_MOVEMENT_MANUAL: 'Check-out / vào lại thủ công',
  STATION_CREATE: 'Tạo trạm camera điện thoại',
  STATION_REVOKE: 'Gỡ trạm camera điện thoại',
  ATTENDANCE_MANUAL: 'Check-in thủ công',
  ATTENDANCE_UPDATE: 'Sửa kết quả check-in',
  REPORT_EXPORT: 'Xuất danh sách tham gia',
  EVENT_MEMBER_ADD: 'Thêm thành viên ban tổ chức',
  EVENT_MEMBER_UPDATE: 'Đổi nhóm thành viên ban tổ chức',
  EVENT_MEMBER_REMOVE: 'Bỏ thành viên khỏi ban tổ chức',
  GIFT_GIVE: 'Phát quà tặng',
  GIFT_REVOKE: 'Thu hồi quà tặng',
  CONTACT_EXPORT: 'Xuất danh sách liên hệ',
  CONTACT_CONSENT_WITHDRAW: 'Gỡ đồng ý liên hệ',
};

export const TARGET_TYPE_LABEL: Record<string, string> = {
  User: 'Tài khoản',
  Event: 'Sự kiện',
  FaceProfile: 'Hồ sơ khuôn mặt',
  Session: 'Phiên check-in',
  AttendanceRecord: 'Kết quả check-in',
};

export const AUDIT_LABEL = {
  pageTitle: 'Nhật ký thao tác',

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

  noReason: 'Thao tác này không bắt buộc lý do',
  rowHint: 'Bấm vào một dòng để xem đầy đủ lý do và giá trị thay đổi.',
  detailTitle: 'Chi tiết thao tác',
  changeTitle: 'Giá trị thay đổi',
  changeField: 'Trường',
  changeOld: 'Giá trị cũ',
  changeNew: 'Giá trị mới',
  changeEmpty: 'Không tìm thấy lịch sử thay đổi cho bản ghi này.',
  changeBy: 'Người sửa',


  errorTitle: 'Không tải được nhật ký',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
  empty: 'Chưa có thao tác nào được ghi nhận.',
  emptyFilter: 'Không có thao tác nào khớp với bộ lọc.',
} as const;

export const OVERVIEW_LABEL = {
  pageTitle: 'Tổng quan',

  events: 'Sự kiện đã công bố',
  participants: 'Người tham gia',
  faceProfiles: 'Hồ sơ khuôn mặt hợp lệ',
  pendingReview: 'Hồ sơ chờ xác minh',
  openSessions: 'Phiên check-in đang mở',
  manualRate: 'Tỷ lệ check-in thủ công',

  eventSub: (sapToi: number) => `${sapToi} sự kiện sắp diễn ra`,
  faceProfileSub: (soActive: number, tong: number) => `${soActive} trên ${tong} người tham gia`,
  pendingReviewSub: 'Người quản lý xác nhận tại sự kiện',
  pendingReviewNone: 'Không có hồ sơ nào chờ xác minh',
  openSessionSub: 'Mỗi sự kiện một phiên',
  manualRateSub: (thuCong: number, tong: number) => `${thuCong} trên ${tong} lượt tham gia đã xác nhận`,


  generatedAt: 'Số liệu tính lúc',

  errorTitle: 'Không tải được số liệu tổng quan',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-13 — danh sach ho so "Cho xac minh" (UC-22, BR-26, BR-27) — CHI XEM. KHONG hien anh. */
export const FACE_VERIFY_LABEL = {
  tabProfiles: 'Hồ sơ khuôn mặt',
  tabPending: (n: number) => `Chờ xác minh (${n})`,
  guide: 'Người quản lý sự kiện xác nhận đúng người khi người này check-in lần đầu.',
  fullName: 'Họ tên · đơn vị',
  email: 'Email',
  reason: 'Lý do',
  submittedAt: 'Gửi lúc',
  matchedWith: (ten: string, email: string, phanTram: number) => `Trùng với ${ten} (${email}) · giống ${phanTram}%`,
  uploadDetail: 'Ảnh tải lên — không có thử thách chống giả mạo lúc gửi',
  guestDetail: 'Khách đăng ký qua link — người quản lý xác nhận đúng người khi check-in lần đầu',
  faceChangedDetail: 'Hồ sơ đang hợp lệ gửi lại khuôn mặt khác hẳn — người quản lý xác nhận đúng người khi check-in',
  disable: 'Vô hiệu hóa',
  disableTitle: (ten: string) => `Vô hiệu hóa hồ sơ khuôn mặt · ${ten}`,
  disableHint: 'Người này không check-in bằng camera được nữa và không tự gửi lại được. Lý do được ghi vào nhật ký.',
  disabled: 'Đã vô hiệu hóa hồ sơ',
  empty: 'Không có hồ sơ nào đang chờ xác minh.',
  errorTitle: 'Không tải được danh sách chờ xác minh',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;
