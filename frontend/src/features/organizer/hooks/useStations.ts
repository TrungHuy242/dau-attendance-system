import { invalidateScoped, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { Station, StationCreateRequest, StationCreateResponse, StationPairResponse, StationSelf } from '@/shared/schemas';
import { organizerKeys } from '../api/queryKeys';
import { createStation, fetchStationSelf, fetchStations, pairStation, revokeStation } from '../api/stationApi';

/** Nhip lam moi danh sach tram khi hop dang mo: thay "Cho quet" -> "Dang chay" ma khong phai bam. */
const NHIP_DANH_SACH_MS = 5000;
/** Nhip dien thoai hoi lai trang thai tram: biet bi go / phien da xac nhan de dung camera. */
const NHIP_TRAM_MS = 15000;

export function useStations(sessionId: string, enabled: boolean) {
  return useScopedQuery<Station[]>({
    queryKey: organizerKeys.stations(sessionId),
    queryFn: () => fetchStations(sessionId),
    enabled,
    refetchInterval: enabled ? NHIP_DANH_SACH_MS : false,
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
