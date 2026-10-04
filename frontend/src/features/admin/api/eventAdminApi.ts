import { axiosClient } from '@/shared/api/axiosClient';
import { ROLE } from '@/shared/constants/roles';
import { eventSchema, paginatedSchema, type Event, type Paginated, type User } from '@/shared/schemas';
import { fetchUsers } from './userApi';

const trangSuKienSchema = paginatedSchema(eventSchema);

export interface AdminEventQuery {
  page: number;
  pageSize: number;
  search: string;
}

/** GET /admin/events — moi su kien, ca ban nhap (MH-12). */
export async function fetchAdminEvents(q: AdminEventQuery): Promise<Paginated<Event>> {
  const res = await axiosClient.get('/admin/events', {
    params: { page: q.page, pageSize: q.pageSize, search: q.search || undefined },
  });
  return trangSuKienSchema.parse(res.data);
}

/** Danh sach nguoi quan ly su kien de chon khi doi (toi da 200 — du cho mot truong). */
export async function fetchOrganizers(): Promise<User[]> {
  const trang = await fetchUsers({ page: 1, pageSize: 200, search: '', role: ROLE.ORGANIZER });
  return trang.items;
}

/** PUT /events/:id/organizer — BR-05, bat buoc ly do. */
export async function changeEventOrganizer(eventId: string, organizerId: string, reason: string): Promise<Event> {
  const res = await axiosClient.put(`/events/${eventId}/organizer`, { organizerId, reason });
  return eventSchema.parse(res.data);
}
