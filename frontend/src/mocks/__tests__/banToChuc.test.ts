import { describe, expect, it } from 'vitest';
import { MANUAL_REASON } from '@/shared/constants/attendance';
import { EVENT_ACCESS, EVENT_TEAM } from '@/shared/constants/events';
import { eventMemberSchema, eventSchema, registrationRowSchema } from '@/shared/schemas';
import { z } from 'zod';
import { ADMIN, dungMayChu, goi, login, QL_CHINH, QL_KHAC } from './mayChu';

dungMayChu();

const QL_OPS = 'quanly.vanhanh@dau.edu.vn';
const QL_GUESTS = 'quanly.moikhach@dau.edu.vn';

describe('T5 — Ma trận quyền ban tổ chức sự kiện', () => {
  type VaiTro = 'LEAD' | 'OPERATIONS' | 'GUESTS' | 'OTHER' | 'ADMIN';

  interface EndpointSpec {
    ten: string;
    duongDan: string;
    phuongThuc: string;
    body?: unknown;
    duocPhep: VaiTro[];
    isDraft?: boolean;
  }

  const DANH_SACH_ENDPOINT: EndpointSpec[] = [
    // --- Xem chi tiết sự kiện ---
    {
      ten: 'GET /events/:id',
      duongDan: '/events/ev-01',
      phuongThuc: 'GET',
      duocPhep: ['LEAD', 'OPERATIONS', 'GUESTS', 'ADMIN'],
    },
    // --- Sửa sự kiện (chỉ Trưởng ban) ---
    {
      ten: 'PATCH /events/:id',
      duongDan: '/events/ev-01',
      phuongThuc: 'PATCH',
      body: {},
      duocPhep: ['LEAD'],
    },
    // --- Công bố sự kiện (chỉ Trưởng ban) ---
    {
      ten: 'POST /events/:id/publish',
      duongDan: '/events/ev-01/publish',
      phuongThuc: 'POST',
      duocPhep: ['LEAD'],
    },
    // --- Xóa bản nháp (chỉ Trưởng ban) ---
    {
      ten: 'DELETE /events/:id',
      duongDan: '/events/ev-01',
      phuongThuc: 'DELETE',
      duocPhep: ['LEAD'],
    },
    // --- Danh sách đăng ký ---
    {
      ten: 'GET /events/:id/registrations',
      duongDan: '/events/ev-01/registrations',
      phuongThuc: 'GET',
      duocPhep: ['LEAD', 'OPERATIONS', 'GUESTS', 'ADMIN'],
    },
    // --- Mở phiên check-in ---
    {
      ten: 'POST /events/:id/session',
      duongDan: '/events/ev-01/session',
      phuongThuc: 'POST',
      duocPhep: ['LEAD', 'OPERATIONS'],
    },
    // --- Xem phiên check-in ---
    {
      ten: 'GET /sessions/:id',
      duongDan: '/sessions/ses-01',
      phuongThuc: 'GET',
      duocPhep: ['LEAD', 'OPERATIONS', 'GUESTS', 'ADMIN'],
    },
    // --- Xem danh sách điểm danh phiên ---
    {
      ten: 'GET /sessions/:id/attendance',
      duongDan: '/sessions/ses-01/attendance',
      phuongThuc: 'GET',
      duocPhep: ['LEAD', 'OPERATIONS', 'GUESTS', 'ADMIN'],
    },
    // --- Điểm danh thủ công ---
    {
      ten: 'POST /sessions/:id/attendance/manual',
      duongDan: '/sessions/ses-01/attendance/manual',
      phuongThuc: 'POST',
      body: {},
      duocPhep: ['LEAD', 'OPERATIONS'],
    },
    // --- Đóng phiên check-in ---
    {
      ten: 'POST /sessions/:id/close',
      duongDan: '/sessions/ses-01/close',
      phuongThuc: 'POST',
      duocPhep: ['LEAD', 'OPERATIONS'],
    },
    // --- Xác nhận phiên (chỉ Trưởng ban) ---
    {
      ten: 'POST /sessions/:id/confirm',
      duongDan: '/sessions/ses-01/confirm',
      phuongThuc: 'POST',
      duocPhep: ['LEAD'],
    },
    // --- Sửa kết quả điểm danh (chỉ Trưởng ban) ---
    {
      ten: 'PATCH /attendance/:recordId',
      duongDan: '/attendance/att-01-001',
      phuongThuc: 'PATCH',
      body: {},
      duocPhep: ['LEAD'],
    },
    // --- Xem lịch sử sửa kết quả ---
    {
      ten: 'GET /attendance/:recordId/changes',
      duongDan: '/attendance/att-01-001/changes',
      phuongThuc: 'GET',
      duocPhep: ['LEAD', 'OPERATIONS', 'GUESTS', 'ADMIN'],
    },
    // --- Nhận diện khuôn mặt (chỉ Trưởng ban và OPERATIONS, KHÔNG cho GUESTS) ---
    {
      ten: 'POST /sessions/:id/recognize',
      duongDan: '/sessions/ses-01/recognize',
      phuongThuc: 'POST',
      body: {},
      duocPhep: ['LEAD', 'OPERATIONS'],
    },
    // --- Xem danh sách chờ xác minh ---
    {
      ten: 'GET /sessions/:id/verifications',
      duongDan: '/sessions/ses-01/verifications',
      phuongThuc: 'GET',
      duocPhep: ['LEAD', 'OPERATIONS', 'GUESTS'],
    },
    // --- Xác minh giấy tờ (match/mismatch) ---
    {
      ten: 'POST /sessions/:id/verifications/:vid/match',
      duongDan: '/sessions/ses-01/verifications/iv-test/match',
      phuongThuc: 'POST',
      duocPhep: ['LEAD', 'OPERATIONS'],
    },
    // --- Thống kê báo cáo sự kiện ---
    {
      ten: 'GET /reports/events/:id',
      duongDan: '/reports/events/ev-01',
      phuongThuc: 'GET',
      duocPhep: ['LEAD', 'OPERATIONS', 'GUESTS', 'ADMIN'],
    },
    // --- Xuất CSV báo cáo sự kiện ---
    {
      ten: 'GET /reports/events/:id/export',
      duongDan: '/reports/events/ev-01/export',
      phuongThuc: 'GET',
      duocPhep: ['LEAD', 'OPERATIONS', 'GUESTS', 'ADMIN'],
    },
    // --- 5 Endpoint thành viên ---
    {
      ten: 'GET /events/:id/members',
      duongDan: '/events/ev-01/members',
      phuongThuc: 'GET',
      duocPhep: ['LEAD', 'OPERATIONS', 'GUESTS', 'ADMIN'],
    },
    {
      ten: 'GET /events/:id/member-candidates',
      duongDan: '/events/ev-01/member-candidates',
      phuongThuc: 'GET',
      duocPhep: ['LEAD'],
    },
    {
      ten: 'POST /events/:id/members',
      duongDan: '/events/ev-01/members',
      phuongThuc: 'POST',
      body: {},
      duocPhep: ['LEAD'],
    },
    {
      ten: 'PATCH /events/:id/members/:memberId',
      duongDan: '/events/ev-01/members/em-01',
      phuongThuc: 'PATCH',
      body: {},
      duocPhep: ['LEAD'],
    },
    {
      ten: 'DELETE /events/:id/members/:memberId',
      duongDan: '/events/ev-01/members/em-01',
      phuongThuc: 'DELETE',
      duocPhep: ['LEAD'],
    },
  ];

  const CAC_VAI_TRO: Array<{ role: VaiTro; email: string }> = [
    { role: 'LEAD', email: QL_CHINH },
    { role: 'OPERATIONS', email: QL_OPS },
    { role: 'GUESTS', email: QL_GUESTS },
    { role: 'OTHER', email: QL_KHAC },
    { role: 'ADMIN', email: ADMIN },
  ];

  for (const ep of DANH_SACH_ENDPOINT) {
    for (const vt of CAC_VAI_TRO) {
      const coQuyen = ep.duocPhep.includes(vt.role);
      const kyVong = coQuyen ? 'được phép (khác 403)' : ep.isDraft && vt.role === 'OTHER' ? '404' : '403';

      it(`${ep.ten} · ${vt.role} -> ${kyVong}`, async () => {
        const { accessToken } = await login(vt.email);
        const res = await goi(accessToken, ep.duongDan, ep.phuongThuc, ep.body);

        if (coQuyen) {
          expect(res.status).not.toBe(403);
        } else if (ep.isDraft && vt.role === 'OTHER') {
          expect(res.status).toBe(404);
        } else {
          expect(res.status).toBe(403);
        }
      });
    }
  }
});

