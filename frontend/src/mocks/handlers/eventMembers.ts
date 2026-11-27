import { HttpResponse, http } from 'msw';
import { EVENT_STATUS, EVENT_TEAM, EVENT_TEAM_LABEL, type EventTeam } from '@/shared/constants/events';
import { ROLE } from '@/shared/constants/roles';
import {
  addEventMemberSchema,
  updateEventMemberSchema,
  type EventMember,
  type EventMemberCandidate,
  type User,
} from '@/shared/schemas';
import { eventStatusAt } from '@/shared/utils/events';
import { hasRole, primaryRole } from '@/shared/utils/roles';
import type { EventMemberRecord, EventRecord } from '../data';
import { appendAuditLog, db, findEvent, findUser } from '../db';
import { guard, guardEventScope } from '../session';
import { bayGio } from '../suKien';
import {
  businessRuleViolation,
  errorResponse,
  mockDelay,
  notFound,
  readJson,
  validationError,
} from '../utils';
import { API_ERROR_CODE } from '@/shared/constants/errors';

const audit = (
  user: User,
  action: string,
  targetType: string,
  targetId: string,
  targetLabel: string,
  reason: string | null,
) =>
  appendAuditLog({
    actorName: user.fullName,
    actorRole: primaryRole(user.roles),
    action,
    targetType,
    targetId,
    targetLabel,
    reason,
  });

const nhan = (e: EventRecord) => `${e.code} · ${e.name}`;

/**
 * Backend nhan `team` la chuoi tu do roi tu kiem trong service -> nhom la la 422 (BUSINESS_RULE), khong
 * phai 400. Mock kiem rieng truoc khi parse schema de tra dung ma nhu may chu that.
 */
const nhomHopLe = (v: unknown): v is EventTeam => Object.values(EVENT_TEAM).includes(v as EventTeam);
const NHOM_KHONG_HOP_LE = 'Nhóm ban tổ chức không hợp lệ.';

function memberRa(m: EventMemberRecord): EventMember {
  const u = findUser(m.userId);
  return {
    id: m.id,
    userId: m.userId,
    fullName: u?.fullName ?? '',
    organization: u?.organization ?? '',
    team: m.team,
    addedAt: m.addedAt,
  };
}

/** BR-51 sua: dang hoat dong, khong phai khach, khong phai Admin (Truong ban loai rieng). Khop `_hop_le_lam_thanh_vien`. */
const hopLeLamThanhVien = (u: User) => u.isActive && !u.isGuest && !hasRole(u, ROLE.ADMIN);

