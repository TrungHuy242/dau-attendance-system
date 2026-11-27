import dayjs from 'dayjs';
import { describe, expect, it } from 'vitest';
import { EVENT_AUDIENCE, EVENT_STATUS, EVENT_VENUE_TYPE, type EventStatus } from '@/shared/constants/events';
import type { MyRegistration } from '@/shared/schemas';
import { canNhac, conHuyDuoc, demNguoc, sapToiCuaToi } from '../upcoming';

/**
 * Phu: loc + sap xep "Sap toi", nhan dem nguoc theo ngay lich, cua so nhac 24 gio, moc huy dang ky khop may chu
 * (`now > deadline` thi chan). KHONG phu: giao dien tab / khung nhac — xem e2e nguoi-tham-gia.mjs.
 * Moc gio dung gio dia phuong cua may chay test (dayjs), nen khong phu thuoc mui gio.
 */
const BAY_GIO = dayjs().hour(10).minute(0).second(0).millisecond(0);
const su = (startsAt: dayjs.Dayjs, status: EventStatus = EVENT_STATUS.PUBLISHED) => ({ startsAt: startsAt.toISOString(), status });

describe('Nhan dem nguoc', () => {
  it('dang dien ra -> "Dang dien ra" (theo status may chu)', () => {
    expect(demNguoc(su(BAY_GIO.subtract(1, 'hour'), EVENT_STATUS.ONGOING), BAY_GIO.valueOf())).toBe('Đang diễn ra');
  });

  it('cung ngay -> "Hom nay HH:mm"; ngay mai -> "Ngay mai HH:mm" (theo ngay lich, khong theo 24 gio)', () => {
    expect(demNguoc(su(BAY_GIO.hour(13)), BAY_GIO.valueOf())).toBe('Hôm nay 13:00');
    // 23:00 toi 08:00 hom sau chi cach 9 gio nhung la "Ngay mai".
    const toi = BAY_GIO.hour(23);
    expect(demNguoc(su(BAY_GIO.add(1, 'day').hour(8)), toi.valueOf())).toBe('Ngày mai 08:00');
  });

  it('xa hon -> "Con N ngay"', () => {
    expect(demNguoc(su(BAY_GIO.add(5, 'day').hour(8)), BAY_GIO.valueOf())).toBe('Còn 5 ngày');
  });
});

describe('Khung nhac 24 gio', () => {
  it('trong 24 gio toi hoac dang dien ra -> nhac; xa hon hoac da ket thuc -> khong', () => {
    const n = BAY_GIO.valueOf();
    expect(canNhac(su(BAY_GIO.add(24, 'hour')), n)).toBe(true);
    expect(canNhac(su(BAY_GIO.add(24, 'hour').add(1, 'minute')), n)).toBe(false);
    expect(canNhac(su(BAY_GIO.subtract(1, 'hour'), EVENT_STATUS.ONGOING), n)).toBe(true);
    expect(canNhac(su(BAY_GIO.subtract(5, 'hour'), EVENT_STATUS.ENDED), n)).toBe(false);
    expect(canNhac(su(BAY_GIO.add(1, 'hour'), EVENT_STATUS.DRAFT), n)).toBe(false);
  });
});

describe('Huy dang ky', () => {
  it('dung han van huy duoc, qua 1 ms thi khong — khop may chu (now > deadline thi chan)', () => {
    const han = BAY_GIO.toISOString();
    expect(conHuyDuoc({ registrationDeadline: han }, BAY_GIO.valueOf())).toBe(true);
    expect(conHuyDuoc({ registrationDeadline: han }, BAY_GIO.valueOf() + 1)).toBe(false);
  });
});

describe('Danh sach "Sap toi"', () => {
  it('chi giu Da cong bo + Dang dien ra, gan nhat truoc', () => {
    const dong = (id: string, gio: dayjs.Dayjs, status: EventStatus): MyRegistration => ({
      registrationId: id,
      registeredAt: BAY_GIO.toISOString(),
      event: {
        id,
        code: `SK-2026-${id}`,
        name: id,
        description: '',
        ...su(gio, status),
        endsAt: gio.add(2, 'hour').toISOString(),
        venueName: 'Hội trường A',
        venueType: EVENT_VENUE_TYPE.INDOOR,
        capacity: null,
        registrationDeadline: gio.subtract(1, 'hour').toISOString(),
        audience: EVENT_AUDIENCE.PUBLIC,
        publishedAt: BAY_GIO.subtract(7, 'day').toISOString(),
        organizerId: 'u-ql',
        organizerName: 'Người quản lý mẫu',
        registeredCount: 1,
        checkinSession: null,
        createdAt: BAY_GIO.subtract(7, 'day').toISOString(),
        myAccess: null,
        hasGifts: false,
        giftQuantity: null,
        minPresencePercent: null,
        registrationForm: null,
      },
    });
    const rows = [
      dong('xa', BAY_GIO.add(3, 'day'), EVENT_STATUS.PUBLISHED),
      dong('xong', BAY_GIO.subtract(3, 'day'), EVENT_STATUS.ENDED),
      dong('dang', BAY_GIO.subtract(1, 'hour'), EVENT_STATUS.ONGOING),
      dong('gan', BAY_GIO.add(2, 'hour'), EVENT_STATUS.PUBLISHED),
    ];
    expect(sapToiCuaToi(rows).map((r) => r.registrationId)).toEqual(['dang', 'gan', 'xa']);
  });
});
