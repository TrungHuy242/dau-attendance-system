import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import { eventSchema, myRegistrationSchema, type Event, type MyRegistration, type PublicEventQuery } from '@/shared/schemas';

/** GET /public/events — MH-05, khong can dang nhap. */
export async function fetchPublicEvents(q: PublicEventQuery): Promise<Event[]> {
  const res = await axiosClient.get('/public/events', {
    params: { upcoming: q.upcoming ? 'true' : undefined, venueType: q.venueType },
  });
  return z.array(eventSchema).parse(res.data);
}

/** GET /public/events/:id — MH-06. Ban nhap -> 404. */
export async function fetchPublicEvent(eventId: string): Promise<Event> {
  const res = await axiosClient.get(`/public/events/${encodeURIComponent(eventId)}`);
  return eventSchema.parse(res.data);
}

/** GET /me/registrations — su kien minh da dang ky. Danh tinh tu token. */
export async function fetchMyRegistrations(): Promise<MyRegistration[]> {
  const res = await axiosClient.get('/me/registrations');
  return z.array(myRegistrationSchema).parse(res.data);
}

/** POST /events/:id/registrations — body RONG: danh tinh lay tu token (CLAUDE.md muc 6). */
export async function registerEvent(eventId: string): Promise<MyRegistration> {
  const res = await axiosClient.post(`/events/${encodeURIComponent(eventId)}/registrations`);
  return myRegistrationSchema.parse(res.data);
}

/** DELETE /events/:id/registrations/me — BR-34: huy truoc han, cho tra lai ngay. */
export async function cancelRegistration(eventId: string): Promise<void> {
  await axiosClient.delete(`/events/${encodeURIComponent(eventId)}/registrations/me`);
}
