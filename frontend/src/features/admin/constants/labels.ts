/** Chuoi tieng Viet cua khoi Quan tri. Khong lam da ngon ngu (CLAUDE.md muc 4). */

/** MH-12 — Tat ca su kien. Admin chi xem va doi nguoi quan ly (BR-05). */
export const EVENT_ADMIN_LABEL = {
  pageTitle: 'Tất cả sự kiện',
  pageDescription: 'Mọi sự kiện trong hệ thống, kể cả bản nháp. Nội dung sự kiện do người quản lý sửa.',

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
  changeHint: 'Người quản lý mới nhận toàn quyền với sự kiện này. Lý do được ghi vào nhật ký.',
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
  pageDescription: 'Tài khoản quản trị viên, người quản lý sự kiện và người tham gia',

  fullName: 'Họ tên',
  email: 'Email',
  organization: 'Đơn vị',
  /** MH-11 — cap / thu quyen Nguoi quan ly su kien (BR-01), bat buoc ly do. */
  grantOrganizer: 'Cấp quyền quản lý',
  revokeOrganizer: 'Thu quyền quản lý',
  modalGrantTitle: (ten: string) => `Cấp quyền người quản lý sự kiện · ${ten}`,
  modalRevokeTitle: (ten: string) => `Thu quyền người quản lý sự kiện · ${ten}`,
  grantHint: 'Người này sẽ tạo và quản lý được sự kiện, vẫn giữ quyền tham gia. Lý do được ghi vào nhật ký.',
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
  searchPlaceholder: 'Tìm theo họ tên hoặc email',
  allRoles: 'Tất cả vai trò',
  onlyMustChange: 'Chưa đổi mật khẩu lần đầu',

  modalCreateTitle: 'Thêm tài khoản',
  modalLockTitle: 'Khóa tài khoản',
  modalUnlockTitle: 'Mở khóa tài khoản',
  modalResetTitle: 'Cấp lại mật khẩu',

  /** Ma tran phan quyen danh 📝 cho ca ba thao tac — ly do la bat buoc. */
  createHint: 'Tài khoản mới được ghi vào Audit Log. Ghi rõ vì sao cần tạo tài khoản này.',
  roleCreateHint: 'Cần người quản lý sự kiện: tạo tài khoản Người tham gia, rồi bấm "Cấp quyền quản lý".',
  lockHint:
    'Tài khoản bị khóa không đăng nhập được nữa. Người quản lý bị khóa không mở được phiên check-in cho sự kiện của mình. Thao tác được ghi vào Audit Log.',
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
  pageDescription: 'Trạng thái hồ sơ khuôn mặt của người tham gia',

  fullName: 'Họ tên',
  organization: 'Đơn vị',
  email: 'Email',
  status: 'Trạng thái',
  consent: 'Đã đồng ý',
  version: 'Phiên bản',
  updatedAt: 'Cập nhật',

  hasConsent: 'Đã đồng ý',
  noConsent: 'Chưa đồng ý',

  disable: 'Vô hiệu hóa',
  remove: 'Xóa dữ liệu',

  allStatuses: 'Tất cả trạng thái',
  searchPlaceholder: 'Tìm theo họ tên, email hoặc đơn vị',

  modalDisableTitle: 'Vô hiệu hóa hồ sơ khuôn mặt',
  modalDeleteTitle: 'Xóa dữ liệu khuôn mặt',

  disableHint:
    'Hồ sơ bị vô hiệu hóa sẽ không dùng để nhận diện nữa; người tham gia phải được check-in thủ công cho tới khi gửi khuôn mặt lại. Thao tác được ghi vào Audit Log.',
  /** Xoa la khong dao nguoc duoc — cau chu phai noi that ro dieu do. */
  deleteHint:
    'Thao tác này xóa vĩnh viễn dữ liệu khuôn mặt của người này và KHÔNG khôi phục được. Trạng thái hồ sơ sẽ về "Chưa có hồ sơ" và họ phải gửi khuôn mặt lại từ đầu. Thao tác được ghi vào Audit Log.',
  deleteConfirmLabel: 'Gõ lại email để xác nhận',
  deleteConfirmWrong: 'Email chưa khớp',

  disableSuccess: 'Đã vô hiệu hóa hồ sơ',
  deleteSuccess: 'Đã xóa dữ liệu khuôn mặt',

  /**
   * BR-27 — man hinh nay CHI hien trang thai. Cau nay de o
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
  USER_GRANT_ORGANIZER: 'Cấp quyền người quản lý',
  USER_REVOKE_ORGANIZER: 'Thu quyền người quản lý',
  EVENT_CREATE: 'Tạo sự kiện',
  EVENT_UPDATE: 'Sửa sự kiện',
  EVENT_PUBLISH: 'Công bố sự kiện',
  EVENT_ORGANIZER_CHANGE: 'Đổi người quản lý sự kiện',
  FACE_PROFILE_CONFIRM: 'Duyệt hồ sơ khuôn mặt',
  FACE_PROFILE_DISABLE: 'Vô hiệu hóa hồ sơ khuôn mặt',
  FACE_PROFILE_DELETE: 'Xóa dữ liệu khuôn mặt',
  FACE_PROFILE_REPLACE: 'Gửi lại khuôn mặt',
  FACE_PROFILE_SELF_DELETE: 'Người dùng tự xóa dữ liệu khuôn mặt',
  FACE_VERIFY_MATCH: 'Xác minh giấy tờ: khớp',
  FACE_VERIFY_MISMATCH: 'Xác minh giấy tờ: không khớp',
  SESSION_OPEN: 'Mở phiên check-in',
  SESSION_CLOSE: 'Đóng phiên check-in',
  SESSION_CONFIRM: 'Xác nhận danh sách tham gia',
  ATTENDANCE_MANUAL: 'Check-in thủ công',
  ATTENDANCE_UPDATE: 'Sửa kết quả check-in',
  REPORT_EXPORT: 'Xuất danh sách tham gia',
};

export const TARGET_TYPE_LABEL: Record<string, string> = {
  User: 'Tài khoản',
  Event: 'Sự kiện',
  FaceProfile: 'Hồ sơ khuôn mặt',
  Session: 'Phiên check-in',
  AttendanceRecord: 'Kết quả check-in',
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
   * BR-31 — Nhat ky CHI DOC. Cau nay de o cuoi trang de nguoi doc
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
  pageDescription: 'Số liệu tổng hợp các sự kiện của toàn trường',

  events: 'Sự kiện đã công bố',
  participants: 'Người tham gia',
  faceProfiles: 'Hồ sơ khuôn mặt hợp lệ',
  pendingReview: 'Hồ sơ chờ xác minh',
  openSessions: 'Phiên check-in đang mở',
  manualRate: 'Tỷ lệ check-in thủ công',

  eventSub: (sapToi: number) => `${sapToi} sự kiện sắp diễn ra`,
  faceProfileSub: (soActive: number, tong: number) => `${soActive} trên ${tong} người tham gia`,
  pendingReviewSub: 'Người quản lý đối chiếu giấy tờ tại sự kiện',
  pendingReviewNone: 'Không có hồ sơ nào chờ xác minh',
  openSessionSub: 'Mỗi sự kiện một phiên',
  manualRateSub: (thuCong: number, tong: number) => `${thuCong} trên ${tong} lượt tham gia đã xác nhận`,

  /** NFR-01 — 20% la tin hieu can phan tich, khong phai nguong that bai. */
  manualRateNote:
    'NFR-01: tỷ lệ thủ công trên 20% là tín hiệu cần phân tích nguyên nhân, không phải kết luận hệ thống hỏng.',

  generatedAt: 'Số liệu tính lúc',
  goDetail: 'Xem chi tiết',

  errorTitle: 'Không tải được số liệu tổng quan',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-13 — danh sach ho so "Cho xac minh" (UC-22, BR-26, BR-27) — CHI XEM. KHONG hien anh. */
export const FACE_VERIFY_LABEL = {
  tabProfiles: 'Hồ sơ khuôn mặt',
  tabPending: (n: number) => `Chờ xác minh (${n})`,
  guide: 'Người quản lý sự kiện đối chiếu giấy tờ khi người này check-in lần đầu.',
  guideDetail:
    'Quản trị viên chỉ xem và vô hiệu hóa khi cần — không duyệt, không từ chối. Màn hình không hiện ảnh: việc xác minh cần người thật và giấy tờ thật tại sự kiện.',
  fullName: 'Họ tên · đơn vị',
  email: 'Email',
  reason: 'Lý do',
  submittedAt: 'Gửi lúc',
  matchedWith: (ten: string, email: string, phanTram: number) => `Trùng với ${ten} (${email}) · giống ${phanTram}%`,
  uploadDetail: 'Ảnh tải lên — không có thử thách chống giả mạo lúc gửi',
  disable: 'Vô hiệu hóa',
  disableTitle: (ten: string) => `Vô hiệu hóa hồ sơ khuôn mặt · ${ten}`,
  disableHint: 'Người này không check-in bằng camera được nữa và không tự gửi lại được. Lý do được ghi vào nhật ký.',
  disabled: 'Đã vô hiệu hóa hồ sơ',
  empty: 'Không có hồ sơ nào đang chờ xác minh.',
  errorTitle: 'Không tải được danh sách chờ xác minh',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;
