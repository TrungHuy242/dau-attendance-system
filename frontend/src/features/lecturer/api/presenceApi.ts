import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import {
  presenceEventChangeSchema,
  presenceEventSchema,
  sessionSchema,
  type Session,
  type TogglePresenceTrackingRequest,
  type PatchPresenceEventRequest,
  type PresenceEvent,
  type PresenceEventChange,
} from '@/shared/schemas';

/** PATCH /presence-events/:id — UC-23, BR-28: bat buoc ly do (Phu luc A.17). */
export async function patchPresenceEvent(eventId: string, body: PatchPresenceEventRequest): Promise<PresenceEvent> {
  const res = await axiosClient.patch(`/presence-events/${eventId}`, body);
  return presenceEventSchema.parse(res.data);
}

/** GET /presence-events/:id/changes — lich su hieu chinh mot su kien (BR-28). */
export async function fetchPresenceEventChanges(eventId: string): Promise<PresenceEventChange[]> {
  const res = await axiosClient.get(`/presence-events/${eventId}/changes`);
  return z.array(presenceEventChangeSchema).parse(res.data);
}

/**
 * PATCH /sessions/:id/presence-tracking — UC-21, Phu luc A.11. Tat: khoang dang mo
 * dong NGAY (TRACKING_OFF). Bat: chi tinh tu luc bat, khong tinh nguoc.
 */
export async function togglePresenceTracking(sessionId: string, body: TogglePresenceTrackingRequest): Promise<Session> {
  const res = await axiosClient.patch(`/sessions/${sessionId}/presence-tracking`, body);
  return sessionSchema.parse(res.data);
}
