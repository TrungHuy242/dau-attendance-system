import { useAuthStore } from '@/shared/stores/authStore';

/**
 * Khi chua dang nhap van phai co mot doan khoa hop le, neu khong `['u', undefined]`
 * se trung voi moi phien khac. `khach` la mot gia tri that, khong phai cho trong.
 */
const KHACH = 'khach';

/**
 * GAN user.id VAO DAU MOI KHOA CACHE.
 *
 * Day la luoi an toan thu hai ben canh viec don cache luc doi nguoi dung
 * (xem `queryClient.ts`). Hai lop nay chan hai kieu hong khac nhau:
 *
 *   - Don cache hong  -> khoa van khac nhau nen nguoi moi khong doc trung.
 *   - Khoa quen gan   -> cache van bi don nen khong con gi de doc trung.
 *
 * Bat buoc di qua helper nay, khong de tung feature tu nho gan user.id: chi can
 * mot man hinh quen la thung mot lo, va lo do khong ai nhin thay cho toi khi co
 * nguoi dang nhap hai tai khoan tren cung mot may.
 *
 * Doc `user.id` ngay luc tao khoa. Sau khi doi nguoi dung, component render lai,
 * khoa doi theo, nen TanStack Query coi do la mot query hoan toan khac.
 */
export function scopedKey(parts: readonly unknown[]): readonly unknown[] {
  return ['u', useAuthStore.getState().user?.id ?? KHACH, ...parts];
}
