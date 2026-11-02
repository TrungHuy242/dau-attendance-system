import { axiosClient } from '@/shared/api/axiosClient';
import {
  userSchema,
  type ChangePasswordRequest,
  type SetPasswordRequest,
  type User,
} from '@/shared/schemas';

/**
 * POST /auth/change-password
 *
 * Khong gui `confirmPassword`: o nhap lai chi de bat loi go nham o phia nguoi
 * dung, backend khong can biet. Gui thua la mo rong be mat khong can thiet.
 *
 * Tra 204, khong co than phan hoi. Doi mat khau thanh cong lam moi token cu mat
 * hieu luc (token_version) nen goi xong la phien hien tai coi nhu da chet.
 */
export async function changePassword(values: ChangePasswordRequest): Promise<void> {
  await axiosClient.post('/auth/change-password', {
    currentPassword: values.currentPassword,
    newPassword: values.newPassword,
  });
}

/** POST /auth/set-password — dat mat khau LAN DAU cho tai khoan tao qua link / QR (BR-40). Phien giu nguyen. */
export async function setPassword(values: SetPasswordRequest): Promise<User> {
  const res = await axiosClient.post('/auth/set-password', {
    newPassword: values.newPassword,
    confirmPassword: values.confirmPassword,
  });
  return userSchema.parse(res.data);
}
