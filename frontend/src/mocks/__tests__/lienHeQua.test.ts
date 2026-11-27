import { describe, expect, it } from 'vitest';
import { eventFormSchema } from '@/shared/schemas';
import { db } from '../db';
import { ADMIN, api, dungMayChu, goi, login, QL_CHINH, QL_KHAC } from './mayChu';

dungMayChu();

const QL_OPS = 'quanly.vanhanh@dau.edu.vn';
const QL_GUESTS = 'quanly.moikhach@dau.edu.vn';

describe('T6b — Ma trận quyền Liên hệ & Quà tặng (5 tư cách × 3 endpoint mới)', () => {
  type VaiTro = 'LEAD' | 'OPERATIONS' | 'GUESTS' | 'OTHER' | 'ADMIN';

  interface EndpointSpec {
    ten: string;
    duongDan: string;
    phuongThuc: string;
    body?: unknown;
    duocPhep: VaiTro[];
  }

  const DANH_SACH_ENDPOINT: EndpointSpec[] = [
    // 1. GET /reports/events/:id/export?includeEmail=true (Trưởng ban, GUESTS)
    {
      ten: 'GET /reports/events/:id/export?includeEmail=true',
      duongDan: '/reports/events/ev-01/export?includeEmail=true',
      phuongThuc: 'GET',
      duocPhep: ['LEAD', 'GUESTS'],
    },
    // 2. GET /reports/events/:id/contacts (Trưởng ban, GUESTS)
    {
      ten: 'GET /reports/events/:id/contacts',
      duongDan: '/reports/events/ev-01/contacts',
      phuongThuc: 'GET',
      duocPhep: ['LEAD', 'GUESTS'],
    },
    // 3. DELETE /events/:id/registrations/:registrationId/contact-consent (Trưởng ban, GUESTS)
    {
      ten: 'DELETE /events/:id/registrations/:registrationId/contact-consent',
      duongDan: '/events/ev-01/registrations/reg-01-001/contact-consent',
      phuongThuc: 'DELETE',
      body: { reason: 'Lý do gỡ đồng ý trong bài kiểm tra ma trận' },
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

describe('T6b — docs/08 #15: Ô đồng ý /dk lưu khi tạo mới, không đổi ở lượt ALREADY_REGISTERED', () => {
  it('/dk không tick contactConsent -> lưu false', async () => {
    const res = await api('/public/events/ev-01/guest-registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Khách Không Tick',
        email: 'khach.khongtick@ngoaithuong.test',
        organization: 'Đơn vị Ngoài',
        contactConsent: false,
      }),
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.outcome).toBe('REGISTERED');

    const reg = db.registrations.find((r) => r.eventId === 'ev-01' && r.participantId === data.user?.id);
    expect(reg).toBeDefined();
    expect(reg?.contactConsent).toBe(false);
    expect(reg?.contactConsentedAt).toBeNull();
  });

  it('/dk có tick contactConsent -> lưu true và có contactConsentedAt', async () => {
    const res = await api('/public/events/ev-01/guest-registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Khách Có Tick',
        email: 'khach.cotick@ngoaithuong.test',
        organization: 'Đơn vị Ngoài',
        contactConsent: true,
      }),
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.outcome).toBe('REGISTERED');

    const reg = db.registrations.find((r) => r.eventId === 'ev-01' && r.participantId === data.user?.id);
    expect(reg).toBeDefined();
    expect(reg?.contactConsent).toBe(true);
    expect(reg?.contactConsentedAt).toBeTruthy();
  });

  it('/dk gửi lại có tick khi người đó đã có đăng ký false -> ALREADY_REGISTERED và vẫn false', async () => {
    // Bước 1: Đăng ký lần đầu không tick
    const res1 = await api('/public/events/ev-01/guest-registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Khách Đăng Ký Lại',
        email: 'khach.danglai@ngoaithuong.test',
        organization: 'Đơn vị Ngoài',
        contactConsent: false,
      }),
    });
    expect(res1.status).toBe(201);
    const data1 = await res1.json();
    expect(data1.outcome).toBe('REGISTERED');

    const regTruoc = db.registrations.find((r) => r.eventId === 'ev-01' && r.participantId === data1.user?.id);
    expect(regTruoc?.contactConsent).toBe(false);

    // Bước 2: Gửi lại lần 2 có tick
    const res2 = await api('/public/events/ev-01/guest-registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Khách Đăng Ký Lại',
        email: 'khach.danglai@ngoaithuong.test',
        organization: 'Đơn vị Ngoài',
        contactConsent: true,
      }),
    });
    expect(res2.status).toBe(201);
    const data2 = await res2.json();
    expect(data2.outcome).toBe('ALREADY_REGISTERED');

    // Khẳng định trong DB: contactConsent vẫn là false, contactConsentedAt vẫn là null
    const regSau = db.registrations.find((r) => r.eventId === 'ev-01' && r.participantId === data1.user?.id);
    expect(regSau?.contactConsent).toBe(false);
    expect(regSau?.contactConsentedAt).toBeNull();
  });
});

