import { HttpResponse, http } from 'msw';
import { ATTENDANCE_STATUS, type AttendanceStatus } from '@/shared/constants/attendance';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import { EVENT_TEAM } from '@/shared/constants/events';
import { ROLE } from '@/shared/constants/roles';
import {
  giveGiftSchema,
  revokeGiftSchema,
  type GiftList,
  type GiftRow,
} from '@/shared/schemas';
import type { GiftReceiptRecord } from '../data';
import { primaryRole } from '@/shared/utils/roles';
import { appendAuditLog, db, findEvent, findUser } from '../db';
import { guard, guardEventScope } from '../session';
import {
  businessRuleViolation,
  errorResponse,
  mockDelay,
  notFound,
  readJson,
  validationError,
} from '../utils';

/** Định dạng giờ Việt Nam cho câu báo lỗi (khớp backend astimezone(VN_TZ).strftime("%H:%M %d/%m/%Y")). */
function dinhDangGioVn(isoStr: string): string {
  const d = new Date(isoStr);
  const utc = d.getTime() + d.getTimezoneOffset() * 60000;
  const vn = new Date(utc + 7 * 3600000);
  const hh = String(vn.getHours()).padStart(2, '0');
  const mm = String(vn.getMinutes()).padStart(2, '0');
  const dd = String(vn.getDate()).padStart(2, '0');
  const MM = String(vn.getMonth() + 1).padStart(2, '0');
  const yyyy = vn.getFullYear();
  return `${hh}:${mm} ${dd}/${MM}/${yyyy}`;
}

