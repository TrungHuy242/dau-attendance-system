import { axiosClient } from '@/shared/api/axiosClient';
import { adminOverviewSchema, type AdminOverview } from '@/shared/schemas';

/** GET /admin/overview — mot lan goi, may chu da cong san (Phu luc A.7). */
export async function fetchOverview(): Promise<AdminOverview> {
  const res = await axiosClient.get('/admin/overview');
  return adminOverviewSchema.parse(res.data);
}
