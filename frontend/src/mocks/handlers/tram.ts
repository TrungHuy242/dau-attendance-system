import { HttpResponse, http } from 'msw';
import {
  LIVENESS_MODE_LABEL,
  MOVEMENT_DIRECTION,
  SESSION_STATUS,
  type LivenessMode,
  type MovementDirection,
} from '@/shared/constants/attendance';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { EVENT_TEAM } from '@/shared/constants/events';
import { ROLE } from '@/shared/constants/roles';
import { STATION_PAIR_TTL_MINUTES, STATION_STATUS, STATION_TOKEN_HEADER, type StationStatus } from '@/shared/constants/station';
import { RECOGNIZE_OUTCOME, type RecognizeOutcome } from '@/shared/constants/recognition';
import type { Station, StationSelf } from '@/shared/schemas';
import { primaryRole } from '@/shared/utils/roles';
import { appendAuditLog, db, findEvent, findSession } from '../db';
import { SESSION_OPEN_ID as SES_MO_MOCK } from '../data/events';
import { guard, guardSessionScope } from '../session';
import { bayGio, tuDongDongPhien } from '../suKien';
import { delayMs, errorResponse, forbidden, mockDelay, notFound, readJson, validationError } from '../utils';
import { recognizeDelayMs } from '../scenario';
import { docThanNhanDien, nhanDienMock } from './recognize';
import { MSG_CHI_CHECK_IN, nhatKyLuot } from './raVao';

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
  /** Khung hinh moi nhat tram gui (base64, khong tien to) + luc nhan — khop bo nho khung_hinh_tram cua backend. */
  khung: { b64: string; luc: number } | null;
}

/** Qua so giay nay khong co khung moi thi coi nhu khong co (khop HET_HAN_GIAY cua backend). */
const HET_HAN_KHUNG_MS = 15_000;
const coKhung = (t: TramMock) => t.khung !== null && Date.now() - t.khung.luc <= HET_HAN_KHUNG_MS;

const cacTram: TramMock[] = [];
const MA_E2E: Record<string, MovementDirection> = { 'e2e-ra': MOVEMENT_DIRECTION.OUT, 'e2e-vao': MOVEMENT_DIRECTION.IN };

const ngauNhien = () => crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');

function trangThai(t: TramMock): StationStatus {
  if (t.station.revokedAt) return STATION_STATUS.REVOKED;
  if (t.station.pairedAt) return STATION_STATUS.ACTIVE;
  return Date.now() <= Date.parse(t.station.pairExpiresAt) ? STATION_STATUS.WAITING : STATION_STATUS.EXPIRED;
}

const raNgoai = (t: TramMock): Station => ({
  ...t.station,
  status: trangThai(t),
  online: trangThai(t) === STATION_STATUS.ACTIVE,
  hasFrame: trangThai(t) === STATION_STATUS.ACTIVE && coKhung(t),
});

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
    livenessMode: t.station.direction === MOVEMENT_DIRECTION.OUT ? phien.livenessModeOut : phien.livenessModeIn,
  };
}

function taoTram(sessionId: string, direction: MovementDirection, label: string | undefined, nguoiTao: string): TramMock {
  const t: TramMock = {
    station: {
      id: crypto.randomUUID(), // dung 36 ky tu nhu uuid cua backend (luong xem truc tiep dung 36 byte ma tram)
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
      lastResult: null,
      hasFrame: false,
    },
    pairCode: ngauNhien(),
    token: null,
    khung: null,
  };
  cacTram.unshift(t);
  return t;
}

