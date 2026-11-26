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
  /** Mac dinh: sap dien ra + dang dien ra (ra soat 24/11/2026). */
  whenNotEnded: 'Chưa kết thúc',
  whenEnded: 'Đã kết thúc',
  whenAll: 'Tất cả',
  searchPlaceholder: 'Tìm theo tên hoặc mã sự kiện',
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
  about: 'Giới thiệu sự kiện',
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
  lockedGuest: 'Sự kiện nội bộ trường: chỉ tài khoản trường cấp đăng ký được.',
  lockedUnverified: 'Sự kiện nội bộ trường: tài khoản chưa được xác nhận — liên hệ quản trị viên.',
  lockedAdmin: 'Tài khoản quản trị viên không tham gia sự kiện.',

  notFoundTitle: 'Không tìm thấy sự kiện',
  notFoundDesc: 'Sự kiện không tồn tại hoặc chưa được công bố.',
  errorTitle: 'Không tải được sự kiện',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-08 — Bieu mau dang ky qua link / QR (docs/05 v0.2). It chu: man nay mo tren dien thoai. */
export const REGISTER_LINK_LABEL = {
  /** v0.3 — mot bieu mau chung; su kien noi bo chi nhan tai khoan truong (BR-43). */
  internalNote: 'Sự kiện nội bộ trường: chỉ nhận tài khoản trường cấp.',
  fullName: 'Họ và tên',
  fullNamePlaceholder: 'Nguyễn Văn An',
  email: 'Email',
  organization: 'Đơn vị',
  organizationPlaceholder: 'Trường, công ty hoặc cơ quan',
  phone: 'Số điện thoại (không bắt buộc)',
  contactConsent: 'Tôi đồng ý nhận thư cảm ơn và thông tin sự kiện sau này từ ban tổ chức.',
  submit: 'Gửi đăng ký',

  doneTitle: 'Đã đăng ký thành công',
  alreadyTitle: 'Bạn đã đăng ký sự kiện này',
  doneAt: (gio: string) => `Ghi nhận lúc ${gio}.`,
  /** Khach moi: anh KHONG bat buoc (khach thuong la dai bieu — ban to chuc check-in thu cong giup duoc). */
  guestFaceTitle: 'Đã đăng ký thành công',
  guestFaceDesc: 'Gửi ảnh khuôn mặt để check-in nhanh bằng camera — không bắt buộc, ban tổ chức có thể check-in giúp bạn.',
  faceNow: 'Gửi ảnh khuôn mặt',
  later: 'Để sau',

  /** Email trung tai khoan truong: dang ky ghi vao tai khoan do, khong dang nhap ho. */
  schoolDoneDesc: 'Đăng ký đã ghi vào tài khoản trường của bạn. Đăng nhập bằng MSSV để xem sự kiện đã đăng ký.',
  signedInAs: (ten: string) => `Đăng ký bằng tài khoản ${ten}`,
  registerNow: 'Đăng ký',

  closedTitle: 'Sự kiện không nhận đăng ký',
  // --- Bieu mau theo mau truong (docs/09 muc 4) ---
  other: 'Mục khác:',
  facultyPlaceholder: 'Chọn khoa',
  formError: 'Biểu mẫu chưa đủ thông tin — xem các ô được đánh dấu.',
  aboutTitle: 'Thông tin chương trình',
} as const;
