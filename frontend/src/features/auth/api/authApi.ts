import { axiosClient } from '@/shared/api/axiosClient';
import type { ChangePasswordRequest } from '@/shared/schemas';

/**
 * POST /auth/change-password
 *
 * Khong gui `confirmPassword`: o nhap lai chi de bat loi go nham o phia nguoi
 * dung, backend khong can biet. Gui thua la mo rong be mat khong can thiet.
 *
 * Tra 204, khong co than phan hoi. Doi mat khau thanh cong lam moi token cu mat
 * hieu luc (file 01 muc 5) nen goi xong la phien hien tai coi nhu da chet.
 */
export async function changePassword(values: ChangePasswordRequest): Promise<void> {
  await axiosClient.post('/auth/change-password', {
    currentPassword: values.currentPassword,
    newPassword: values.newPassword,
  });
}
