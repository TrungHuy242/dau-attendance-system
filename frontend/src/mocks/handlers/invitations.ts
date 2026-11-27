import { HttpResponse, http } from 'msw';
import { ATTENDANCE_STATUS } from '@/shared/constants/attendance';
import { API_ERROR_CODE } from '@/shared/constants/errors';
import {
  EVENT_TEAM,
  INVITATION_STATUS,
  type InvitationStatus,
} from '@/shared/constants/events';
import { ROLE } from '@/shared/constants/roles';
import {
  addInvitationSchema,
  updateInvitationSchema,
  type Invitation,
  type InvitationImportResult,
} from '@/shared/schemas';
import type { InvitationRecord } from '../data';
import { db } from '../db';
import { guard, guardEventScope } from '../session';
import {
  businessRuleViolation,
  errorResponse,
  mockDelay,
  notFound,
  readJson,
  validationError,
} from '../utils';

/**
 * Tính trạng thái khách mời theo thứ tự ưu tiên (docs/08 mục 7, BR-54):
 * GIFT_RECEIVED > ATTENDED > REGISTERED > INVITED.
 * So khớp theo email không phân biệt hoa thường.
 */
export function tinhTrangThaiKhachMoi(email: string, eventId: string): InvitationStatus {
  const em = email.trim().toLowerCase();

  // 1. GIFT_RECEIVED: đã nhận quà trong sự kiện
  const receipts = db.giftReceipts.filter((r) => r.eventId === eventId);
  const giftUserIds = new Set(receipts.map((r) => r.participantId));
  const giftEmails = new Set(
    db.users.filter((u) => giftUserIds.has(u.id)).map((u) => u.email.trim().toLowerCase()),
  );
  if (giftEmails.has(em)) {
    return INVITATION_STATUS.GIFT_RECEIVED;
  }

  // 2. ATTENDED: có mặt (status = 'PRESENT') tại phiên thuộc sự kiện
  const session = db.sessions.find((s) => s.eventId === eventId);
  if (session) {
    const presentUserIds = new Set(
      db.attendance
        .filter((a) => a.sessionId === session.id && a.status === ATTENDANCE_STATUS.PRESENT)
        .map((a) => a.participantId),
    );
    const attendedEmails = new Set(
      db.users.filter((u) => presentUserIds.has(u.id)).map((u) => u.email.trim().toLowerCase()),
    );
    if (attendedEmails.has(em)) {
      return INVITATION_STATUS.ATTENDED;
    }
  }

  // 3. REGISTERED: đã đăng ký (xét SAU ATTENDED — ai có mặt cũng đã đăng ký, xét trước thì ATTENDED không bao giờ hiện)
  const regUserIds = new Set(
    db.registrations.filter((r) => r.eventId === eventId).map((r) => r.participantId),
  );
  const registeredEmails = new Set(
    db.users.filter((u) => regUserIds.has(u.id)).map((u) => u.email.trim().toLowerCase()),
  );
  if (registeredEmails.has(em)) {
    return INVITATION_STATUS.REGISTERED;
  }

  // 4. Mặc định: INVITED
  return INVITATION_STATUS.INVITED;
}

/** Gio VAO dau tien + gio RA neu dang o ngoai (docs/09 muc 7) — khop `lay_gio_vao_ra_theo_email` cua backend. */
function gioVaoRa(email: string, eventId: string): { checkedInAt: string | null; checkedOutAt: string | null } {
  const em = email.trim().toLowerCase();
  const session = db.sessions.find((s) => s.eventId === eventId);
  const u = db.users.find((x) => x.email.trim().toLowerCase() === em);
  const rec =
    session && u
      ? db.attendance.find((a) => a.sessionId === session.id && a.participantId === u.id && a.status === ATTENDANCE_STATUS.PRESENT)
      : undefined;
  return { checkedInAt: rec?.recordedAt ?? null, checkedOutAt: rec?.lastOutAt ?? null };
}

function invitationRa(inv: InvitationRecord, anEmail = false, coGio = false): Invitation {
  return {
    id: inv.id,
    eventId: inv.eventId,
    fullName: inv.fullName,
    email: anEmail ? null : inv.email,
    organization: inv.organization,
    note: inv.note,
    status: tinhTrangThaiKhachMoi(inv.email, inv.eventId),
    createdAt: inv.createdAt,
    updatedAt: inv.updatedAt,
    // Chi danh sach GET tinh gio (nhu backend); phan hoi them / sua de null.
    ...(coGio ? gioVaoRa(inv.email, inv.eventId) : { checkedInAt: null, checkedOutAt: null }),
  };
}

