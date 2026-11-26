import { HttpResponse, http } from 'msw';
import { MOVEMENT_DIRECTION, SESSION_STATUS, type MovementDirection } from '@/shared/constants/attendance';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { EVENT_TEAM } from '@/shared/constants/events';
import { ROLE } from '@/shared/constants/roles';
import { STATION_PAIR_TTL_MINUTES, STATION_STATUS, STATION_TOKEN_HEADER, type StationStatus } from '@/shared/constants/station';
import type { Station, StationSelf } from '@/shared/schemas';
import { findEvent, findSession } from '../db';
import { SESSION_OPEN_ID as SES_MO_MOCK } from '../data/events';
import { guard, guardSessionScope } from '../session';
import { bayGio, tuDongDongPhien } from '../suKien';
import { delayMs, errorResponse, forbidden, mockDelay, notFound, readJson, validationError } from '../utils';
import { recognizeDelayMs } from '../scenario';
import { nhanDienMock, type ThanNhanDien } from './recognize';

/**
 * Tram camera ghep bang ma QR (docs/09 muc 3) — mock. Giu trong bo nho cua tab nhu `db`.
 *
 * Moi tab trinh duyet co CSDL mock rieng, nen e2e khong cho "laptop" va "dien thoai" ghep that duoc voi
 * nhau. Ma ghep `e2e-ra` / `e2e-vao` (CHI co o mock) tu tao tram cho phien mau de chup man dien thoai.
 * Luong ghep that (ma dung mot lan, het han, go tram) da phu o pytest `tests/test_tram.py`.
 */
interface TramMock {
  station: Station;
  pairCode: string | null;
  token: string | null;
}

const cacTram: TramMock[] = [];
const MA_E2E: Record<string, MovementDirection> = { 'e2e-ra': MOVEMENT_DIRECTION.OUT, 'e2e-vao': MOVEMENT_DIRECTION.IN };

const ngauNhien = () => crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');

function trangThai(t: TramMock): StationStatus {
  if (t.station.revokedAt) return STATION_STATUS.REVOKED;
  if (t.station.pairedAt) return STATION_STATUS.ACTIVE;
  return Date.now() <= Date.parse(t.station.pairExpiresAt) ? STATION_STATUS.WAITING : STATION_STATUS.EXPIRED;
}

const raNgoai = (t: TramMock): Station => ({ ...t.station, status: trangThai(t), online: trangThai(t) === STATION_STATUS.ACTIVE });

function tuXem(t: TramMock): StationSelf {
  const phien = findSession(t.station.sessionId)!;
  const e = findEvent(phien.eventId)!;
  return {
    id: t.station.id,
    direction: t.station.direction,
    label: t.station.label,
    status: trangThai(t),
    eventCode: e.code,
    eventName: e.name,
    endsAt: e.endsAt,
    sessionStatus: phien.status,
  };
}

function taoTram(sessionId: string, direction: MovementDirection, label: string | undefined, nguoiTao: string): TramMock {
  const t: TramMock = {
    station: {
      id: `st-${crypto.randomUUID()}`,
      sessionId,
      direction,
      label: label || `${direction === MOVEMENT_DIRECTION.OUT ? 'Cửa ra' : 'Cửa vào'} · trạm ${cacTram.filter((x) => x.station.sessionId === sessionId).length + 1}`,
      status: STATION_STATUS.WAITING,
      online: false,
      createdByName: nguoiTao,
      createdAt: bayGio(),
      pairExpiresAt: new Date(Date.now() + STATION_PAIR_TTL_MINUTES * 60_000).toISOString().replace(/\.\d{3}Z$/, '+00:00'),
      pairedAt: null,
      lastSeenAt: null,
      revokedAt: null,
    },
    pairCode: ngauNhien(),
    token: null,
  };
  cacTram.unshift(t);
  return t;
}

const tramTheoMa = (request: Request) => {
  const ma = request.headers.get(STATION_TOKEN_HEADER);
  return ma ? cacTram.find((t) => t.token === ma) : undefined;
};

