import { describe, expect, it } from 'vitest';
import { EVENT_STATUS, type EventStatus } from '@/shared/constants/events';
import type { Event } from '@/shared/schemas';
import { PUBLIC_WHEN, docWhen, locSuKien } from '../eventFilter';

/** Chi dien cac truong ham loc doc — con lai la gia tri gia hop le. */
const suKien = (id: string, name: string, code: string, status: EventStatus): Event => ({
  id,
  code,
  name,
  description: '',
  startsAt: '2026-12-01T01:00:00.000Z',
  endsAt: '2026-12-01T03:00:00.000Z',
  venueName: 'Hội trường giả',
  venueType: 'INDOOR',
  capacity: null,
  registrationDeadline: '2026-11-30T01:00:00.000Z',
  audience: 'PUBLIC',
  status,
  publishedAt: '2026-11-01T01:00:00.000Z',
  organizerId: 'u-1',
  organizerName: 'Người Quản Lý Giả',
  registeredCount: 0,
  checkinSession: null,
  createdAt: '2026-11-01T01:00:00.000Z',
  myAccess: null,
  hasGifts: false,
  giftQuantity: null,
  minPresencePercent: null,
  registrationForm: null,
});

const DS = [
  suKien('a', 'Hội thảo Kiến trúc xanh', 'SK-2026-001', EVENT_STATUS.ONGOING),
  suKien('b', 'Ngày hội việc làm', 'SK-2026-002', EVENT_STATUS.PUBLISHED),
  suKien('c', 'Đêm nhạc chào tân sinh viên', 'SK-2026-003', EVENT_STATUS.ENDED),
];
const ids = (ds: Event[]) => ds.map((e) => e.id);

describe('docWhen — gia tri tren duong dan', () => {
  it('thieu hoac la -> mac dinh Chua ket thuc', () => {
    expect(docWhen(null)).toBe(PUBLIC_WHEN.NOT_ENDED);
    expect(docWhen('upcoming')).toBe(PUBLIC_WHEN.NOT_ENDED);
    expect(docWhen('all')).toBe(PUBLIC_WHEN.ALL);
    expect(docWhen('ended')).toBe(PUBLIC_WHEN.ENDED);
  });
});

describe('locSuKien (MH-05)', () => {
  it('mac dinh giu ca su kien DANG dien ra, bo su kien da ket thuc', () => {
    expect(ids(locSuKien(DS, PUBLIC_WHEN.NOT_ENDED, ''))).toEqual(['a', 'b']);
  });

  it('Da ket thuc / Tat ca', () => {
    expect(ids(locSuKien(DS, PUBLIC_WHEN.ENDED, ''))).toEqual(['c']);
    expect(ids(locSuKien(DS, PUBLIC_WHEN.ALL, ''))).toEqual(['a', 'b', 'c']);
  });

  it('tim theo ten go khong dau va theo ma su kien', () => {
    expect(ids(locSuKien(DS, PUBLIC_WHEN.ALL, 'kien truc'))).toEqual(['a']);
    expect(ids(locSuKien(DS, PUBLIC_WHEN.ALL, 'dem nhac'))).toEqual(['c']);
    expect(ids(locSuKien(DS, PUBLIC_WHEN.ALL, '002'))).toEqual(['b']);
    // Loc thoi gian van ap dung khi dang tim.
    expect(ids(locSuKien(DS, PUBLIC_WHEN.NOT_ENDED, 'dem nhac'))).toEqual([]);
  });
});