export const invitationHandlers = [
  /** GET /events/:id/invitations — Danh sách khách mời (Trưởng ban, OPERATIONS, GUESTS). OPERATIONS email: null */
  http.get('*/api/events/:id/invitations', async ({ request, params }) => {
    await mockDelay();
    // Route chỉ nhận ROLE_ORGANIZER (Admin không xem -> 403)
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const eventId = String(params.id);
    const scope = guardEventScope(g.user, eventId, [EVENT_TEAM.OPERATIONS, EVENT_TEAM.GUESTS]);
    if (scope) return scope;

    // Kiểm tra có phải thành viên nhóm OPERATIONS không
    const isOps = db.eventMembers.some(
      (m) => m.eventId === eventId && m.userId === g.user.id && m.team === EVENT_TEAM.OPERATIONS,
    );

    const rows = db.invitations
      .filter((i) => i.eventId === eventId)
      .slice()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      .map((inv) => invitationRa(inv, isOps, true));

    return HttpResponse.json(rows);
  }),

  /** POST /events/:id/invitations — Thêm một khách mời (Trưởng ban, GUESTS) */
  http.post('*/api/events/:id/invitations', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const eventId = String(params.id);
    const scope = guardEventScope(g.user, eventId, [EVENT_TEAM.GUESTS]);
    if (scope) return scope;

    const body = await readJson<Record<string, unknown>>(request);
    const parsed = addInvitationSchema.safeParse(body);
    if (!parsed.success) {
      return validationError('Dữ liệu không hợp lệ', parsed.error.flatten().fieldErrors as Record<string, string>);
    }

    const { fullName, email, organization, note } = parsed.data;
    const emLower = email.trim().toLowerCase();

    // Kiểm tra trùng email trong sự kiện (case-insensitive)
    const trungEmail = db.invitations.some(
      (i) => i.eventId === eventId && i.email.trim().toLowerCase() === emLower,
    );
    if (trungEmail) {
      return errorResponse(
        API_ERROR_CODE.CONFLICT,
        'Email này đã có trong danh sách khách mời của sự kiện.',
      );
    }

    const now = new Date().toISOString();
    const newInv: InvitationRecord = {
      id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      eventId,
      fullName: fullName.trim(),
      email: email.trim(),
      organization: organization.trim(),
      note: note ? note.trim() : null,
      createdAt: now,
      updatedAt: now,
    };

    db.invitations.push(newInv);
    return HttpResponse.json(invitationRa(newInv, false), { status: 201 });
  }),

  /** POST /events/:id/invitations/import — Nhập danh sách khách mời tối đa 200 dòng (Trưởng ban, GUESTS) */
  http.post('*/api/events/:id/invitations/import', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const eventId = String(params.id);
    const scope = guardEventScope(g.user, eventId, [EVENT_TEAM.GUESTS]);
    if (scope) return scope;

    const body = await readJson<{ rows?: unknown }>(request);
    if (!body || !Array.isArray(body.rows)) {
      return validationError('Dữ liệu tải lên không hợp lệ.');
    }

    // Quá 200 dòng -> 422 cả request (docs/08 mục 7)
    if (body.rows.length > 200) {
      return businessRuleViolation('Số lượng dòng nhập vượt quá giới hạn 200 dòng.');
    }

    const existingEmails = new Set(
      db.invitations
        .filter((i) => i.eventId === eventId)
        .map((i) => i.email.trim().toLowerCase()),
    );
    const seenInBatch = new Set<string>();

    const skipped: { index: number; email: string; reason: string }[] = [];
    const toCreate: InvitationRecord[] = [];
    const now = new Date().toISOString();

    body.rows.forEach((rowRaw, idx) => {
      const index = idx + 1;
      const row = (rowRaw && typeof rowRaw === 'object' ? rowRaw : {}) as Record<string, unknown>;
      const fullName = String(row.fullName ?? '').trim();
      const email = String(row.email ?? '').trim();
      const organization = String(row.organization ?? '').trim();
      const note = row.note !== undefined && row.note !== null ? String(row.note).trim() : null;

      // 1. Kiểm tra họ tên
      if (!fullName) {
        skipped.push({ index, email, reason: 'Thiếu họ và tên' });
        return;
      }
      if (fullName.length > 255) {
        skipped.push({ index, email, reason: 'Họ và tên quá 255 ký tự' });
        return;
      }

      // 2. Kiểm tra email
      if (!email) {
        skipped.push({ index, email, reason: 'Email không hợp lệ' });
        return;
      }
      if (email.length > 255) {
        skipped.push({ index, email, reason: 'Email quá 255 ký tự' });
        return;
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        skipped.push({ index, email, reason: 'Email không hợp lệ' });
        return;
      }

      // 3. Kiểm tra đơn vị
      if (!organization) {
        skipped.push({ index, email, reason: 'Thiếu đơn vị' });
        return;
      }
      if (organization.length > 255) {
        skipped.push({ index, email, reason: 'Đơn vị quá 255 ký tự' });
        return;
      }

      // 4. Kiểm tra ghi chú
      if (note && note.length > 500) {
        skipped.push({ index, email, reason: 'Ghi chú tối đa 500 ký tự' });
        return;
      }

      const emLower = email.toLowerCase();

      // 5. Kiểm tra trùng email ngay trong lô trước
      if (seenInBatch.has(emLower)) {
        skipped.push({
          index,
          email,
          reason: 'Email trùng lặp trong danh sách nhập', // khop backend import_invitations
        });
        return;
      }

      // 6. Kiểm tra trùng email trong sự kiện
      if (existingEmails.has(emLower)) {
        skipped.push({
          index,
          email,
          reason: 'Email đã tồn tại trong danh sách khách mời', // khop backend import_invitations
        });
        return;
      }

      seenInBatch.add(emLower);
      existingEmails.add(emLower);
      toCreate.push({
        id: `inv-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
        eventId,
        fullName,
        email,
        organization,
        note: note || null,
        createdAt: now,
        updatedAt: now,
      });
    });

    db.invitations.push(...toCreate);

    const result: InvitationImportResult = {
      created: toCreate.length,
      // Khop backend: email dong bo qua viet thuong, rong thi null.
      skipped: skipped.map((k) => ({ ...k, email: k.email.toLowerCase() || null })),
    };
    return HttpResponse.json(result);
  }),

  /** PATCH /events/:id/invitations/:invitationId — Cập nhật khách mời (Trưởng ban, GUESTS) */
  http.patch('*/api/events/:id/invitations/:invitationId', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const eventId = String(params.id);
    const invitationId = String(params.invitationId);
    const scope = guardEventScope(g.user, eventId, [EVENT_TEAM.GUESTS]);
    if (scope) return scope;

    const inv = db.invitations.find((i) => i.id === invitationId && i.eventId === eventId);
    if (!inv) {
      return notFound('Không tìm thấy khách mời.');
    }

    const body = await readJson<Record<string, unknown>>(request);
    const parsed = updateInvitationSchema.safeParse(body);
    if (!parsed.success) {
      return validationError('Dữ liệu không hợp lệ', parsed.error.flatten().fieldErrors as Record<string, string>);
    }

    if (parsed.data.email !== undefined && parsed.data.email !== inv.email) {
      const emLower = parsed.data.email.trim().toLowerCase();
      const trung = db.invitations.some(
        (i) => i.eventId === eventId && i.id !== invitationId && i.email.trim().toLowerCase() === emLower,
      );
      if (trung) {
        return errorResponse(
          API_ERROR_CODE.CONFLICT,
          'Email này đã có trong danh sách khách mời của sự kiện.',
        );
      }
      inv.email = parsed.data.email.trim();
    }

    if (parsed.data.fullName !== undefined) inv.fullName = parsed.data.fullName.trim();
    if (parsed.data.organization !== undefined) inv.organization = parsed.data.organization.trim();
    if (parsed.data.note !== undefined) inv.note = parsed.data.note ? parsed.data.note.trim() : null;
    inv.updatedAt = new Date().toISOString();

    return HttpResponse.json(invitationRa(inv, false));
  }),

  /** DELETE /events/:id/invitations/:invitationId — Xóa khách mời (Trưởng ban, GUESTS) */
  http.delete('*/api/events/:id/invitations/:invitationId', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const eventId = String(params.id);
    const invitationId = String(params.invitationId);
    const scope = guardEventScope(g.user, eventId, [EVENT_TEAM.GUESTS]);
    if (scope) return scope;

    const index = db.invitations.findIndex((i) => i.id === invitationId && i.eventId === eventId);
    if (index === -1) {
      return notFound('Không tìm thấy khách mời.');
    }

    db.invitations.splice(index, 1);
    return new HttpResponse(null, { status: 204 });
  }),
];
