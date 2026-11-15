import { axiosClient } from '@/shared/api/axiosClient';
import { giftListSchema, type GiftList } from '@/shared/schemas';

/** GET /events/:id/gifts — Danh sách quà tặng sự kiện (Trưởng ban, GUESTS) */
export async function fetchGifts(eventId: string): Promise<GiftList> {
  const res = await axiosClient.get(`/events/${eventId}/gifts`);
  return giftListSchema.parse(res.data);
}

/** POST /events/:id/gifts — Đánh dấu phát quà cho người tham gia (Trưởng ban, GUESTS) */
export async function giveGift(eventId: string, participantId: string): Promise<void> {
  await axiosClient.post(`/events/${eventId}/gifts`, { participantId });
}

/** DELETE /events/:id/gifts/:participantId — Bỏ đánh dấu nhận quà kèm lý do (Trưởng ban, GUESTS) */
export async function revokeGift(eventId: string, participantId: string, reason: string): Promise<void> {
  await axiosClient.delete(`/events/${eventId}/gifts/${participantId}`, { data: { reason } });
}
