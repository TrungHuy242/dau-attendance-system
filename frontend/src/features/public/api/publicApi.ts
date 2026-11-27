import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import {
  eventSchema,
  myRegistrationSchema,
  guestRegistrationResultSchema,
  type Event,
  type MyRegistration,
  type PublicEventQuery,
  type GuestRegistrationResult,
  type RegistrationForm,
} from '@/shared/schemas';
import type { FormAnswers } from '@/shared/schemas';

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

/**
 * POST /events/:id/registrations — danh tinh lay tu token, KHONG tu body (CLAUDE.md muc 6). Body chi mang cau tra
 * loi bieu mau neu su kien co o them (docs/09 muc 4); khong co thi body rong nhu truoc.
 */
export async function registerEvent(eventId: string, formAnswers?: FormAnswers): Promise<MyRegistration> {
  const res = await axiosClient.post(`/events/${encodeURIComponent(eventId)}/registrations`, formAnswers ? { formAnswers } : undefined);
  return myRegistrationSchema.parse(res.data);
}

/** DELETE /events/:id/registrations/me — BR-34: huy truoc han, cho tra lai ngay. */
export async function cancelRegistration(eventId: string): Promise<void> {
  await axiosClient.delete(`/events/${encodeURIComponent(eventId)}/registrations/me`);
}

/**
 * POST /public/events/:id/guest-registrations — bieu mau khach (docs/05 v0.2), KHONG ma email: ghi dang ky ngay.
 * Email moi: tao tai khoan khach + cap phien de gui anh. Email cua tai khoan that -> 409 moi dang nhap.
 */
export async function createGuestRegistration(eventId: string, values: RegistrationForm): Promise<GuestRegistrationResult> {
  const res = await axiosClient.post(`/public/events/${encodeURIComponent(eventId)}/guest-registrations`, {
    fullName: values.fullName,
    email: values.email,
    organization: values.organization,
    phone: values.phone || null,
    // BR-56: thieu dong nay thi tick o dong y van luu false — chi lo ra khi chay backend that (T7, 15/11/2026).
    contactConsent: values.contactConsent,
    // docs/09 muc 4 — cau tra loi bieu mau (khong co thi khong gui). Thieu dong nay la loi cung loai BR-56 o tren.
    ...(values.formAnswers ? { formAnswers: values.formAnswers } : {}),
  });
  return guestRegistrationResultSchema.parse(res.data);
}
