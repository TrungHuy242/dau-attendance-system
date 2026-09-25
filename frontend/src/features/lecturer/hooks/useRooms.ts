import { useScopedQuery } from '@/shared/api/scopedQuery';
import type { Room } from '@/shared/schemas';
import { lecturerKeys } from '../api/queryKeys';
import { fetchRooms } from '../api/roomApi';

/** Danh sach phong kem co "da cau hinh vach ao chua" — S-22 va S-30. */
export function useRooms() {
  return useScopedQuery<Room[]>({ queryKey: lecturerKeys.rooms(), queryFn: fetchRooms });
}
