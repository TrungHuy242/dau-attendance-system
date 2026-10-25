import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import {
  eventSchema,
  myRegistrationSchema,
  registrationRequestCreatedSchema,
  registrationRequestResultSchema,
  type Event,
  type MyRegistration,
  type PublicEventQuery,
  type RegistrationForm,
  type RegistrationRequestCreated,
  type RegistrationRequestResult,
} from '@/shared/schemas';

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

/** POST /public/events/:id/registration-requests — gui bieu mau dang ky qua link, may chu gui ma ve email. */
export async function createRegistrationRequest(eventId: string, values: RegistrationForm): Promise<RegistrationRequestCreated> {
  const res = await axiosClient.post(`/public/events/${encodeURIComponent(eventId)}/registration-requests`, {
    fullName: values.fullName,
    email: values.email,
    organization: values.organization,
    phone: values.phone || null,
  });
  return registrationRequestCreatedSchema.parse(res.data);
}

/** POST /public/registration-requests/:id/resend — gui lai ma (cach nhau toi thieu 60 giay). */
export async function resendRegistrationCode(requestId: string): Promise<void> {
  await axiosClient.post(`/public/registration-requests/${encodeURIComponent(requestId)}/resend`);
}

/** POST /public/registration-requests/:id/verify — nhap ma; tai khoan chua co mat khau thi duoc cap phien luon. */
export async function verifyRegistrationRequest(requestId: string, code: string): Promise<RegistrationRequestResult> {
  const res = await axiosClient.post(`/public/registration-requests/${encodeURIComponent(requestId)}/verify`, { code });
  return registrationRequestResultSchema.parse(res.data);
}
