/** Chuoi tieng Viet cua khoi Xac thuc. Khong lam da ngon ngu (CLAUDE.md muc 4). */

export const LOGIN_LABEL = {
  appName: 'Điểm danh DAU',
  appTagline: 'Điểm danh sự kiện bằng nhận diện khuôn mặt',
  email: 'Email',
  emailPlaceholder: 'ten@dau.edu.vn',
  password: 'Mật khẩu',
  passwordPlaceholder: 'Nhập mật khẩu',
  submit: 'Đăng nhập',
  forgot: 'Quên mật khẩu? Liên hệ quản trị viên của khoa để được cấp lại.',
  failed: 'Đăng nhập không thành công.',
  /** Hien sau khi doi mat khau thanh cong va bi buoc dang nhap lai. */
  passwordChanged: 'Mật khẩu đã được đổi, vui lòng đăng nhập lại',
} as const;

export const CHANGE_PASSWORD_LABEL = {
  pageTitle: 'Đổi mật khẩu',

  currentPassword: 'Mật khẩu hiện tại',
  newPassword: 'Mật khẩu mới',
  confirmPassword: 'Nhập lại mật khẩu mới',

  submit: 'Đổi mật khẩu',
  cancel: 'Hủy',


  /**
   * Bao truoc hau qua NGAY TREN FORM, khong doi toi luc bam xong moi bao.
   * Doi mat khau lam moi token cu mat hieu luc (token_version), nen thao tac nay
   * luon keo theo dang xuat — nguoi dung can biet dieu do truoc khi bam.
   */
  warnRelogin: 'Sau khi đổi mật khẩu, bạn sẽ được đăng xuất và cần đăng nhập lại bằng mật khẩu mới.',

  failed: 'Không đổi được mật khẩu.',

  /**
   * Hien khi tai khoan dang dung mat khau tam. Khong co cau nay thi nguoi dung
   * bam menu ma khong di duoc dau, roi tuong he thong hong.
   */
  forcedTitle: 'Bạn đang dùng mật khẩu tạm',
  forcedHint:
    'Quản trị viên vừa cấp lại mật khẩu cho tài khoản này. Bạn cần đặt mật khẩu mới trước khi vào được các màn hình khác.',
} as const;

/** Duong dan chung giua cac man xac thuc. */
export const AUTH_LINK_LABEL = {
  noAccount: 'Chưa có tài khoản?',
  register: 'Tạo tài khoản',
  hasAccount: 'Đã có tài khoản?',
  login: 'Đăng nhập',
  publicEvents: 'Xem các sự kiện đang mở',
} as const;

/** MH-02 — Tao tai khoan. */
export const REGISTER_LABEL = {
  title: 'Tạo tài khoản',
  fullName: 'Họ và tên',
  fullNamePlaceholder: 'Nguyễn Văn An',
  email: 'Email',
  password: 'Mật khẩu',
  confirmPassword: 'Nhập lại mật khẩu',
  organization: 'Đơn vị',
  organizationPlaceholder: 'Khoa Kiến trúc, Trường THPT…, Công ty…',
  phone: 'Số điện thoại',
  optional: '(không bắt buộc)',
  submit: 'Tạo tài khoản',
  failed: 'Chưa tạo được tài khoản.',
} as const;

/** MH-03 — Xac nhan email. */
export const VERIFY_LABEL = {
  title: 'Xác nhận email',
  sent: (email: string) => `Mã xác nhận đã gửi tới ${email}. Nhập mã để hoàn tất.`,
  code: 'Mã xác nhận',
  submit: 'Xác nhận',
  resend: 'Gửi lại mã',
  resent: 'Đã gửi mã mới',
  failed: 'Chưa xác nhận được.',
  doneTitle: 'Email đã được xác nhận',
  continue: 'Tiếp tục',
  later: 'Để sau',
} as const;

/** MH-04 (bien the) — dat mat khau lan dau cho tai khoan tao qua link / QR (BR-40). */
export const SET_PASSWORD_LABEL = {
  pageTitle: 'Đặt mật khẩu',
  newPassword: 'Mật khẩu mới',
  confirmPassword: 'Nhập lại mật khẩu mới',
  submit: 'Đặt mật khẩu',
  done: 'Đã đặt mật khẩu',
  failed: 'Chưa đặt được mật khẩu.',
} as const;
