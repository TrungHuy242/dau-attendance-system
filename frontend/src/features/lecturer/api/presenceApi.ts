import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import {
  presenceEventChangeSchema,
  presenceEventSchema,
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