export const giftHandlers = [
  /** GET /events/:id/gifts — Danh sách quà tặng sự kiện (Trưởng ban, GUESTS) */
  http.get('*/api/events/:id/gifts', async ({ request, params }) => {
    await mockDelay();
    // Route chỉ nhận ROLE_ORGANIZER (Admin không có quyền -> 403)
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const eventId = String(params.id);
    const scope = guardEventScope(g.user, eventId, [EVENT_TEAM.GUESTS]);
    if (scope) return scope;

    const event = findEvent(eventId);
    if (!event) return notFound('Không tìm thấy sự kiện.');

    // Sự kiện chưa bật quà: trả 200 với summary quantity=null, given=0, remaining=null và rows rỗng (docs/08 mục 7)
    if (!event.hasGifts) {
      const emptyRes: GiftList = {
        summary: { quantity: null, given: 0, remaining: null },
        rows: [],
      };
      return HttpResponse.json(emptyRes);
    }

    const receipts = db.giftReceipts.filter((r) => r.eventId === eventId);
    const receiptMap = new Map(receipts.map((r) => [r.participantId, r]));
    const daPhat = receipts.length;
    const quantity = event.giftQuantity;
    const remaining = quantity !== null ? quantity - daPhat : null;

    const session = db.sessions.find((s) => s.eventId === eventId);
    const statusMap = new Map<string, AttendanceStatus>();
    const presentPids = new Set<string>();

    if (session) {
      const attRecords = db.attendance.filter((a) => a.sessionId === session.id);
      attRecords.forEach((a) => {
        statusMap.set(a.participantId, a.status);
        if (a.status === ATTENDANCE_STATUS.PRESENT) {
          presentPids.add(a.participantId);
        }
      });
    }

    // Khop backend get_event_gifts: rows = nguoi PRESENT ∪ nguoi da nhan qua. Nguoi vang CHUA nhan qua
    // khong co dong; dong "Vang" chi xuat hien khi da nhan qua roi bi sua thanh vang (docs/08 #14).
    const allPids = new Set([...presentPids, ...receiptMap.keys()]);

    const rows: GiftRow[] = [];
    allPids.forEach((pid) => {
      const u = findUser(pid);
      if (!u) return;
      const receipt = receiptMap.get(pid);
      const attStatus = statusMap.get(pid) ?? ATTENDANCE_STATUS.ABSENT;

      rows.push({
        participantId: u.id,
        fullName: u.fullName,
        organization: u.organization,
        isGuest: u.isGuest,
        attendanceStatus: attStatus,
        giftReceived: !!receipt,
        givenAt: receipt?.givenAt ?? null,
        givenByName: receipt?.givenByName ?? null,
      });
    });

    // Sắp xếp: chưa nhận trước (giftReceived = false trước true), rồi theo fullName, rồi participantId
    rows.sort((a, b) => {
      if (a.giftReceived !== b.giftReceived) {
        return a.giftReceived ? 1 : -1;
      }
      const nameCmp = a.fullName.localeCompare(b.fullName, 'vi');
      if (nameCmp !== 0) return nameCmp;
      return a.participantId.localeCompare(b.participantId);
    });

    const result: GiftList = {
      summary: {
        quantity,
        given: daPhat,
        remaining,
      },
      rows,
    };
    return HttpResponse.json(result);
  }),

  /** POST /events/:id/gifts — Đánh dấu phát quà cho người tham gia (Trưởng ban, GUESTS) */
  http.post('*/api/events/:id/gifts', async ({ request, params }) => {
    await mockDelay();
    // 1. Phạm vi và quyền: Trưởng ban hoặc GUESTS (403)
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const eventId = String(params.id);
    const scope = guardEventScope(g.user, eventId, [EVENT_TEAM.GUESTS]);
    if (scope) return scope;

    const event = findEvent(eventId);
    if (!event) return notFound('Không tìm thấy sự kiện.');

    const body = await readJson<Record<string, unknown>>(request);
    const parsed = giveGiftSchema.safeParse(body);
    if (!parsed.success) {
      return validationError('Dữ liệu không hợp lệ', parsed.error.flatten().fieldErrors as Record<string, string>);
    }

    const { participantId } = parsed.data;

    // 2. Sự kiện chưa bật quà -> 422
    if (!event.hasGifts) {
      return businessRuleViolation('Sự kiện chưa bật tính năng quà tặng.');
    }

    // 3. BR-53: participantId là chính người gọi -> 403
    if (participantId === g.user.id) {
      return errorResponse(API_ERROR_CODE.FORBIDDEN, 'Không được tự phát quà cho chính mình.');
    }

    // 4. Không có bản ghi PRESENT của phiên thuộc sự kiện -> 422
    const session = db.sessions.find((s) => s.eventId === eventId);
    if (!session) {
      return businessRuleViolation('Người này chưa check-in.');
    }
    const hasPresent = db.attendance.some(
      (a) => a.sessionId === session.id && a.participantId === participantId && a.status === ATTENDANCE_STATUS.PRESENT,
    );
    if (!hasPresent) {
      return businessRuleViolation('Người này chưa check-in.');
    }

    // 5. Đã nhận -> 409 kèm giờ nhận
    const existing = db.giftReceipts.find(
      (r) => r.eventId === eventId && r.participantId === participantId,
    );
    if (existing) {
      const gioNhan = dinhDangGioVn(existing.givenAt);
      return errorResponse(API_ERROR_CODE.CONFLICT, `Đã nhận quà lúc ${gioNhan}.`);
    }

    // 6. Có gift_quantity và đã phát đủ -> 409 "Đã phát hết quà."
    if (event.giftQuantity !== null) {
      const daPhat = db.giftReceipts.filter((r) => r.eventId === eventId).length;
      if (daPhat >= event.giftQuantity) {
        return errorResponse(API_ERROR_CODE.CONFLICT, 'Đã phát hết quà.');
      }
    }

    // 7. Ghi nhận receipt và nhật ký GIFT_GIVE
    const participant = findUser(participantId);
    if (!participant) {
      return notFound('Người tham gia không tồn tại.');
    }

    const now = new Date().toISOString();
    const newReceipt: GiftReceiptRecord = {
      id: `gift-rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      eventId,
      participantId,
      givenById: g.user.id,
      givenByName: g.user.fullName,
      givenAt: now,
    };
    db.giftReceipts.push(newReceipt);

    appendAuditLog({
      actorName: g.user.fullName,
      actorRole: primaryRole(g.user.roles),
      action: 'GIFT_GIVE',
      targetType: 'Event',
      targetId: event.id,
      targetLabel: `${event.code} · ${event.name}`,
      reason: `Phát quà cho ${participant.fullName}`,
    });

    return new HttpResponse(null, { status: 201 });
  }),

  /** DELETE /events/:id/gifts/:participantId — Thu hồi/bỏ đánh dấu nhận quà (Trưởng ban, GUESTS) */
  http.delete('*/api/events/:id/gifts/:participantId', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const eventId = String(params.id);
    const participantId = String(params.participantId);
    const scope = guardEventScope(g.user, eventId, [EVENT_TEAM.GUESTS]);
    if (scope) return scope;

    const event = findEvent(eventId);
    if (!event) return notFound('Không tìm thấy sự kiện.');

    const body = await readJson<Record<string, unknown>>(request);
    const parsed = revokeGiftSchema.safeParse(body);
    if (!parsed.success) {
      return validationError('Lý do không hợp lệ', parsed.error.flatten().fieldErrors as Record<string, string>);
    }

    const recIdx = db.giftReceipts.findIndex(
      (r) => r.eventId === eventId && r.participantId === participantId,
    );
    if (recIdx === -1) {
      return notFound('Người này chưa nhận quà.');
    }

    const receipt = db.giftReceipts[recIdx]!;
    const participant = findUser(participantId);
    const tenNguoiNhan = participant ? participant.fullName : receipt.participantId;

    db.giftReceipts.splice(recIdx, 1);

    appendAuditLog({
      actorName: g.user.fullName,
      actorRole: primaryRole(g.user.roles),
      action: 'GIFT_REVOKE',
      targetType: 'Event',
      targetId: event.id,
      targetLabel: `${event.code} · ${event.name}`,
      reason: `${tenNguoiNhan}: ${parsed.data.reason.trim()}`,
    });

    return new HttpResponse(null, { status: 204 });
  }),
];
