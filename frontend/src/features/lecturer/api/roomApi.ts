import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import { roomSchema, type Room } from '@/shared/schemas';

/** GET /rooms — Phu luc A.15. Dung cho o chon phong o S-22 va S-30. */
export async function fetchRooms(): Promise<Room[]> {
  const res = await axiosClient.get('/rooms');
  return z.array(roomSchema).parse(res.data);
}