/** Ma tram con hieu luc -> tram (cho luong xem truc tiep WebSocket gia lap, docs/09 BR-78). */
export const tramConHieuLuc = (ma: string) => cacTram.find((t) => t.token === ma && !t.station.revokedAt)?.station;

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
    if (body.direction === MOVEMENT_DIRECTION.OUT && !findSession(sessionId)!.checkoutEnabled) {
      return errorResponse(API_ERROR_CODE.BUSINESS_RULE_VIOLATION, MSG_CHI_CHECK_IN); // BR-79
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
    // BR-76: go tram la bo ngay khung hinh + ket qua dang giu.
    t.khung = null;
    t.station.lastResult = null;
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
    const than = await docThanNhanDien(request);
    // BR-76: giu khung moi nhat cho man quan ly.
    const b64 = (than?.imageBase64 ?? '').replace(/^data:[^,]*,/, '');
    if (b64) t.khung = { b64, luc: Date.now() };
    // BR-71: huong theo tram, bo qua `direction` trong body.
    const res = await nhanDienMock(t.station.sessionId, than, t.station.direction, batDau);
    const kq = (await res.clone().json()) as { outcome?: RecognizeOutcome; participant?: { fullName: string; organization: string } | null };
    if (kq.outcome && kq.outcome !== RECOGNIZE_OUTCOME.CHALLENGE_PENDING) {
      t.station.lastResult = {
        outcome: kq.outcome,
        fullName: kq.participant?.fullName ?? null,
        organization: kq.participant?.organization ?? null,
        at: bayGio(),
      };
    }
    return res;
  }),

  /** GET /sessions/:id/stations/:stationId/frame — khung hinh moi nhat cua tram (BR-76). Truong ban + Nhom Check-in. */
  http.get('*/api/sessions/:id/stations/:stationId/frame', async ({ request, params }) => {
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const scope = guardSessionScope(g.user, String(params.id), [EVENT_TEAM.OPERATIONS]);
    if (scope) return scope;
    const t = cacTram.find((x) => x.station.id === String(params.stationId) && x.station.sessionId === String(params.id));
    if (!t) return notFound('Không tìm thấy trạm.');
    if (t.station.revokedAt || !coKhung(t)) return notFound('Trạm chưa gửi hình nào gần đây.');
    const bytes = Uint8Array.from(atob(t.khung!.b64), (c) => c.charCodeAt(0));
    return new HttpResponse(bytes, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' } });
  }),

  /** PUT /sessions/:id/checkout — Truong ban bat / tat theo doi check-out (BR-79). Da co luot ra / con tram RA -> 409. */
  http.put('*/api/sessions/:id/checkout', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const sessionId = String(params.id);
    const scope = guardSessionScope(g.user, sessionId); // chi Truong ban, khop backend
    if (scope) return scope;
    tuDongDongPhien(sessionId);
    const body = await readJson<{ enabled?: boolean }>(request);
    if (typeof body?.enabled !== 'boolean') return validationError('Dữ liệu nhập chưa hợp lệ.', { enabled: 'Bắt buộc' });
    const phien = findSession(sessionId)!;
    if (phien.status === SESSION_STATUS.CONFIRMED) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Phiên đã xác nhận, không đổi cài đặt camera được nữa.');
    }
    if (phien.checkoutEnabled === body.enabled) return HttpResponse.json(phien);
    if (!body.enabled) {
      const banGhi = new Set(db.attendance.filter((a) => a.sessionId === sessionId).map((a) => a.id));
      const soLuotRa = nhatKyLuot.filter((l) => banGhi.has(l.recordId) && l.direction === MOVEMENT_DIRECTION.OUT).length;
      if (soLuotRa > 0) return errorResponse(API_ERROR_CODE.CONFLICT, `Đã có ${soLuotRa} lượt ra — không tắt check-out được nữa.`);
      const conTramRa = cacTram.some(
        (t) => t.station.sessionId === sessionId && t.station.direction === MOVEMENT_DIRECTION.OUT && trangThai(t) !== STATION_STATUS.REVOKED && trangThai(t) !== STATION_STATUS.EXPIRED,
      );
      if (conTramRa) return errorResponse(API_ERROR_CODE.CONFLICT, 'Còn trạm cửa RA chưa gỡ — gỡ trạm đó trước khi tắt check-out.');
    }
    phien.checkoutEnabled = body.enabled;
    appendAuditLog({
      action: 'SESSION_CHECKOUT_CHANGE',
      actorName: g.user.fullName,
      actorRole: primaryRole(g.user.roles),
      targetType: 'Session',
      targetId: phien.id,
      targetLabel: `${phien.eventCode} · ${phien.eventName}`,
      reason: body.enabled ? 'Bật check-out (theo dõi ra / vào)' : 'Tắt check-out (chỉ check-in)',
    });
    return HttpResponse.json(phien);
  }),

  /** PUT /sessions/:id/liveness — Truong ban doi che do chong gia mao mot cua (BR-74, BR-77). */
  http.put('*/api/sessions/:id/liveness', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const sessionId = String(params.id);
    // Khong truyen nhom nao: chi Truong ban (thanh vien moi nhom -> 403), khop backend.
    const scope = guardSessionScope(g.user, sessionId);
    if (scope) return scope;
    tuDongDongPhien(sessionId);
    const body = await readJson<{ direction?: MovementDirection; mode?: LivenessMode }>(request);
    const cheDo = body?.mode;
    if ((body?.direction !== MOVEMENT_DIRECTION.IN && body?.direction !== MOVEMENT_DIRECTION.OUT) || !cheDo || !(cheDo in LIVENESS_MODE_LABEL)) {
      return validationError('Dữ liệu nhập chưa hợp lệ.', { direction: 'Chọn Vào hoặc Ra' });
    }
    const phien = findSession(sessionId)!;
    if (phien.status === SESSION_STATUS.CONFIRMED) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Phiên đã xác nhận, không đổi cài đặt camera được nữa.');
    }
    const ra = body.direction === MOVEMENT_DIRECTION.OUT;
    if ((ra ? phien.livenessModeOut : phien.livenessModeIn) !== cheDo) {
      if (ra) phien.livenessModeOut = cheDo;
      else phien.livenessModeIn = cheDo;
      appendAuditLog({
        action: 'SESSION_LIVENESS_CHANGE',
        actorName: g.user.fullName,
        actorRole: primaryRole(g.user.roles),
        targetType: 'Session',
        targetId: phien.id,
        targetLabel: `${phien.eventCode} · ${phien.eventName}`,
        reason: `Chống giả mạo cửa ${ra ? 'RA' : 'VÀO'}: ${LIVENESS_MODE_LABEL[cheDo]}`,
      });
    }
    return HttpResponse.json(phien);
  }),
];
