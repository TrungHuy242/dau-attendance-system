import { invalidateScoped, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { Station, StationCreateRequest, StationCreateResponse, StationPairResponse, StationSelf } from '@/shared/schemas';
import { organizerKeys } from '../api/queryKeys';
import { createStation, fetchStationFrame, fetchStationSelf, fetchStations, pairStation, revokeStation } from '../api/stationApi';

/** Nhip lam moi danh sach tram khi hop dang mo: thay "Cho quet" -> "Dang chay" ma khong phai bam. */
const NHIP_DANH_SACH_MS = 5000;
/** Nhip dien thoai hoi lai trang thai tram: biet bi go / phien da xac nhan de dung camera. */
const NHIP_TRAM_MS = 15000;

export function useStations(sessionId: string, enabled: boolean, nhipMs: number = NHIP_DANH_SACH_MS) {
  return useScopedQuery<Station[]>({
    queryKey: organizerKeys.stations(sessionId),
    queryFn: () => fetchStations(sessionId),
    enabled,
    refetchInterval: enabled ? nhipMs : false,
  });
}

/** Nhip lay khung hinh cua tram cho man quan ly: ~1 hinh / giay, du de nhin, khong de nang may chu (docs/09 BR-76). */
const NHIP_KHUNG_MS = 1000;

export function useStationFrame(sessionId: string, stationId: string, enabled: boolean) {
  return useScopedQuery<Blob>({
    queryKey: organizerKeys.stationFrame(sessionId, stationId),
    queryFn: () => fetchStationFrame(sessionId, stationId),
    enabled,
    refetchInterval: enabled ? NHIP_KHUNG_MS : false,
    retry: false,
    // Khung cu khong co gia tri: khong giu trong cache khi o camera da dong.
    gcTime: 0,
  });
}

export function useCreateStation(sessionId: string) {
  return useScopedMutation<StationCreateResponse, unknown, StationCreateRequest>({
    mutationFn: (body) => createStation(sessionId, body),
    onSuccess: () => invalidateScoped(organizerKeys.stations(sessionId)),
  });
}

export function useRevokeStation(sessionId: string) {
  return useScopedMutation<Station, unknown, string>({
    mutationFn: (stationId) => revokeStation(sessionId, stationId),
    onSuccess: () => invalidateScoped(organizerKeys.stations(sessionId)),
  });
}

/** Dien thoai: doi ma ghep lay ma tram. Ma ghep dung MOT lan — khong retry tu dong. */
export function usePairStation() {
  return useScopedMutation<StationPairResponse, unknown, string>({ mutationFn: (code) => pairStation(code), retry: false });
}

export function useStationSelf(stationId: string, stationToken: string) {
  return useScopedQuery<StationSelf>({
    queryKey: organizerKeys.stationSelf(stationId),
    queryFn: () => fetchStationSelf(stationToken),
    refetchInterval: NHIP_TRAM_MS,
  });
}