export const eventMemberHandlers = [
  /** GET /events/:id/members — Danh sách thành viên ban tổ chức sự kiện */
  http.get('*/api/events/:id/members', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER, ROLE.ADMIN]);
    if (!g.ok) return g.response;
    const eventId = String(params.id);
    const scope = guardEventScope(g.user, eventId, [EVENT_TEAM.OPERATIONS, EVENT_TEAM.GUESTS]);
    if (scope) return scope;

    const rows = db.eventMembers
      .filter((m) => m.eventId === eventId)
      .slice()
      .sort((a, b) => a.addedAt.localeCompare(b.addedAt))
      .map(memberRa);
    return HttpResponse.json(rows);
  }),

  /** GET /events/:id/member-candidates?search= — Tìm ứng viên thêm vào ban tổ chức (BR-51) */
  http.get('*/api/events/:id/member-candidates', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const eventId = String(params.id);
    const scope = guardEventScope(g.user, eventId);
    if (scope) return scope;

    const e = findEvent(eventId)!;
    const url = new URL(request.url);
    const q = (url.searchParams.get('search') ?? '').trim().toLowerCase();

    const existingMemberUserIds = new Set(
      db.eventMembers.filter((m) => m.eventId === eventId).map((m) => m.userId),
    );

    const candidates: EventMemberCandidate[] = db.users
      .filter((u) => {
        // BR-51 sua (docs/09 muc 6): tai khoan truong cap (ca sinh vien), khong phai khach, khong phai Admin.
        if (!hopLeLamThanhVien(u)) return false;
        if (u.id === e.organizerId) return false;
        if (existingMemberUserIds.has(u.id)) return false;
        if (q) {
          const nameMatch = u.fullName.toLowerCase().includes(q);
          const emailMatch = u.email.toLowerCase().includes(q);
          const orgMatch = u.organization.toLowerCase().includes(q);
          const mssvMatch = (u.studentCode ?? '').toLowerCase().includes(q);
          return nameMatch || emailMatch || orgMatch || mssvMatch;
        }
        return true;
      })
      // Khop backend: xep theo ho ten roi id, cat 20 dong (BR-51).
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi') || a.id.localeCompare(b.id))
      .slice(0, 20)
      .map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        organization: u.organization,
        studentCode: u.studentCode,
      }));

    return HttpResponse.json(candidates);
  }),

  /** POST /events/:id/members — Thêm thành viên vào ban tổ chức sự kiện */
  http.post('*/api/events/:id/members', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const eventId = String(params.id);
    const scope = guardEventScope(g.user, eventId);
    if (scope) return scope;

    const e = findEvent(eventId)!;
    if (eventStatusAt(e, Date.now()) === EVENT_STATUS.ENDED) {
      return businessRuleViolation('Sự kiện đã kết thúc, không thể thay đổi ban tổ chức.');
    }

    const raw = await readJson<{ team?: unknown }>(request);
    if (raw && typeof raw === 'object' && 'team' in raw && !nhomHopLe(raw.team)) {
      return businessRuleViolation(NHOM_KHONG_HOP_LE);
    }
    const parsed = addEventMemberSchema.safeParse(raw);
    if (!parsed.success) {
      const details: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        details[String(issue.path[0] ?? 'body')] = issue.message;
      }
      return validationError('Dữ liệu không hợp lệ.', details);
    }

    const { userId, team } = parsed.data;
    const targetUser = findUser(userId);
    if (!targetUser || !hopLeLamThanhVien(targetUser)) {
      return businessRuleViolation('Người dùng không hợp lệ hoặc không có quyền quản lý.');
    }

    if (targetUser.id === e.organizerId) {
      return businessRuleViolation('Trưởng ban đã có toàn quyền, không thể thêm vào nhóm.');
    }

    const isAlreadyMember = db.eventMembers.some(
      (m) => m.eventId === eventId && m.userId === userId,
    );
    if (isAlreadyMember) {
      return errorResponse(API_ERROR_CODE.CONFLICT, 'Người này đã là thành viên ban tổ chức sự kiện.');
    }

    const newMember: EventMemberRecord = {
      id: `em-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      eventId,
      userId,
      team,
      addedById: g.user.id,
      addedAt: bayGio(),
    };
    db.eventMembers.push(newMember);

    audit(g.user, 'EVENT_MEMBER_ADD', 'Event', e.id, nhan(e), `Thêm ${targetUser.fullName} vào ${EVENT_TEAM_LABEL[team]}`);
    return HttpResponse.json(memberRa(newMember), { status: 201 });
  }),

  /** PATCH /events/:id/members/:memberId — Đổi nhóm thành viên ban tổ chức */
  http.patch('*/api/events/:id/members/:memberId', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const eventId = String(params.id);
    const scope = guardEventScope(g.user, eventId);
    if (scope) return scope;

    const e = findEvent(eventId)!;
    if (eventStatusAt(e, Date.now()) === EVENT_STATUS.ENDED) {
      return businessRuleViolation('Sự kiện đã kết thúc, không thể thay đổi ban tổ chức.');
    }

    const memberId = String(params.memberId);
    const member = db.eventMembers.find((m) => m.id === memberId && m.eventId === eventId);
    if (!member) {
      return notFound('Không tìm thấy thành viên trong ban tổ chức sự kiện.');
    }

    const raw = await readJson<{ team?: unknown }>(request);
    if (raw && typeof raw === 'object' && 'team' in raw && !nhomHopLe(raw.team)) {
      return businessRuleViolation(NHOM_KHONG_HOP_LE);
    }
    const parsed = updateEventMemberSchema.safeParse(raw);
    if (!parsed.success) {
      const details: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        details[String(issue.path[0] ?? 'body')] = issue.message;
      }
      return validationError('Dữ liệu không hợp lệ.', details);
    }

    member.team = parsed.data.team;
    audit(g.user, 'EVENT_MEMBER_UPDATE', 'Event', e.id, nhan(e), `Đổi ${findUser(member.userId)?.fullName ?? ''} sang ${EVENT_TEAM_LABEL[member.team]}`);
    return HttpResponse.json(memberRa(member));
  }),

  /** DELETE /events/:id/members/:memberId — Xóa thành viên khỏi ban tổ chức */
  http.delete('*/api/events/:id/members/:memberId', async ({ request, params }) => {
    await mockDelay();
    const g = guard(request, [ROLE.ORGANIZER]);
    if (!g.ok) return g.response;
    const eventId = String(params.id);
    const scope = guardEventScope(g.user, eventId);
    if (scope) return scope;

    const e = findEvent(eventId)!;
    if (eventStatusAt(e, Date.now()) === EVENT_STATUS.ENDED) {
      return businessRuleViolation('Sự kiện đã kết thúc, không thể thay đổi ban tổ chức.');
    }

    const memberId = String(params.memberId);
    const member = db.eventMembers.find((m) => m.id === memberId && m.eventId === eventId);
    if (!member) {
      return notFound('Không tìm thấy thành viên trong ban tổ chức sự kiện.');
    }

    db.eventMembers = db.eventMembers.filter((m) => m.id !== memberId);
    audit(g.user, 'EVENT_MEMBER_REMOVE', 'Event', e.id, nhan(e), `Xóa ${findUser(member.userId)?.fullName ?? ''} khỏi ban tổ chức`);
    return new HttpResponse(null, { status: 204 });
  }),
];
