import { MIN_PASSWORD_LENGTH } from '@/shared/schemas';

/** Chuoi tieng Viet cua khoi Xac thuc. Khong lam da ngon ngu (CLAUDE.md muc 4). */

export const LOGIN_LABEL = {
  appName: 'Điểm danh DAU',
  appTagline: 'Hệ thống điểm danh bằng nhận diện khuôn mặt',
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
   * Doi mat khau lam moi token cu mat hieu luc (file 01 muc 5), nen thao tac nay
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