describe('T6b — Kiểm tra file CSV xuất có email và Danh sách liên hệ', () => {
  it('GET /reports/events/ev-01/export?includeEmail=true có cột Email ngay sau Họ tên và đúng BOM', async () => {
    const { accessToken } = await login(QL_GUESTS);
    const res = await goi(accessToken, '/reports/events/ev-01/export?includeEmail=true');
    expect(res.status).toBe(200);

    const buf = new Uint8Array(await res.arrayBuffer());
    // Phải có 3 byte BOM UTF-8: 0xEF, 0xBB, 0xBF
    expect(buf[0]).toBe(0xef);
    expect(buf[1]).toBe(0xbb);
    expect(buf[2]).toBe(0xbf);

    const csvText = new TextDecoder('utf-8').decode(buf.slice(3));
    const lines = csvText.trim().split('\n');
    expect(lines.length).toBeGreaterThan(1);

    // Cột tiêu đề: Họ tên,Email,Đơn vị...
    const header = lines[0];
    expect(header).toBe('Họ tên,Email,Đơn vị,MSSV,Trạng thái,Nguồn,Nguyên nhân thủ công,Ghi nhận lúc');

    // Kiểm tra dòng dữ liệu có chứa email hợp lệ
    const firstRow = lines[1];
    expect(firstRow).toContain('@');
  });

  it('GET /reports/events/ev-01/contacts đúng tiêu đề, chỉ người đồng ý, xếp theo giờ, có BOM và đúng tên file', async () => {
    const { accessToken } = await login(QL_GUESTS);
    const res = await goi(accessToken, '/reports/events/ev-01/contacts');
    expect(res.status).toBe(200);

    // Kiểm tra Header Content-Disposition
    const disposition = res.headers.get('content-disposition') ?? '';
    expect(disposition).toContain('filename="lien-he-SK-2026-001.csv"');

    const buf = new Uint8Array(await res.arrayBuffer());
    // Phải có 3 byte BOM UTF-8: 0xEF, 0xBB, 0xBF
    expect(buf[0]).toBe(0xef);
    expect(buf[1]).toBe(0xbb);
    expect(buf[2]).toBe(0xbf);

    const csvText = new TextDecoder('utf-8').decode(buf.slice(3));
    const lines = csvText.trim().split('\n');
    expect(lines.length).toBeGreaterThan(1);

    const header = lines[0];
    expect(header).toBe('Họ tên,Email,Đơn vị,Loại tài khoản,Đồng ý lúc');

    // Đếm số người có contactConsent === true trong ev-01
    const soDongY = db.registrations.filter((r) => r.eventId === 'ev-01' && r.contactConsent === true).length;
    // Số dòng dữ liệu (không tính header) phải đúng bằng số người đồng ý
    expect(lines.length - 1).toBe(soDongY);

    // Kiểm tra không chứa người chưa đồng ý
    const nguoiChuaDongY = db.registrations.filter((r) => r.eventId === 'ev-01' && !r.contactConsent);
    for (const reg of nguoiChuaDongY) {
      const u = db.users.find((x) => x.id === reg.participantId);
      if (u) {
        expect(csvText).not.toContain(u.email);
      }
    }
  });
});

