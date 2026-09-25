import { invalidateScoped, setScopedData, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { RoomCameraConfig, UpdateRoomCameraConfigRequest } from '@/shared/schemas';
import { fetchCameraConfig, saveCameraConfig } from '../api/cameraConfigApi';
import { lecturerKeys } from '../api/queryKeys';

/** `null` trong `data` = phong chua co cau hinh (404). `roomId` null = chua chon phong. */
export function useCameraConfig(roomId: string | null) {
  return useScopedQuery<RoomCameraConfig | null>({
    queryKey: lecturerKeys.cameraConfig(roomId ?? ''),
    queryFn: () => fetchCameraConfig(roomId!),
    enabled: roomId !== null,
  });
}

/** Luu xong ghi thang ban may chu tra ve vao cache — no mang `createdBy` moi. */
export function useSaveCameraConfig(roomId: string) {
  return useScopedMutation<RoomCameraConfig, unknown, UpdateRoomCameraConfigRequest>({
    mutationFn: (body) => saveCameraConfig(roomId, body),
    onSuccess: async (saved) => {
      setScopedData<RoomCameraConfig | null>(lecturerKeys.cameraConfig(roomId), () => saved);
      // Phong vua co cau hinh -> o chon phong o S-22 mo khoa phong nay.
      await invalidateScoped(lecturerKeys.rooms());
    },
  });
}
