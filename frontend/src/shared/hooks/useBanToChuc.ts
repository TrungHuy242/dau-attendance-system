import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import { KHOA_SU_KIEN_CUA_TOI, scopedKey } from '@/shared/api/queryKeys';
import { useScopedQuery } from '@/shared/api/scopedQuery';
import { ROLE } from '@/shared/constants/roles';
import { eventSchema, type Event } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { hasRole } from '@/shared/utils/roles';

async function fetchSuKienCuaToi(): Promise<Event[]> {
  const res = await axiosClient.get('/organizer/events');
  return z.array(eventSchema).parse(res.data);
}

/**
 * Nguoi dang dang nhap co vao duoc khu "Ban to chuc" (`/organizer`) khong — docs/09 muc 6.
 *
 * - Co vai tro ORGANIZER: luon vao (tao su kien, quan ly su kien cua minh).
 * - Sinh vien (chi PARTICIPANT): vao khi la THANH VIEN ban to chuc cua it nhat mot su kien. Biet duoc bang chinh danh
 *   sach `GET /organizer/events` (may chu chi tra su kien cua nguoi goi), CUNG khoa cache voi man "Su kien cua toi"
 *   nen khong goi hai lan.
 *
 * DAY CHI LA GIAO DIEN: an / hien menu va mo route. Quyen that trong tung su kien do may chu kiem
 * (`require_ban_to_chuc` + `lay_su_kien_trong_pham_vi`).
 */
export function useBanToChuc(): { laQuanLy: boolean; laBanToChuc: boolean; isLoading: boolean } {
  const user = useAuthStore((s) => s.user);
  const laQuanLy = hasRole(user, ROLE.ORGANIZER);
  const canHoi = !laQuanLy && hasRole(user, ROLE.PARTICIPANT);
  const q = useScopedQuery<Event[]>({
    queryKey: scopedKey(KHOA_SU_KIEN_CUA_TOI),
    queryFn: fetchSuKienCuaToi,
    enabled: canHoi,
  });
  return {
    laQuanLy,
    laBanToChuc: laQuanLy || (q.data?.length ?? 0) > 0,
    isLoading: canHoi && q.isPending,
  };
}
