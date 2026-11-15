import { HttpResponse, http } from 'msw';
import { EVENT_STATUS, type EventVenueType } from '@/shared/constants/events';
import type { Event } from '@/shared/schemas';
import { db, findEvent } from '../db';
import { suKienRa } from '../suKien';
import { mockDelay, notFound, queryParam } from '../utils';

/**
 * Endpoint CONG KHAI — khong can dang nhap (MH-05, MH-06, UC-04). Chi su kien da cong bo;
 * ban nhap khong bao gio lo ra. Su kien noi bo VAN hien, kem doi tuong de FE gan nhan
 * "Noi bo truong" (BR-06) — chan dang ky la viec cua endpoint dang ky.
 */
export const publicHandlers = [
  http.get('*/api/public/events', async ({ request }) => {
    await mockDelay();
    const sapToi = queryParam(request, 'upcoming') === 'true';
    const loai = queryParam(request, 'venueType') as EventVenueType | null;

    let rows: Event[] = db.events.filter((e) => e.publishedAt !== null).map((e) => suKienRa(e));
    if (sapToi) rows = rows.filter((e) => e.status === EVENT_STATUS.PUBLISHED);
    if (loai) rows = rows.filter((e) => e.venueType === loai);
    // Chua ket thuc len truoc, gan nhat truoc; da ket thuc xuong cuoi, moi nhat truoc.
    const xong = (e: Event) => e.status === EVENT_STATUS.ENDED;
    rows.sort((a, b) =>
      xong(a) !== xong(b) ? (xong(a) ? 1 : -1) : xong(a) ? b.startsAt.localeCompare(a.startsAt) : a.startsAt.localeCompare(b.startsAt),
    );
    return HttpResponse.json(rows);
  }),

  http.get('*/api/public/events/:id', async ({ params }) => {
    await mockDelay();
    const e = findEvent(String(params.id));
    if (!e || !e.publishedAt) return notFound('Không tìm thấy sự kiện.');
    return HttpResponse.json(suKienRa(e));
  }),
];