describe('T5 — Nghiệp vụ myAccess và bảo mật dữ liệu ban tổ chức', () => {
  it('myAccess đúng với từng người xem, null ở API công khai và với Admin', async () => {
    // 1. Trưởng ban -> LEAD
    const resLead = await goi((await login(QL_CHINH)).accessToken, '/events/ev-01');
    expect(resLead.status).toBe(200);
    const evLead = eventSchema.parse(await resLead.json());
    expect(evLead.myAccess).toBe(EVENT_ACCESS.LEAD);

    // 2. OPERATIONS -> OPERATIONS
    const resOps = await goi((await login(QL_OPS)).accessToken, '/events/ev-01');
    expect(resOps.status).toBe(200);
    const evOps = eventSchema.parse(await resOps.json());
    expect(evOps.myAccess).toBe(EVENT_ACCESS.OPERATIONS);

    // 3. GUESTS -> GUESTS
    const resGuests = await goi((await login(QL_GUESTS)).accessToken, '/events/ev-01');
    expect(resGuests.status).toBe(200);
    const evGuests = eventSchema.parse(await resGuests.json());
    expect(evGuests.myAccess).toBe(EVENT_ACCESS.GUESTS);

    // 4. Admin -> null
    const resAdmin = await goi((await login(ADMIN)).accessToken, '/events/ev-01');
    expect(resAdmin.status).toBe(200);
    const evAdmin = eventSchema.parse(await resAdmin.json());
    expect(evAdmin.myAccess).toBeNull();

    // 5. Public API -> null
    const resPub = await fetch('http://localhost/api/public/events/ev-01');
    expect(resPub.status).toBe(200);
    const evPub = eventSchema.parse(await resPub.json());
    expect(evPub.myAccess).toBeNull();
  });

  it('OPERATIONS đọc đăng ký thấy email là null; Trưởng ban và GUESTS thấy email', async () => {
    // OPERATIONS
    const resOps = await goi((await login(QL_OPS)).accessToken, '/events/ev-01/registrations');
    expect(resOps.status).toBe(200);
    const rowsOps = z.array(registrationRowSchema).parse(await resOps.json());
    expect(rowsOps.length).toBeGreaterThan(0);
    expect(rowsOps.every((r) => r.email === null)).toBe(true);

    // Trưởng ban
    const resLead = await goi((await login(QL_CHINH)).accessToken, '/events/ev-01/registrations');
    expect(resLead.status).toBe(200);
    const rowsLead = z.array(registrationRowSchema).parse(await resLead.json());
    expect(rowsLead.some((r) => r.email !== null)).toBe(true);

    // GUESTS
    const resGuests = await goi((await login(QL_GUESTS)).accessToken, '/events/ev-01/registrations');
    expect(resGuests.status).toBe(200);
    const rowsGuests = z.array(registrationRowSchema).parse(await resGuests.json());
    expect(rowsGuests.some((r) => r.email !== null)).toBe(true);
  });

  it('bỏ thành viên xong thì request kế tiếp của người đó 403', async () => {
    const leadToken = (await login(QL_CHINH)).accessToken;
    const opsToken = (await login(QL_OPS)).accessToken;

    // Trước khi xóa: OPERATIONS vào được
    const resTruoc = await goi(opsToken, '/events/ev-01');
    expect(resTruoc.status).toBe(200);

    // Trưởng ban xóa em-01
    const delRes = await goi(leadToken, '/events/ev-01/members/em-01', 'DELETE');
    expect(delRes.status).toBe(204);

    // Sau khi xóa: OPERATIONS gọi request kế tiếp bị 403 ngay lập tức
    const resSau = await goi(opsToken, '/events/ev-01');
    expect(resSau.status).toBe(403);
  });

  it('BR-53: thành viên tự check-in thủ công cho mình -> 403', async () => {
    // QL_CHINH cũng là người tham gia ev-01 (organizerUsers[0])
    const { accessToken, user } = await login(QL_CHINH);
    const res = await goi(accessToken, '/sessions/ses-01/attendance/manual', 'POST', {
      participantId: user.id,
      manualReason: MANUAL_REASON.MANUAL_CHOICE,
      reasonNote: 'Tự check-in cho chính mình',
    });
    expect(res.status).toBe(403);
  });
});

