import { useScopedQuery } from '@/shared/api/scopedQuery';
import type { AdminOverview } from '@/shared/schemas';
import { fetchOverview } from '../api/overviewApi';
import { adminKeys } from '../api/queryKeys';

/** So lieu tong hop cho MH-10. Mot lan goi, may chu da cong san. */
export function useOverview() {
  return useScopedQuery<AdminOverview>({
    queryKey: adminKeys.overview(),
    queryFn: fetchOverview,
  });
}
