import { describe, expect, it } from 'vitest';
import { MANUAL_REASON } from '@/shared/constants/attendance';
import { INVITATION_STATUS } from '@/shared/constants/events';
import {
  auditLogSchema,
  eventSchema,
  giftListSchema,
  invitationImportResultSchema,
  invitationSchema,
} from '@/shared/schemas';
import { z } from 'zod';
import { ADMIN, dungMayChu, goi, login, QL_CHINH, QL_KHAC } from './mayChu';

dungMayChu();

const QL_OPS = 'quanly.vanhanh@dau.edu.vn';
const QL_GUESTS = 'quanly.moikhach@dau.edu.vn';

describe('T6a — Ma trận quyền Khách mời và Quà tặng (5 tư cách × 8 endpoint)', () => {
  type VaiTro = 'LEAD' | 'OPERATIONS' | 'GUESTS' | 'OTHER' | 'ADMIN';

  interface EndpointSpec {
    ten: string;
    duongDan: string;
    phuongThuc: string;
    body?: unknown;
    duocPhep: VaiTro[];
  }

  const DANH_SACH_ENDPOINT: EndpointSpec[] = [
    // 1. GET /events/:id/invitations (Trưởng ban, OPERATIONS, GUESTS)
    {
      ten: 'GET /events/:id/invitations',
      duongDan: '/events/ev-01/invitations',
      phuongThuc: 'GET',
      duocPhep: ['LEAD', 'OPERATIONS', 'GUESTS'],
    },
    // 2. POST /events/:id/invitations (Trưởng ban, GUESTS)
    {
      ten: 'POST /events/:id/invitations',
      duongDan: '/events/ev-01/invitations',
      phuongThuc: 'POST',
      body: {
        fullName: 'Khách Ma Trận',
        email: 'matran.km@truong-ngoai.test',
        organization: 'Đơn vị Kiểm thử',
      },
      duocPhep: ['LEAD', 'GUESTS'],
    },
    // 3. POST /events/:id/invitations/import (Trưởng ban, GUESTS)
    {
      ten: 'POST /events/:id/invitations/import',
      duongDan: '/events/ev-01/invitations/import',
      phuongThuc: 'POST',
      body: {
        rows: [
          {
            fullName: 'Khách Import',
            email: 'import.km@truong-ngoai.test',
            organization: 'Đơn vị Test',
          },
        ],
      },
      duocPhep: ['LEAD', 'GUESTS'],
    },
    // 4. PATCH /events/:id/invitations/:invitationId (Trưởng ban, GUESTS)
    {
      ten: 'PATCH /events/:id/invitations/:invitationId',
      duongDan: '/events/ev-01/invitations/inv-01',
      phuongThuc: 'PATCH',
      body: { note: 'Ghi chú ma trận quyền' },
      duocPhep: ['LEAD', 'GUESTS'],
    },
    // 5. DELETE /events/:id/invitations/:invitationId (Trưởng ban, GUESTS)
    {
      ten: 'DELETE /events/:id/invitations/:invitationId',
      duongDan: '/events/ev-01/invitations/inv-06',
      phuongThuc: 'DELETE',
      duocPhep: ['LEAD', 'GUESTS'],
    },
    // 6. GET /events/:id/gifts (Trưởng ban, GUESTS)
    {
      ten: 'GET /events/:id/gifts',
      duongDan: '/events/ev-01/gifts',
      phuongThuc: 'GET',
      duocPhep: ['LEAD', 'GUESTS'],
    },
    // 7. POST /events/:id/gifts (Trưởng ban, GUESTS)
    {
      ten: 'POST /events/:id/gifts',
      duongDan: '/events/ev-01/gifts',
      phuongThuc: 'POST',
      body: { participantId: 'u-sv-002' },
      duocPhep: ['LEAD', 'GUESTS'],
    },
    // 8. DELETE /events/:id/gifts/:participantId (Trưởng ban, GUESTS)
    {
      ten: 'DELETE /events/:id/gifts/:participantId',
      duongDan: '/events/ev-01/gifts/u-sv-001',
      phuongThuc: 'DELETE',
      body: { reason: 'Thu hồi quà trong bài kiểm tra ma trận quyền' },
      duocPhep: ['LEAD', 'GUESTS'],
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
      const kyVong = coQuyen ? 'được phép (khác 403)' : '403';

      it(`${ep.ten} · ${vt.role} -> ${kyVong}`, async () => {
        const { accessToken } = await login(vt.email);
        const res = await goi(accessToken, ep.duongDan, ep.phuongThuc, ep.body);

        if (coQuyen) {
          expect(res.status).not.toBe(403);
        } else {
          expect(res.status).toBe(403);
        }
      });
    }
  }
});