describe('T5 — Đường màn hình theo CLAUDE.md mục 12', () => {
  it('đường màn hình OPERATIONS: /organizer/events -> id từ phản hồi -> chi tiết -> ban tổ chức', async () => {
    const { accessToken } = await login(QL_OPS);

    // Bước 1: Lấy danh sách sự kiện
    const resList = await goi(accessToken, '/organizer/events');
    expect(resList.status).toBe(200);
    const events = z.array(eventSchema).parse(await resList.json());
    const ev = events.find((e) => e.id === 'ev-01');
    expect(ev).toBeDefined();

    // Bước 2: Dùng id từ phản hồi gọi chi tiết sự kiện
    const resDetail = await goi(accessToken, `/events/${ev!.id}`);
    expect(resDetail.status).toBe(200);
    const detail = eventSchema.parse(await resDetail.json());
    expect(detail.id).toBe(ev!.id);
    expect(detail.myAccess).toBe(EVENT_ACCESS.OPERATIONS);

    // Bước 3: Xem danh sách thành viên ban tổ chức
    const resMembers = await goi(accessToken, `/events/${detail.id}/members`);
    expect(resMembers.status).toBe(200);
    const members = z.array(eventMemberSchema).parse(await resMembers.json());
    expect(members.length).toBeGreaterThan(0);
  });

  it('đường màn hình Trưởng ban: lấy danh sách thành viên -> memberId -> PATCH -> DELETE', async () => {
    const { accessToken } = await login(QL_CHINH);

    // Bước 1: Lấy danh sách thành viên
    const resMembers = await goi(accessToken, '/events/ev-01/members');
    expect(resMembers.status).toBe(200);
    const members = z.array(eventMemberSchema).parse(await resMembers.json());
    const targetMember = members.find((m) => m.team === EVENT_TEAM.OPERATIONS);
    expect(targetMember).toBeDefined();

    // Bước 2: Đổi nhóm thành viên sang GUESTS
    const patchRes = await goi(accessToken, `/events/ev-01/members/${targetMember!.id}`, 'PATCH', {
      team: EVENT_TEAM.GUESTS,
    });
    expect(patchRes.status).toBe(200);
    const updated = eventMemberSchema.parse(await patchRes.json());
    expect(updated.team).toBe(EVENT_TEAM.GUESTS);

    // Bước 3: Xóa thành viên khỏi ban tổ chức
    const delRes = await goi(accessToken, `/events/ev-01/members/${targetMember!.id}`, 'DELETE');
    expect(delRes.status).toBe(204);

    // Bước 4: Kiểm tra lại danh sách không còn thành viên này
    const resCheck = await goi(accessToken, '/events/ev-01/members');
    const membersCheck = z.array(eventMemberSchema).parse(await resCheck.json());
    expect(membersCheck.some((m) => m.id === targetMember!.id)).toBe(false);
  });
});