import dayjs from 'dayjs';
import { EVENT_STATUS } from '@/shared/constants/events';
import type { Event, MyRegistration } from '@/shared/schemas';
import { UPCOMING_LABEL as L } from '../constants/labels';

/** Su kien bat dau trong chung nay gio toi thi Trang chinh hien khung nhac (duyet 11/11/2026). */
export const NHAC_TRUOC_GIO = 24;

/**
 * Su kien da dang ky CHUA ket thuc, gan nhat truoc. Dua vao `status` may chu tra ve — FE khong tu suy
 * trang thai su kien (CLAUDE.md muc 8).
 */
export function sapToiCuaToi(rows: readonly MyRegistration[]): MyRegistration[] {
  return rows
    .filter((r) => r.event.status === EVENT_STATUS.PUBLISHED || r.event.status === EVENT_STATUS.ONGOING)
    .sort((a, b) => Date.parse(a.event.startsAt) - Date.parse(b.event.startsAt));
}

/** Nhan dem nguoc theo NGAY LICH (khong theo 24 gio): 23:00 hom nay toi 08:00 mai la "Ngay mai". */
export function demNguoc(e: Pick<Event, 'startsAt' | 'status'>, nowMs: number): string {
  if (e.status === EVENT_STATUS.ONGOING) return L.ongoing;
  const bd = dayjs(e.startsAt);
  const soNgay = bd.startOf('day').diff(dayjs(nowMs).startOf('day'), 'day');
  if (soNgay <= 0) return L.today(bd.format('HH:mm'));
  if (soNgay === 1) return L.tomorrow(bd.format('HH:mm'));
  return L.inDays(soNgay);
}

/** Dang dien ra, hoac bat dau trong `NHAC_TRUOC_GIO` gio toi. */
export function canNhac(e: Pick<Event, 'startsAt' | 'status'>, nowMs: number): boolean {
  if (e.status === EVENT_STATUS.ONGOING) return true;
  if (e.status !== EVENT_STATUS.PUBLISHED) return false;
  const conLai = Date.parse(e.startsAt) - nowMs;
  return conLai >= 0 && conLai <= NHAC_TRUOC_GIO * 60 * 60 * 1000;
}

/** Huy duoc den het han dang ky — may chu chan dung moc nay (event_registration_service). */
export function conHuyDuoc(e: Pick<Event, 'registrationDeadline'>, nowMs: number): boolean {
  return nowMs <= Date.parse(e.registrationDeadline);
}
