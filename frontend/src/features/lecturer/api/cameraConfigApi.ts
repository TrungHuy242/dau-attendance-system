import axios from 'axios';
import { axiosClient } from '@/shared/api/axiosClient';
import {
  roomCameraConfigSchema,
  type RoomCameraConfig,
  type UpdateRoomCameraConfigRequest,
} from '@/shared/schemas';

/**
 * GET /rooms/:roomId/camera-config — UC-20.
 *
 * 404 nghia la "phong chua co cau hinh" — tra `null`, KHONG nem loi: day la trang
 * thai RONG cua man hinh (hien form mac dinh de tao moi), khong phai trang thai loi.
 * Nem ra thi Query con thu lai 3 lan mot cau tra loi da ro rang.
 */
export async function fetchCameraConfig(roomId: string): Promise<RoomCameraConfig | null> {
  try {
    const res = await axiosClient.get(`/rooms/${encodeURIComponent(roomId)}/camera-config`);
    return roomCameraConfigSchema.parse(res.data);
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) return null;
    throw err;
  }
}

/** PUT /rooms/:roomId/camera-config — tao moi hoac thay the. `createdBy` do may chu gan. */
export async function saveCameraConfig(
  roomId: string,
  body: UpdateRoomCameraConfigRequest,
): Promise<RoomCameraConfig> {
  const res = await axiosClient.put(`/rooms/${encodeURIComponent(roomId)}/camera-config`, body);
  return roomCameraConfigSchema.parse(res.data);
}