describe('T6a — 4 mốc trạng thái khách mời qua luồng thật (docs/08 #9)', () => {
  it('INVITED -> REGISTERED -> ATTENDED -> GIFT_RECEIVED (email hoa thường)', async () => {
    const guestsToken = (await login(QL_GUESTS)).accessToken;
    const opsToken = (await login(QL_OPS)).accessToken;

    // Sinh viên u-sv-050 chưa đăng ký ev-01
    const targetEmail = 'sv.2100000050@dau.edu.vn';
    const emailHoa = 'SV.2100000050@DAU.EDU.VN';

    // Mốc 1: Thêm khách mời bằng email VIẾT HOA -> INVITED
    const addRes = await goi(guestsToken, '/events/ev-01/invitations', 'POST', {
      fullName: 'Sinh Viên Kiểm Thử Mốc',
      email: emailHoa,
      organization: 'Khoa CNTT',
      note: 'Thử 4 mốc',
    });
    expect(addRes.status).toBe(201);
    const addedInv = invitationSchema.parse(await addRes.json());
    expect(addedInv.status).toBe(INVITATION_STATUS.INVITED);

    // Đọc lại qua GET /events/:id/invitations
    const listRes1 = await goi(guestsToken, '/events/ev-01/invitations');
    expect(listRes1.status).toBe(200);
    const list1 = z.array(invitationSchema).parse(await listRes1.json());
    const inv1 = list1.find((i) => i.id === addedInv.id);
    expect(inv1).toBeDefined();
    expect(inv1!.status).toBe(INVITATION_STATUS.INVITED);

    // Mốc 2: Sinh viên đó đăng ký qua API người tham gia -> REGISTERED
    const svToken = (await login(targetEmail)).accessToken;
    const regRes = await goi(svToken, '/events/ev-01/registrations', 'POST');
    expect(regRes.status).toBe(201);

    // Đọc lại qua GET /events/:id/invitations -> REGISTERED
    const listRes2 = await goi(guestsToken, '/events/ev-01/invitations');
    const list2 = z.array(invitationSchema).parse(await listRes2.json());
    const inv2 = list2.find((i) => i.id === addedInv.id);
    expect(inv2!.status).toBe(INVITATION_STATUS.REGISTERED);

    // Mốc 3: Check-in thủ công cho sinh viên đó -> ATTENDED
    const manualRes = await goi(opsToken, '/sessions/ses-01/attendance/manual', 'POST', {
      participantId: 'u-sv-050',
      manualReason: MANUAL_REASON.MANUAL_CHOICE,
      reasonNote: 'Điểm danh thử nghiệm 4 mốc',
    });
    expect(manualRes.status).toBe(200);

    // Đọc lại qua GET /events/:id/invitations -> ATTENDED
    const listRes3 = await goi(guestsToken, '/events/ev-01/invitations');
    const list3 = z.array(invitationSchema).parse(await listRes3.json());
    const inv3 = list3.find((i) => i.id === addedInv.id);
    expect(inv3!.status).toBe(INVITATION_STATUS.ATTENDED);

    // Mốc 4: Phát quà cho sinh viên đó -> GIFT_RECEIVED
    const giftRes = await goi(guestsToken, '/events/ev-01/gifts', 'POST', {
      participantId: 'u-sv-050',
    });
    expect(giftRes.status).toBe(201);

    // Đọc lại qua GET /events/:id/invitations -> GIFT_RECEIVED
    const listRes4 = await goi(guestsToken, '/events/ev-01/invitations');
    const list4 = z.array(invitationSchema).parse(await listRes4.json());
    const inv4 = list4.find((i) => i.id === addedInv.id);
    expect(inv4!.status).toBe(INVITATION_STATUS.GIFT_RECEIVED);
  });
});

