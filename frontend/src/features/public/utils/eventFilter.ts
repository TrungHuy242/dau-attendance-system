import { EVENT_STATUS } from '@/shared/constants/events';
import type { Event } from '@/shared/schemas';
import { khopTim } from '@/shared/utils/text';

/**
 * Bo loc "Thoi gian" cua MH-05. Mac dinh CHUA KET THUC (sap dien ra + dang dien ra): ra soat 24/11/2026 thay
 * "Tat ca" tron su kien da ket thuc len cung. Khong dung `upcoming=true` cua may chu vi no chi giu PUBLISHED —
 * su kien DANG dien ra (luc nguoi ta can mo trang nhat) se bi an.
 */
export const PUBLIC_WHEN = { NOT_ENDED: 'not-ended', ENDED: 'ended', ALL: 'all' } as const;
export type PublicWhen = (typeof PUBLIC_WHEN)[keyof typeof PUBLIC_WHEN];

/** Gia tri tren duong dan `?when=` — thieu hoac la thi ve mac dinh. */
export function docWhen(v: string | null): PublicWhen {
  return v === PUBLIC_WHEN.ENDED || v === PUBLIC_WHEN.ALL ? v : PUBLIC_WHEN.NOT_ENDED;
}

/** Loc theo `status` MAY CHU tra ve (khong tu suy tu dong ho) + ten / ma su kien. Khong doi thu tu. */
export function locSuKien(events: readonly Event[], when: PublicWhen, tim: string): Event[] {
  return events.filter((e) => {
    const daKetThuc = e.status === EVENT_STATUS.ENDED;
    if (when === PUBLIC_WHEN.NOT_ENDED && daKetThuc) return false;
    if (when === PUBLIC_WHEN.ENDED && !daKetThuc) return false;
    return khopTim(e.name, tim) || khopTim(e.code, tim);
  });
}