export const tramHandlers = [
  http.post('*/api/sessions/:id/stations', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const sessionId = String(params.id);
    const scope = guardSessionScope(g.user, sessionId, [EVENT_TEAM.OPERATIONS]);
    if (scope) return scope;
    tuDongDongPhien(sessionId);
    const body = await readJson<{ direction?: MovementDirection; label?: string }>(request);
    if (body?.direction !== MOVEMENT_DIRECTION.IN && body?.direction !== MOVEMENT_DIRECTION.OUT) {
      return validationError('Dữ liệu nhập chưa hợp lệ.', { direction: 'Chọn Vào hoặc Ra' });
    }
    if (findSession(sessionId)!.status !== SESSION_STATUS.OPEN) {
      return errorResponse(API_ERROR_CODE.SESSION_CLOSED, 'Phiên check-in đã đóng, không thêm trạm được nữa.');
    }
    const t = taoTram(sessionId, body.direction, body.label?.trim(), g.user.fullName);
    return HttpResponse.json({ station: raNgoai(t), pairCode: t.pairCode }, { status: 201 });
  }),

  http.get('*/api/sessions/:id/stations', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const sessionId = String(params.id);
    const scope = guardSessionScope(g.user, sessionId, [EVENT_TEAM.OPERATIONS]);
    if (scope) return scope;
    return HttpResponse.json(cacTram.filter((t) => t.station.sessionId === sessionId).map(raNgoai));
  }),

  http.post('*/api/sessions/:id/stations/:stationId/revoke', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const scope = guardSessionScope(g.user, String(params.id), [EVENT_TEAM.OPERATIONS]);
    if (scope) return scope;
    const t = cacTram.find((x) => x.station.id === String(params.stationId) && x.station.sessionId === String(params.id));
    if (!t) return notFound('Không tìm thấy trạm.');
    if (!t.station.revokedAt) {
      t.station.revokedAt = bayGio();
      t.pairCode = null;
    }
    return HttpResponse.json(raNgoai(t));
  }),

  http.post('*/api/stations/pair', async ({ request }) => {
    await mockDelay();
    const code = (await readJson<{ code?: string }>(request))?.code?.trim() ?? '';
    if (!code) return validationError('Thiếu mã ghép.', { code: 'Thiếu mã ghép' });
    let t = cacTram.find((x) => x.pairCode === code);
    if (!t && MA_E2E[code]) t = taoTram(SES_MO_MOCK, MA_E2E[code]!, code === 'e2e-ra' ? 'Cửa sau' : 'Cửa phụ', 'e2e');
    if (!t || t.station.revokedAt || t.station.pairedAt) {
      return forbidden('Mã ghép không hợp lệ hoặc đã được dùng — nhờ ban tổ chức tạo mã mới.');
    }
    if (Date.now() > Date.parse(t.station.pairExpiresAt)) return forbidden('Mã ghép đã hết hạn — nhờ ban tổ chức tạo mã mới.');
    t.token = ngauNhien();
    t.pairCode = null;
    t.station.pairedAt = bayGio();
    t.station.lastSeenAt = bayGio();
    return HttpResponse.json({ stationToken: t.token, station: tuXem(t) });
  }),

  http.get('*/api/stations/me', async ({ request }) => {
    await mockDelay();
    const t = tramTheoMa(request);
    if (!t) return forbidden('Trạm không hợp lệ — nhờ ban tổ chức tạo mã mới.');
    tuDongDongPhien(t.station.sessionId);
    return HttpResponse.json(tuXem(t));
  }),

  http.post('*/api/stations/recognize', async ({ request }) => {
    const batDau = Date.now();
    await delayMs(recognizeDelayMs());
    const t = tramTheoMa(request);
    if (!t) return forbidden('Trạm không hợp lệ — nhờ ban tổ chức tạo mã mới.');
    if (t.station.revokedAt) return forbidden('Trạm đã bị gỡ — nhờ ban tổ chức tạo mã mới.');
    t.station.lastSeenAt = bayGio();
    // BR-71: huong theo tram, bo qua `direction` trong body.
    return nhanDienMock(t.station.sessionId, await readJson<ThanNhanDien>(request), t.station.direction, batDau);
  }),
];