describe('T6a — Nghiệp vụ Quà tặng (docs/08 mục 7, BR-53, BR-55)', () => {
  it('người ABSENT phát quà -> 422', async () => {
    const guestsToken = (await login(QL_GUESTS)).accessToken;
    // u-sv-029 thuộc OPEN_NOT_YET nên chưa có mặt (ABSENT) tại ses-01
    const res = await goi(guestsToken, '/events/ev-01/gifts', 'POST', {
      participantId: 'u-sv-029',
    });
    expect(res.status).toBe(422);
    const body = (await res.json()) as { message?: string };
    expect(body.message).toContain('chưa check-in');
  });

  it('sự kiện chưa bật quà -> 422', async () => {
    const leadToken = (await login(QL_CHINH)).accessToken;
    // ev-02 hasGifts = false
    const res = await goi(leadToken, '/events/ev-02/gifts', 'POST', {
      participantId: 'u-sv-001',
    });
    expect(res.status).toBe(422);
    const body = (await res.json()) as { message?: string };
    expect(body.message).toContain('chưa bật tính năng quà tặng');
  });

  it('nhận quà lần hai -> 409 kèm giờ nhận', async () => {
    const guestsToken = (await login(QL_GUESTS)).accessToken;
    // u-sv-001 đã nhận quà trong seed
    const res = await goi(guestsToken, '/events/ev-01/gifts', 'POST', {
      participantId: 'u-sv-001',
    });
    expect(res.status).toBe(409);
    const body = (await res.json()) as { message?: string };
    expect(body.message).toContain('Đã nhận quà lúc');
  });

  it('BR-53: thành viên GUESTS tự phát quà cho mình -> 403', async () => {
    const { accessToken, user } = await login(QL_GUESTS);
    const res = await goi(accessToken, '/events/ev-01/gifts', 'POST', {
      participantId: user.id,
    });
    expect(res.status).toBe(403);
    const body = (await res.json()) as { message?: string };
    expect(body.message).toContain('Không được tự phát quà cho chính mình');
  });

  it('sự kiện chưa bật quà: GET /gifts trả 200 rows rỗng và quantity null', async () => {
    const leadToken = (await login(QL_CHINH)).accessToken;
    const res = await goi(leadToken, '/events/ev-02/gifts');
    expect(res.status).toBe(200);
    const data = giftListSchema.parse(await res.json());
    expect(data.summary.quantity).toBeNull();
    expect(data.rows.length).toBe(0);
  });

  it('sửa kết quả thành vắng thì dòng quà vẫn còn kèm trạng thái vắng (docs/08 #14)', async () => {
    const leadToken = (await login(QL_CHINH)).accessToken;
    const guestsToken = (await login(QL_GUESTS)).accessToken;

    // Sửa u-sv-001 (đã nhận quà) thành ABSENT
    const patchRes = await goi(leadToken, '/attendance/att-01-001', 'PATCH', {
      status: 'ABSENT',
      faceCorrectionKind: 'OTHER',
      reason: 'Sửa nhầm vắng để kiểm tra dòng quà vẫn còn',
    });
    expect(patchRes.status).toBe(200);

    // Đọc danh sách quà
    const giftsRes = await goi(guestsToken, '/events/ev-01/gifts');
    expect(giftsRes.status).toBe(200);
    const gifts = giftListSchema.parse(await giftsRes.json());
    const row = gifts.rows.find((r) => r.participantId === 'u-sv-001');
    expect(row).toBeDefined();
    expect(row!.giftReceived).toBe(true);
    expect(row!.attendanceStatus).toBe('ABSENT');
  });
});

