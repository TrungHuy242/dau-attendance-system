/** Chuoi tieng Viet cua khoi Cong khai (MH-05, MH-06). Noi voi nguoi dung, xung "ban". */

export const PUBLIC_SHELL_LABEL = {
  events: 'Sự kiện',
  login: 'Đăng nhập',
  register: 'Tạo tài khoản',
  myArea: 'Trang của tôi',
} as const;

/** MH-05 — Danh sach su kien cong khai. */
export const PUBLIC_LIST_LABEL = {
  title: 'Sự kiện của trường',
  when: 'Thời gian',
  whenAll: 'Tất cả',
  whenUpcoming: 'Sắp diễn ra',
  where: 'Địa điểm',
  whereAll: 'Mọi nơi',
  registered: (n: number, cap: number | null) => (cap === null ? `${n} người đăng ký` : `${n} / ${cap} chỗ`),
  youRegistered: 'Bạn đã đăng ký',
  detail: 'Xem chi tiết',
  empty: 'Chưa có sự kiện nào.',
  emptyFiltered: 'Không có sự kiện nào khớp bộ lọc.',
  errorTitle: 'Không tải được danh sách sự kiện',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-06 — Chi tiet su kien + Dang ky. */
export const PUBLIC_DETAIL_LABEL = {
  back: 'Tất cả sự kiện',
  time: 'Thời gian',
  venue: 'Địa điểm',
  audience: 'Đối tượng',
  capacity: 'Số chỗ',
  deadline: 'Hạn đăng ký',
  organizer: 'Người quản lý',
  seats: (n: number, cap: number | null) => (cap === null ? `${n} người đã đăng ký · không giới hạn` : `${n} / ${cap} chỗ đã đăng ký`),

  boxTitle: 'Đăng ký tham gia',
  register: 'Đăng ký',
  registered: 'Đã đăng ký thành công',
  registeredAt: (gio: string) => `Bạn đã đăng ký lúc ${gio}.`,
  faceLink: 'Hồ sơ khuôn mặt của tôi',
  cancel: 'Hủy đăng ký',
  cancelTitle: 'Hủy đăng ký sự kiện này?',
  cancelContent: 'Chỗ của bạn được trả lại ngay cho người khác. Trước hạn đăng ký, bạn vẫn đăng ký lại được nếu còn chỗ.',
  cancelled: 'Đã hủy đăng ký',
  cancelLocked: 'Đã quá hạn đăng ký nên không hủy được nữa.',

  /** Ly do khoa nut — KEM chu, khong chi lam mo nut. */
  lockedEnded: 'Sự kiện đã kết thúc.',
  lockedDeadline: 'Đã quá hạn đăng ký.',
  lockedFull: 'Sự kiện đã đủ chỗ. Có người hủy thì chỗ được trả lại — bạn quay lại sau nhé.',
  lockedDomain: (domain: string) => `Sự kiện nội bộ trường: chỉ tài khoản email @${domain} đăng ký được.`,
  lockedUnverified: 'Sự kiện nội bộ trường: xác nhận email trước khi đăng ký.',
  verifyNow: 'Xác nhận email',
  lockedAdmin: 'Tài khoản quản trị viên không tham gia sự kiện.',

  notFoundTitle: 'Không tìm thấy sự kiện',
  notFoundDesc: 'Sự kiện không tồn tại hoặc chưa được công bố.',
  errorTitle: 'Không tải được sự kiện',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-08 — Bieu mau dang ky qua link / QR (docs/05). It chu: man nay mo tren dien thoai. */
export const REGISTER_LINK_LABEL = {
  formTitle: 'Đăng ký tham gia',
  fullName: 'Họ và tên',
  fullNamePlaceholder: 'Nguyễn Văn An',
  email: 'Email',
  organization: 'Đơn vị',
  organizationPlaceholder: 'Khoa, lớp hoặc cơ quan',
  phone: 'Số điện thoại (không bắt buộc)',
  submit: 'Gửi đăng ký',

  codeTitle: 'Nhập mã xác nhận',
  codeSent: (email: string) => `Mã 6 số đã gửi tới ${email}.`,
  code: 'Mã xác nhận',
  verify: 'Xác nhận',
  resend: 'Gửi lại mã',
  resendIn: (giay: number) => `Gửi lại mã sau ${giay} giây`,
  resent: 'Đã gửi mã mới',
  editInfo: 'Sửa thông tin',

  doneTitle: 'Đã đăng ký thành công',
  alreadyTitle: 'Bạn đã đăng ký sự kiện này',
  doneAt: (gio: string) => `Ghi nhận lúc ${gio}.`,
  faceNow: 'Gửi khuôn mặt ngay',
  setPassword: 'Đặt mật khẩu',
  later: 'Để sau',
  /** BR-41 — tai khoan co san da co mat khau: khong tu dang nhap. */
  loginToContinue: 'Đăng nhập bằng mật khẩu của bạn để gửi khuôn mặt và xem lịch sử.',
  login: 'Đăng nhập',

  signedInAs: (ten: string) => `Đăng ký bằng tài khoản ${ten}`,
  registerNow: 'Đăng ký',

  closedTitle: 'Sự kiện không nhận đăng ký',
} as const;
