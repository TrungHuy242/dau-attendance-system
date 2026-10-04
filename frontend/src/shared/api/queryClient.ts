import { QueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/shared/stores/authStore';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
});

/**
 * DON CACHE KHI DOI NGUOI DUNG — ca bao mat, khong phai toi uu.
 *
 * `queryClient` song suot vong doi trang, con `clearSession()` chi don Zustand.
 * Truoc khi co doan nay: dang xuat nguoi quan ly A roi dang nhap nguoi quan ly B thi B
 * doc trung ket qua con trong cache cua A — danh sach su kien cua nguoi khac hien ra
 * duoi ten minh. May tinh dung chung o van phong khoa la dung kich ban do.
 * Vi pham CLAUDE.md muc 6: du lieu khong duoc ro giua hai phien.
 *
 * Moc vao SU THAY DOI `user.id` chu khong vao tung loi goi `clearSession()`.
 * `clearSession()` duoc goi tu nhieu duong — nut dang xuat, bootstrap that bai,
 * interceptor 401 — va se con them duong moi. Mot moc duy nhat o cho trang thai
 * thuc su doi thi khong duong nao lot, ke ca duong chua viet.
 *
 * Bat ca truong hop `null`: dang xuat cung la mot lan doi nguoi dung.
 */
useAuthStore.subscribe((state, prev) => {
  const idMoi = state.user?.id ?? null;
  const idCu = prev.user?.id ?? null;
  if (idMoi === idCu) return;

  // Huy truoc de request dang bay khong kip ghi vao cache vua don.
  // `cancelQueries` la bat dong bo nen chi la no luc tot nhat; bao dam that nam
  // o `clear()` chay ngay sau day, cong voi viec khoa cache co gan user.id
  // (xem `queryKeys.ts`) nen du lieu cua nguoi cu khong trung khoa nguoi moi.
  void queryClient.cancelQueries();
  queryClient.clear();
});
