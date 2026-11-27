import { useAuthStore } from '@/shared/stores/authStore';

/**
 * Khi chua dang nhap van phai co mot doan khoa hop le, neu khong `['u', undefined]`
 * se trung voi moi phien khac. `khach` la mot gia tri that, khong phai cho trong.
 */
const KHACH = 'khach';

declare const KHOA_CO_PHAM_VI: unique symbol;

/**
 * Khoa cache DA gan danh tinh nguoi dung.
 *
 * Kieu "co dau" (branded): mot mang thuong KHONG gan duoc vao `ScopedKey`, chi
 * `scopedKey()` tao ra duoc. Nho vay `useScopedQuery` chi nhan khoa da gan pham
 * vi, va viec quen gan tro thanh LOI BIEN DICH — thay vi mot lo hong nam im cho
 * toi khi co nguoi dang nhap hai tai khoan tren cung mot may moi lo ra.
 */
export type ScopedKey = readonly unknown[] & { readonly [KHOA_CO_PHAM_VI]: true };

/**
 * GAN user.id VAO DAU MOI KHOA CACHE.
 *
 * Day la luoi an toan thu hai ben canh viec don cache luc doi nguoi dung
 * (xem `queryClient.ts`). Hai tang nay chan hai kieu hong khac nhau:
 *
 *   - Don cache hong  -> khoa van khac nhau nen nguoi moi khong doc trung.
 *   - Khoa quen gan   -> cache van bi don nen khong con gi de doc trung.
 *
 * Bat buoc di qua helper nay, khong de tung feature tu nho gan user.id. Rang buoc
 * duoc cuong che o hai tang: kieu `ScopedKey` (tsc) va `no-restricted-imports`
 * cam import thang `useQuery`/`useMutation` ngoai `shared/api/` (oxlint).
 *
 * Doc `user.id` ngay luc tao khoa. Sau khi doi nguoi dung, component render lai,
 * khoa doi theo, nen TanStack Query coi do la mot query hoan toan khac.
 */
export function scopedKey(parts: readonly unknown[]): ScopedKey {
  return ['u', useAuthStore.getState().user?.id ?? KHACH, ...parts] as unknown as ScopedKey;
}

/**
 * GET /me/registrations — MOT khoa dung chung cho khoi Cong khai (MH-05/06/08) va khoi Nguoi tham gia
 * (MH-30/32). Hai khoa rieng thi huy o trang nay, trang kia van hien "da dang ky" toi khi het staleTime
 * (CLAUDE.md muc 8: du lieu khong nam o hai noi).
 */
export const myRegistrationsKey = () => scopedKey(['me', 'registrations']);

/**
 * Khoa (truoc khi gan pham vi) cua `GET /organizer/events`. Dung chung giua man "Su kien cua toi" (features/organizer)
 * va `shared/hooks/useBanToChuc` (menu + route cua sinh vien trong ban to chuc) de hai noi cung mot cache.
 */
export const KHOA_SU_KIEN_CUA_TOI = ['organizer', 'events'] as const;