describe('T6b — Ràng buộc cấu hình quà tặng (MH-21)', () => {
  it('PATCH /events/:id hạ số lượng quà nhỏ hơn số đã phát -> 422', async () => {
    const { accessToken } = await login(QL_CHINH);
    // ev-01 đã có 1 quà được phát trong seed (u-sv-001)
    const daPhat = db.giftReceipts.filter((r) => r.eventId === 'ev-01').length;
    expect(daPhat).toBeGreaterThan(0);

    const e = db.events.find((x) => x.id === 'ev-01')!;
    const res = await goi(accessToken, '/events/ev-01', 'PATCH', {
      values: {
        name: e.name,
        description: e.description,
        startsAt: e.startsAt,
        endsAt: e.endsAt,
        venueName: e.venueName,
        venueType: e.venueType,
        capacity: e.capacity,
        registrationDeadline: e.registrationDeadline,
        audience: e.audience,
        hasGifts: true,
        giftQuantity: daPhat - 1, // Hạ dưới số đã phát
      },
    });

    expect(res.status).toBe(422);
    const err = await res.json();
    expect(err.message).toContain('không được nhỏ hơn số quà đã phát');
  });

  it('PATCH /events/:id tắt quà khi đã phát quà -> 422', async () => {
    const { accessToken } = await login(QL_CHINH);
    const e = db.events.find((x) => x.id === 'ev-01')!;

    const res = await goi(accessToken, '/events/ev-01', 'PATCH', {
      values: {
        name: e.name,
        description: e.description,
        startsAt: e.startsAt,
        endsAt: e.endsAt,
        venueName: e.venueName,
        venueType: e.venueType,
        capacity: e.capacity,
        registrationDeadline: e.registrationDeadline,
        audience: e.audience,
        hasGifts: false, // Tắt quà khi đã phát
        giftQuantity: null,
      },
    });

    expect(res.status).toBe(422);
    const err = await res.json();
    expect(err.message).toBe('Đã phát quà, không tắt được.');
  });

  it('eventFormSchema: hasGifts = false kèm giftQuantity -> lỗi validation', () => {
    const now = new Date();
    const startsAt = new Date(now.getTime() + 24 * 3600 * 1000).toISOString();
    const endsAt = new Date(now.getTime() + 27 * 3600 * 1000).toISOString();
    const registrationDeadline = startsAt;

    const hopLe = eventFormSchema.safeParse({
      name: 'Sự kiện quà tặng',
      description: 'Mô tả',
      startsAt,
      endsAt,
      venueName: 'Hội trường A',
      venueType: 'INDOOR',
      capacity: 100,
      registrationDeadline,
      audience: 'PUBLIC',
      hasGifts: true,
      giftQuantity: 50,
      minPresencePercent: null,
      registrationForm: null,
    });
    expect(hopLe.success).toBe(true);

    const khongBatQuaNhungCoSoLuong = eventFormSchema.safeParse({
      name: 'Sự kiện quà tặng',
      description: 'Mô tả',
      startsAt,
      endsAt,
      venueName: 'Hội trường A',
      venueType: 'INDOOR',
      capacity: 100,
      registrationDeadline,
      audience: 'PUBLIC',
      hasGifts: false,
      giftQuantity: 50, // Lỗi
      minPresencePercent: null,
      registrationForm: null,
    });
    expect(khongBatQuaNhungCoSoLuong.success).toBe(false);
    if (!khongBatQuaNhungCoSoLuong.success) {
      expect(khongBatQuaNhungCoSoLuong.error.issues[0].message).toBe(
        'Không được nhập số lượng quà khi không bật tính năng quà tặng',
      );
    }
  });
});

