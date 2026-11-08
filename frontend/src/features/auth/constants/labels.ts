/** Chuoi tieng Viet cua khoi Xac thuc. Khong lam da ngon ngu (CLAUDE.md muc 4). */

export const LOGIN_LABEL = {
  appName: 'Điểm danh DAU',
  appTagline: 'Điểm danh sự kiện bằng nhận diện khuôn mặt',
  /** BR-47 — sinh vien CHI dang nhap bang MSSV; can bo, khach (khong co MSSV) dung email. */
  identifier: 'Tên đăng nhập',
  identifierPlaceholder: 'MSSV (giảng viên, cán bộ: email)',
  password: 'Mật khẩu',
  passwordPlaceholder: 'Nhập mật khẩu',
  submit: 'Đăng nhập',
  /** BR-46 — tai khoan truong cap: mat khau ban dau la MSSV, dang nhap xong bi bat doi. */
  firstLogin: 'Sinh viên đăng nhập bằng MSSV, lần đầu mật khẩu cũng là MSSV.',
  forgot: 'Quên mật khẩu? Liên hệ quản trị viên để được cấp lại.',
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
    'Tài khoản đang dùng mật khẩu ban đầu (MSSV) hoặc mật khẩu tạm do quản trị viên cấp. Đặt mật khẩu mới trước khi vào được các màn hình khác.',
} as const;

/** Duong dan chung giua cac man xac thuc. */
export const AUTH_LINK_LABEL = {
  publicEvents: 'Xem các sự kiện đang mở',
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