describe('T6a — Nghiệp vụ Khách mời và Nhập CSV (BR-54)', () => {
  it('OPERATIONS đọc danh sách khách mời: mọi email là null', async () => {
    const opsToken = (await login(QL_OPS)).accessToken;
    const res = await goi(opsToken, '/events/ev-01/invitations');
    expect(res.status).toBe(200);
    const rows = z.array(invitationSchema).parse(await res.json());
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.email === null)).toBe(true);
  });

  it('GUESTS đọc danh sách khách mời: thấy email', async () => {
    const guestsToken = (await login(QL_GUESTS)).accessToken;
    const res = await goi(guestsToken, '/events/ev-01/invitations');
    expect(res.status).toBe(200);
    const rows = z.array(invitationSchema).parse(await res.json());
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.some((r) => r.email !== null)).toBe(true);
  });

  it('nhập danh sách: quá 200 dòng -> 422', async () => {
    const guestsToken = (await login(QL_GUESTS)).accessToken;
    const rows201 = Array.from({ length: 201 }, (_, i) => ({
      fullName: `Khách ${i + 1}`,
      email: `khach${i + 1}@truong-ngoai.test`,
      organization: 'Đơn vị Mẫu',
    }));

    const res = await goi(guestsToken, '/events/ev-01/invitations/import', 'POST', {
      rows: rows201,
    });
    expect(res.status).toBe(422);
  });

  it('nhập danh sách: xử lý dòng hợp lệ, dòng lỗi và dòng trùng có lý do', async () => {
    const guestsToken = (await login(QL_GUESTS)).accessToken;
    const batch = [
      // Dòng 1: Hợp lệ
      { fullName: 'Khách Import Hợp Lệ 1', email: 'hop.le1@truong-ngoai.test', organization: 'ĐH Mẫu 1' },
      // Dòng 2: Thiếu họ tên
      { fullName: '', email: 'thieu.ten@truong-ngoai.test', organization: 'ĐH Mẫu 2' },
      // Dòng 3: Email sai định dạng
      { fullName: 'Khách Sai Email', email: 'email-khong-hop-le', organization: 'ĐH Mẫu 3' },
      // Dòng 4: Thiếu đơn vị
      { fullName: 'Khách Thiếu Đơn Vị', email: 'thieu.dv@truong-ngoai.test', organization: '' },
      // Dòng 5: Trùng email với khách mời có sẵn trong ev-01 (inv-01)
      { fullName: 'Khách Trùng Cũ', email: 'sv.2100000001@dau.edu.vn', organization: 'ĐH Kiến Trúc' },
      // Dòng 6: Trùng ngay trong chính lô (trùng với Dòng 1, viết hoa)
      { fullName: 'Khách Trùng Lô', email: 'HOP.LE1@TRUONG-NGOAI.TEST', organization: 'ĐH Mẫu 1 B' },
    ];

    const res = await goi(guestsToken, '/events/ev-01/invitations/import', 'POST', {
      rows: batch,
    });
    expect(res.status).toBe(200);
    const result = invitationImportResultSchema.parse(await res.json());

    expect(result.created).toBe(1);
    expect(result.skipped.length).toBe(5);

    expect(result.skipped[0]?.index).toBe(2);
    expect(result.skipped[0]?.reason).toContain('Thiếu họ và tên');

    expect(result.skipped[1]?.index).toBe(3);
    expect(result.skipped[1]?.reason).toContain('Email không hợp lệ');

    expect(result.skipped[2]?.index).toBe(4);
    expect(result.skipped[2]?.reason).toContain('Thiếu đơn vị');

    expect(result.skipped[3]?.index).toBe(5);
    expect(result.skipped[3]?.reason).toBe('Email đã tồn tại trong danh sách khách mời'); // cau cua backend

    expect(result.skipped[4]?.index).toBe(6);
    expect(result.skipped[4]?.reason).toBe('Email trùng lặp trong danh sách nhập'); // cau cua backend
  });
});

describe('T6a — Nhật ký phát và bỏ đánh dấu quà (GIFT_GIVE / GIFT_REVOKE)', () => {
  it('ghi nhật ký với targetType = Event và targetId = eventId', async () => {
    const guestsToken = (await login(QL_GUESTS)).accessToken;
    const adminToken = (await login(ADMIN)).accessToken;

    // 1. Phát quà cho u-sv-002 (PRESENT tại ses-01)
    const giveRes = await goi(guestsToken, '/events/ev-01/gifts', 'POST', {
      participantId: 'u-sv-002',
    });
    expect(giveRes.status).toBe(201);

    // Kiểm tra nhật ký GIFT_GIVE
    const logGiveRes = await goi(adminToken, '/audit-logs?action=GIFT_GIVE');
    expect(logGiveRes.status).toBe(200);
    const logsGive = (await logGiveRes.json()) as { items: Array<z.infer<typeof auditLogSchema>> };
    const giveEntry = logsGive.items.find((l) => l.targetId === 'ev-01');
    expect(giveEntry).toBeDefined();
    expect(giveEntry!.targetType).toBe('Event');
    expect(giveEntry!.action).toBe('GIFT_GIVE');
    expect(giveEntry!.reason).toContain('Phát quà cho');

    // 2. Thu hồi quà của u-sv-002
    const revokeRes = await goi(guestsToken, '/events/ev-01/gifts/u-sv-002', 'DELETE', {
      reason: 'Thu hồi quà để kiểm tra nhật ký',
    });
    expect(revokeRes.status).toBe(204);

    // Kiểm tra nhật ký GIFT_REVOKE
    const logRevokeRes = await goi(adminToken, '/audit-logs?action=GIFT_REVOKE');
    expect(logRevokeRes.status).toBe(200);
    const logsRevoke = (await logRevokeRes.json()) as { items: Array<z.infer<typeof auditLogSchema>> };
    const revokeEntry = logsRevoke.items.find((l) => l.targetId === 'ev-01');
    expect(revokeEntry).toBeDefined();
    expect(revokeEntry!.targetType).toBe('Event');
    expect(revokeEntry!.action).toBe('GIFT_REVOKE');
    expect(revokeEntry!.reason).toContain('Thu hồi quà để kiểm tra nhật ký');
  });
});

