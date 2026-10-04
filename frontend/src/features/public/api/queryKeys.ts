import { scopedKey } from '@/shared/api/queryKeys';

/**
 * Khoa cache khoi Cong khai. Van di qua `scopedKey`: chua dang nhap thi khoa mang "khach",
 * dang nhap roi thi mang user.id — tinh trang "ban da dang ky" khong lot giua hai nguoi (SEC-01).
 */
export const publicKeys = {
  eventsAll: () => scopedKey(['public', 'events']),
  events: (q: unknown) => scopedKey(['public', 'events', q]),
  event: (eventId: string) => scopedKey(['public', 'event', eventId]),
  myRegistrations: () => scopedKey(['public', 'my-registrations']),
} as const;
