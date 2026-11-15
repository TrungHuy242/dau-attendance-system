import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import {
  eventSchema,
  registrationRowSchema,
  sessionSchema,
  type Event,
  type EventForm,
  type RegistrationRow,
  type Session,
} from '@/shared/schemas';

/** GET /organizer/events — MH-20. */
export async function fetchMyEvents(): Promise<Event[]> {
  const res = await axiosClient.get('/organizer/events');
  return z.array(eventSchema).parse(res.data);
}

/** GET /events/:id */
export async function fetchEvent(eventId: string): Promise<Event> {
  const res = await axiosClient.get(`/events/${eventId}`);
  return eventSchema.parse(res.data);
}

/** POST /events — tao ban nhap (MH-21). */
export async function createEvent(values: EventForm): Promise<Event> {
  const res = await axiosClient.post('/events', values);
  return eventSchema.parse(res.data);
}

/**
 * PATCH /events/:id — BR-33: sau khi cong bo, doi thoi gian hoac dia diem may chu
 * doi ly do (400 kem `details.reason`); man hinh hoi ly do roi gui lai.
 */
export async function updateEvent(eventId: string, values: EventForm, reason?: string): Promise<Event> {
  const res = await axiosClient.patch(`/events/${eventId}`, { values, reason });
  return eventSchema.parse(res.data);
}

/** POST /events/:id/publish — ban nhap -> Mo dang ky. */
export async function publishEvent(eventId: string): Promise<Event> {
  const res = await axiosClient.post(`/events/${eventId}/publish`);
  return eventSchema.parse(res.data);
}

/** DELETE /events/:id — xoa BAN NHAP (docs/04 muc 5.1). Da cong bo -> 422; khong phai chu -> 404. */
export async function deleteEvent(eventId: string): Promise<void> {
  await axiosClient.delete(`/events/${eventId}`);
}

/** GET /events/:id/registrations — MH-22, ho so khuon mat CHI trang thai (BR-27). */
export async function fetchRegistrations(eventId: string): Promise<RegistrationRow[]> {
  const res = await axiosClient.get(`/events/${eventId}/registrations`);
  return z.array(registrationRowSchema).parse(res.data);
}

/** POST /events/:id/session — mo phien check-in (BR-10, BR-11). */
export async function openCheckinSession(eventId: string): Promise<Session> {
  const res = await axiosClient.post(`/events/${eventId}/session`);
  return sessionSchema.parse(res.data);
}

/** DELETE /events/:id/registrations/:registrationId/contact-consent — Go dong y nhan email (chi Truong ban va GUESTS). */
export async function withdrawContactConsent(
  eventId: string,
  registrationId: string,
  reason: string,
): Promise<void> {
  await axiosClient.delete(`/events/${eventId}/registrations/${registrationId}/contact-consent`, {
    data: { reason },
  });
}
