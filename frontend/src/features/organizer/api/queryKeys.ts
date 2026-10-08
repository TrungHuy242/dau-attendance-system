import { scopedKey } from '@/shared/api/queryKeys';

/**
 * Khoa cache cua khoi Nguoi quan ly su kien. Dat theo cap bac de lam moi dung nhanh,
 * khong bao gio goi `invalidateQueries()` trong.
 *
 * Moi khoa deu di qua `scopedKey` nen mang san user.id o dau — xem
 * `shared/api/queryKeys.ts` de biet vi sao day la rang buoc bao mat (SEC-01).
 */
export const organizerKeys = {
  all: () => scopedKey(['organizer']),
  /** MH-20 — su kien cua nguoi dang dang nhap. */
  myEvents: () => scopedKey(['organizer', 'events']),
  /** MH-21, MH-22 — mot su kien. */
  event: (eventId: string) => scopedKey(['organizer', 'events', eventId]),
  /** MH-22 — danh sach dang ky kem trang thai ho so khuon mat. */
  registrations: (eventId: string) => scopedKey(['organizer', 'events', eventId, 'registrations']),

  /** MH-23 — thong tin mot phien check-in. */
  session: (sessionId: string) => scopedKey(['organizer', 'sessions', sessionId]),
  /**
   * MH-23 — bang check-in cua mot phien. Vong nhan dien CHEN THANG ban ghi vao day bang
   * `setQueryData`, chi refetch luc mo man hinh va luc dong phien.
   */
  sessionAttendance: (sessionId: string) => scopedKey(['organizer', 'sessions', sessionId, 'attendance']),
  sessionVerifications: (sessionId: string) => scopedKey(['organizer', 'sessions', sessionId, 'verifications']),
  /** MH-24 — lich su sua mot ban ghi (BR-19). */
  attendanceChanges: (recordId: string) => scopedKey(['organizer', 'attendance', recordId, 'changes']),
  /** MH-25 — thong ke mot su kien. */
  report: (eventId: string) => scopedKey(['organizer', 'reports', eventId]),
} as const;
