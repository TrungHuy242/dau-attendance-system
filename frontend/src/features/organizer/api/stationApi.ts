import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import { STATION_TOKEN_HEADER } from '@/shared/constants/station';
import {
  stationCreateResponseSchema,
  stationPairResponseSchema,
  stationSchema,
  stationSelfSchema,
  type Station,
  type StationCreateRequest,
  type StationCreateResponse,
  type StationPairResponse,
  type StationSelf,
} from '@/shared/schemas';

/** POST /sessions/:id/stations — tao tram + ma ghep dung mot lan (BR-70). */
export async function createStation(sessionId: string, body: StationCreateRequest): Promise<StationCreateResponse> {
  const res = await axiosClient.post(`/sessions/${sessionId}/stations`, body);
  return stationCreateResponseSchema.parse(res.data);
}

/** GET /sessions/:id/stations */
export async function fetchStations(sessionId: string): Promise<Station[]> {
  const res = await axiosClient.get(`/sessions/${sessionId}/stations`);
  return z.array(stationSchema).parse(res.data);
}

/**
 * GET /sessions/:id/stations/:stationId/frame — khung hinh moi nhat cua tram (docs/09 BR-76), dang Blob de ve qua
 * object URL trong bo nho (`usePreviewUrl`). KHONG luu xuong dia / localStorage (CLAUDE.md muc 7). 404 = tram chua gui
 * hinh gan day.
 */
export async function fetchStationFrame(sessionId: string, stationId: string): Promise<Blob> {
  const res = await axiosClient.get<Blob>(`/sessions/${sessionId}/stations/${stationId}/frame`, { responseType: 'blob' });
  return res.data;
}

/** POST /sessions/:id/stations/:stationId/revoke — go tram, ma het hieu luc ngay (BR-72). */
export async function revokeStation(sessionId: string, stationId: string): Promise<Station> {
  const res = await axiosClient.post(`/sessions/${sessionId}/stations/${stationId}/revoke`);
  return stationSchema.parse(res.data);
}

/** POST /stations/pair — dien thoai doi ma ghep (tu QR) lay ma tram. Khong dang nhap. */
export async function pairStation(code: string): Promise<StationPairResponse> {
  const res = await axiosClient.post('/stations/pair', { code });
  return stationPairResponseSchema.parse(res.data);
}

/** GET /stations/me — tram con hieu luc khong, phien con mo khong. */
export async function fetchStationSelf(stationToken: string): Promise<StationSelf> {
  const res = await axiosClient.get('/stations/me', { headers: { [STATION_TOKEN_HEADER]: stationToken } });
  return stationSelfSchema.parse(res.data);
}
