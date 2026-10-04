import { describe, expect, it } from 'vitest';
import { EVENT_STATUS, REGISTRATION_STATE } from '@/shared/constants/events';
import { CHECKIN_WINDOW, checkinWindow, eventStatusAt, isInternalEmail, registrationState } from '../events';

/**
 * Phu: trang thai su kien theo dong ho (docs/04 muc 5.1), khung gio check-in BR-11,
 * nhan dien email noi bo BR-06. KHONG phu: may chu chan dung hay khong — xem src/mocks/__tests__.
 */
const BAT_DAU = Date.parse('2026-10-10T08:00:00+07:00');
const su = { startsAt: '2026-10-10T08:00:00+07:00', endsAt: '2026-10-10T11:00:00+07:00' };
const phut = (n: number) => n * 60_000;

describe('Trang thai su kien theo dong ho', () => {
  it('chua cong bo -> DRAFT, bat ke gio', () => {
    expect(eventStatusAt({ ...su, publishedAt: null }, BAT_DAU)).toBe(EVENT_STATUS.DRAFT);
  });

  it('cong bo roi: truoc gio -> Da cong bo, trong gio -> Dang dien ra, sau gio -> Da ket thuc', () => {
    const e = { ...su, publishedAt: '2026-10-01T08:00:00+07:00' };
    expect(eventStatusAt(e, BAT_DAU - 1)).toBe(EVENT_STATUS.PUBLISHED);
    expect(eventStatusAt(e, BAT_DAU)).toBe(EVENT_STATUS.ONGOING);
    expect(eventStatusAt(e, Date.parse(su.endsAt))).toBe(EVENT_STATUS.ENDED);
  });
});

describe('BR-11 — khung gio check-in [bat dau - 30 phut, ket thuc]', () => {
  it('31 phut truoc gio -> chua mo; dung 30 phut -> mo', () => {
    expect(checkinWindow(su, BAT_DAU - phut(31)).state).toBe(CHECKIN_WINDOW.TOO_EARLY);
    expect(checkinWindow(su, BAT_DAU - phut(30)).state).toBe(CHECKIN_WINDOW.OPEN);
  });

  it('dung gio ket thuc van mo; qua mot khac -> het', () => {
    expect(checkinWindow(su, Date.parse(su.endsAt)).state).toBe(CHECKIN_WINDOW.OPEN);
    expect(checkinWindow(su, Date.parse(su.endsAt) + 1).state).toBe(CHECKIN_WINDOW.ENDED);
  });

  it('tra ve gio mo de FE noi ly do khi khoa nut', () => {
    expect(checkinWindow(su, BAT_DAU - phut(60)).opensAt).toBe(BAT_DAU - phut(30));
  });
});

describe('BR-06 — email noi bo', () => {
  it('dung ten mien, khong phan biet hoa thuong', () => {
    expect(isInternalEmail('SV.21@DAU.edu.vn', 'dau.edu.vn')).toBe(true);
  });

  it('ten mien gia mao bang duoi giong khong qua duoc', () => {
    expect(isInternalEmail('a@notdau.edu.vn', 'dau.edu.vn')).toBe(false);
    expect(isInternalEmail('a@dau.edu.vn.test', 'dau.edu.vn')).toBe(false);
  });
});

describe('BR-07 — tinh trang dang ky tinh ra', () => {
  const co = { status: EVENT_STATUS.PUBLISHED, capacity: 10, registeredCount: 3, registrationDeadline: '2026-10-09T23:59:00+07:00' };
  const HAN = Date.parse(co.registrationDeadline);

  it('da cong bo, con cho, chua qua han -> Dang nhan dang ky; dang dien ra cung vay', () => {
    expect(registrationState(co, HAN - 1)).toBe(REGISTRATION_STATE.OPEN);
    expect(registrationState({ ...co, status: EVENT_STATUS.ONGOING }, HAN)).toBe(REGISTRATION_STATE.OPEN);
  });

  it('du cho -> Da du cho; khong gioi han so cho thi khong bao gio du', () => {
    expect(registrationState({ ...co, registeredCount: 10 }, HAN - 1)).toBe(REGISTRATION_STATE.FULL);
    expect(registrationState({ ...co, capacity: null, registeredCount: 999 }, HAN - 1)).toBe(REGISTRATION_STATE.OPEN);
  });

  it('qua han -> Het han dang ky, uu tien hon du cho', () => {
    expect(registrationState({ ...co, registeredCount: 10 }, HAN + 1)).toBe(REGISTRATION_STATE.DEADLINE_PASSED);
  });

  it('nhap hoac da ket thuc -> khong co nhan', () => {
    expect(registrationState({ ...co, status: EVENT_STATUS.DRAFT }, HAN - 1)).toBeNull();
    expect(registrationState({ ...co, status: EVENT_STATUS.ENDED }, HAN - 1)).toBeNull();
  });
});
