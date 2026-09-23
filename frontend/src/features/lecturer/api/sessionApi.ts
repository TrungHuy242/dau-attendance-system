import { axiosClient } from '@/shared/api/axiosClient';
import { sessionSchema, type CreateSessionRequest, type Session } from '@/shared/schemas';

/**
 * POST /sessions — BR-01 (chi GV phu trach) va BR-02 (toi da mot buoi OPEN moi lop)
 * do BACKEND quyet dinh. FE co chan truoc mot lop dang co buoi mo cung chi la de
 * do mat cong bam; may chu van tra 409 neu co ai do mo buoi o mot tab khac.
 */
export async function createSession(values: CreateSessionRequest): Promise<Session> {
  const res = await axiosClient.post('/sessions', values);
  return sessionSchema.parse(res.data);
}
