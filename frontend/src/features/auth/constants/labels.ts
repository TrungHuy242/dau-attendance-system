import { MIN_PASSWORD_LENGTH } from '@/shared/schemas';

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
  pageDescription: 'Đổi mật khẩu cho tài khoản bạn đang đăng nhập',

  currentPassword: 'Mật khẩu hiện tại',
  newPassword: 'Mật khẩu mới',
  confirmPassword: 'Nhập lại mật khẩu mới',

  submit: 'Đổi mật khẩu',
  cancel: 'Hủy',

  hint: `Mật khẩu mới tối thiểu ${MIN_PASSWORD_LENGTH} ký tự và phải khác mật khẩu hiện tại.`,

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
  subtitle: 'Tài khoản người tham gia — đăng ký sự kiện và gửi khuôn mặt để check-in nhanh.',
  fullName: 'Họ và tên',
  fullNamePlaceholder: 'Nguyễn Văn An',
  email: 'Email',
  emailHint: 'Sự kiện nội bộ trường chỉ nhận email @dau.edu.vn đã xác nhận.',
  password: 'Mật khẩu',
  confirmPassword: 'Nhập lại mật khẩu',
  passwordHint: `Tối thiểu ${MIN_PASSWORD_LENGTH} ký tự.`,
  organization: 'Đơn vị',
  organizationPlaceholder: 'Khoa Kiến trúc, Trường THPT…, Công ty…',
  organizationHint: 'Hiện cùng họ tên trên màn hình check-in để người quản lý đối chiếu.',
  phone: 'Số điện thoại',
  phoneHint: 'Không bắt buộc. Không bao giờ hiện trên màn hình check-in.',
  optional: '(không bắt buộc)',
  submit: 'Tạo tài khoản',
  failed: 'Chưa tạo được tài khoản.',
} as const;

/** MH-03 — Xac nhan email. */
export const VERIFY_LABEL = {
  title: 'Xác nhận email',
  sent: (email: string) => `Mã xác nhận đã gửi tới ${email}. Nhập mã để hoàn tất.`,
  why: 'Cần xác nhận email trước khi gửi khuôn mặt, và để đăng ký sự kiện nội bộ trường.',
  devHint: 'Môi trường phát triển: mã hiện trong công cụ dev ở góc dưới màn hình.',
  code: 'Mã xác nhận',
  submit: 'Xác nhận',
  resend: 'Gửi lại mã',
  resent: 'Đã gửi mã mới',
  failed: 'Chưa xác nhận được.',
  doneTitle: 'Email đã được xác nhận',
  doneDesc: 'Bạn đã có thể gửi khuôn mặt và đăng ký sự kiện nội bộ trường.',
  continue: 'Tiếp tục',
  later: 'Để sau',
} as const;