describe('T6a — Đường màn hình theo CLAUDE.md mục 12', () => {
  it('nhánh khách mời: /organizer/events -> id -> chi tiết -> /invitations -> invitationId -> PATCH -> DELETE', async () => {
    const { accessToken } = await login(QL_GUESTS);

    // Bước 1: /organizer/events lấy id sự kiện
    const listRes = await goi(accessToken, '/organizer/events');
    expect(listRes.status).toBe(200);
    const events = z.array(eventSchema).parse(await listRes.json());
    const ev = events.find((e) => e.id === 'ev-01')!;
    expect(ev).toBeDefined();

    // Bước 2: /events/:id xem chi tiết
    const detailRes = await goi(accessToken, `/events/${ev.id}`);
    expect(detailRes.status).toBe(200);

    // Bước 3: /invitations lấy danh sách
    const invRes = await goi(accessToken, `/events/${ev.id}/invitations`);
    expect(invRes.status).toBe(200);
    const invs = z.array(invitationSchema).parse(await invRes.json());
    expect(invs.length).toBeGreaterThan(0);
    const targetInv = invs[0]!;

    // Bước 4: PATCH /invitations/:invitationId
    const patchRes = await goi(accessToken, `/events/${ev.id}/invitations/${targetInv.id}`, 'PATCH', {
      note: 'Ghi chú đường màn hình khách mời',
    });
    expect(patchRes.status).toBe(200);
    const patched = invitationSchema.parse(await patchRes.json());
    expect(patched.note).toBe('Ghi chú đường màn hình khách mời');

    // Bước 5: DELETE /invitations/:invitationId
    const delRes = await goi(accessToken, `/events/${ev.id}/invitations/${targetInv.id}`, 'DELETE');
    expect(delRes.status).toBe(204);

    // Bước 6: Đọc lại không còn khách mời này
    const checkRes = await goi(accessToken, `/events/${ev.id}/invitations`);
    const checkInvs = z.array(invitationSchema).parse(await checkRes.json());
    expect(checkInvs.some((i) => i.id === targetInv.id)).toBe(false);
  });

  it('nhánh quà: /organizer/events -> id -> chi tiết -> /gifts -> participantId -> POST -> DELETE', async () => {
    const { accessToken } = await login(QL_GUESTS);

    // Bước 1: /organizer/events lấy id sự kiện
    const listRes = await goi(accessToken, '/organizer/events');
    const events = z.array(eventSchema).parse(await listRes.json());
    const ev = events.find((e) => e.id === 'ev-01')!;

    // Bước 2: /events/:id xem chi tiết
    const detailRes = await goi(accessToken, `/events/${ev.id}`);
    expect(detailRes.status).toBe(200);

    // Bước 3: /gifts lấy danh sách
    const giftsRes = await goi(accessToken, `/events/${ev.id}/gifts`);
    expect(giftsRes.status).toBe(200);
    const gifts = giftListSchema.parse(await giftsRes.json());

    // Chọn người có mặt nhưng chưa nhận quà
    const candidate = gifts.rows.find((r) => r.attendanceStatus === 'PRESENT' && !r.giftReceived)!;
    expect(candidate).toBeDefined();

    // Bước 4: POST /gifts phát quà
    const giveRes = await goi(accessToken, `/events/${ev.id}/gifts`, 'POST', {
      participantId: candidate.participantId,
    });
    expect(giveRes.status).toBe(201);

    // Bước 5: DELETE /gifts/:participantId thu hồi quà
    const revokeRes = await goi(accessToken, `/events/${ev.id}/gifts/${candidate.participantId}`, 'DELETE', {
      reason: 'Thu hồi quà đường màn hình',
    });
    expect(revokeRes.status).toBe(204);

    // Bước 6: Kiểm tra lại danh sách quà, người này chưa nhận quà
    const checkRes = await goi(accessToken, `/events/${ev.id}/gifts`);
    const checkGifts = giftListSchema.parse(await checkRes.json());
    const after = checkGifts.rows.find((r) => r.participantId === candidate.participantId)!;
    expect(after.giftReceived).toBe(false);
  });
});