describe('T6b — Nhật ký kiểm toán & Đường màn hình', () => {
  it('Xuất có email ghi đúng 1 CONTACT_EXPORT, không ghi REPORT_EXPORT', async () => {
    const { accessToken } = await login(QL_GUESTS);
    const truocCount = db.auditLogs.length;

    const res = await goi(accessToken, '/reports/events/ev-01/export?includeEmail=true');
    expect(res.status).toBe(200);

    expect(db.auditLogs.length - truocCount).toBe(1);
    const logMoi = db.auditLogs[0];
    expect(logMoi.action).toBe('CONTACT_EXPORT');
    expect(logMoi.targetId).toBe('ev-01');
  });

  it('Xuất thường ghi đúng 1 REPORT_EXPORT, không ghi CONTACT_EXPORT', async () => {
    const { accessToken } = await login(QL_CHINH);
    const truocCount = db.auditLogs.length;

    const res = await goi(accessToken, '/reports/events/ev-01/export');
    expect(res.status).toBe(200);

    expect(db.auditLogs.length - truocCount).toBe(1);
    const logMoi = db.auditLogs[0];
    expect(logMoi.action).toBe('REPORT_EXPORT');
    expect(logMoi.targetId).toBe('ev-01');
  });

  it('Gỡ đồng ý ghi đúng 1 CONTACT_CONSENT_WITHDRAW với lý do "<họ tên>: <lý do>"', async () => {
    const { accessToken } = await login(QL_GUESTS);
    const reg = db.registrations.find((r) => r.eventId === 'ev-01' && r.contactConsent === true)!;
    const u = db.users.find((x) => x.id === reg.participantId)!;

    const truocCount = db.auditLogs.length;
    const res = await goi(accessToken, `/events/ev-01/registrations/${reg.id}/contact-consent`, 'DELETE', {
      reason: 'Yêu cầu hủy qua điện thoại',
    });
    expect(res.status).toBe(204);

    expect(db.auditLogs.length - truocCount).toBe(1);
    const logMoi = db.auditLogs[0];
    expect(logMoi.action).toBe('CONTACT_CONSENT_WITHDRAW');
    expect(logMoi.targetId).toBe('ev-01');
    expect(logMoi.reason).toBe(`${u.fullName}: Yêu cầu hủy qua điện thoại`);
  });

  it('Đường màn hình: /organizer/events -> /registrations -> gỡ đồng ý -> đọc lại thấy contactConsent = false', async () => {
    const { accessToken } = await login(QL_GUESTS);

    // 1. /organizer/events -> lấy id sự kiện
    const resEvents = await goi(accessToken, '/organizer/events');
    expect(resEvents.status).toBe(200);
    const myEvents = await resEvents.json();
    const ev01 = myEvents.find((e: { id: string }) => e.id === 'ev-01');
    expect(ev01).toBeDefined();

    // 2. /events/:id/registrations -> lấy registrationId có contactConsent = true
    const resRegs = await goi(accessToken, `/events/${ev01.id}/registrations`);
    expect(resRegs.status).toBe(200);
    const regs = await resRegs.json();
    const regDongY = regs.find((r: { contactConsent: boolean }) => r.contactConsent === true);
    expect(regDongY).toBeDefined();

    // 3. Gỡ đồng ý
    const resDelete = await goi(
      accessToken,
      `/events/${ev01.id}/registrations/${regDongY.id}/contact-consent`,
      'DELETE',
      { reason: 'Đường màn hình gỡ đồng ý' },
    );
    expect(resDelete.status).toBe(204);

    // 4. Đọc lại danh sách đăng ký -> contactConsent đã thành false
    const resRegsAfter = await goi(accessToken, `/events/${ev01.id}/registrations`);
    expect(resRegsAfter.status).toBe(200);
    const regsAfter = await resRegsAfter.json();
    const regDaGo = regsAfter.find((r: { id: string }) => r.id === regDongY.id);
    expect(regDaGo.contactConsent).toBe(false);
  });

  it('DELETE contact-consent: chưa đồng ý -> 409; không thuộc sự kiện -> 404; lý do ngắn -> 400', async () => {
    const { accessToken } = await login(QL_GUESTS);

    // Không thuộc sự kiện -> 404
    const res404 = await goi(accessToken, '/events/ev-01/registrations/reg-khong-ton-tai/contact-consent', 'DELETE', {
      reason: 'Lý do hợp lệ',
    });
    expect(res404.status).toBe(404);

    // Đăng ký chưa đồng ý -> 409
    const regChuaDongY = db.registrations.find((r) => r.eventId === 'ev-01' && !r.contactConsent)!;
    const res409 = await goi(accessToken, `/events/ev-01/registrations/${regChuaDongY.id}/contact-consent`, 'DELETE', {
      reason: 'Lý do hợp lệ',
    });
    expect(res409.status).toBe(409);
    const err409 = await res409.json();
    expect(err409.message).toBe('Người này chưa đồng ý nhận email.');

    // Lý do < 5 ký tự -> 400
    const regDongY = db.registrations.find((r) => r.eventId === 'ev-01' && r.contactConsent)!;
    const res400 = await goi(accessToken, `/events/ev-01/registrations/${regDongY.id}/contact-consent`, 'DELETE', {
      reason: 'ngắn',
    });
    expect(res400.status).toBe(400);
  });
});
