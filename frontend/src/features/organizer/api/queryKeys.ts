import { KHOA_SU_KIEN_CUA_TOI, scopedKey } from '@/shared/api/queryKeys';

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
  myEvents: () => scopedKey(KHOA_SU_KIEN_CUA_TOI),
  /** MH-21, MH-22 — mot su kien. */
  event: (eventId: string) => scopedKey(['organizer', 'events', eventId]),
  /** MH-22 — danh sach dang ky kem trang thai ho so khuon mat. */
  registrations: (eventId: string) => scopedKey(['organizer', 'events', eventId, 'registrations']),
  /** MH-22 — danh sach thanh vien ban to chuc su kien. */
  eventMembers: (eventId: string) => scopedKey(['organizer', 'events', eventId, 'members']),
  /** MH-22 — danh sach khach moi su kien (BR-54). */
  invitations: (eventId: string) => scopedKey(['organizer', 'events', eventId, 'invitations']),
  /** MH-22 — danh sach qua tang su kien (BR-55). */
  gifts: (eventId: string) => scopedKey(['organizer', 'events', eventId, 'gifts']),
  /** MH-22 — tien to ung vien: lam moi theo tien to nay thi moi o tim (moi chuoi search) deu duoc lam moi. */
  memberCandidatesAll: (eventId: string) => scopedKey(['organizer', 'events', eventId, 'candidates']),
  /** MH-22 — ung vien ban to chuc theo mot chuoi tim. */
  memberCandidates: (eventId: string, search: string) =>
    scopedKey(['organizer', 'events', eventId, 'candidates', search]),

  /** MH-23 — thong tin mot phien check-in. */
  session: (sessionId: string) => scopedKey(['organizer', 'sessions', sessionId]),
  /**
   * MH-23 — bang check-in cua mot phien. Vong nhan dien CHEN THANG ban ghi vao day bang
   * `setQueryData`, chi refetch luc mo man hinh va luc dong phien.
   */
  sessionAttendance: (sessionId: string) => scopedKey(['organizer', 'sessions', sessionId, 'attendance']),
  sessionVerifications: (sessionId: string) => scopedKey(['organizer', 'sessions', sessionId, 'verifications']),
  /** MH-23 — tram camera cua phien (docs/09 muc 3). */
  stations: (sessionId: string) => scopedKey(['organizer', 'sessions', sessionId, 'stations']),
  /** Khung hinh moi nhat cua mot tram (docs/09 BR-76) — chi trong bo nho, lam moi ~1 lan / giay. */
  stationFrame: (sessionId: string, stationId: string) =>
    scopedKey(['organizer', 'sessions', sessionId, 'stations', stationId, 'frame']),
  /** MH-23b — tram tu xem minh (dien thoai, khong dang nhap). */
  stationSelf: (stationId: string) => scopedKey(['station', stationId, 'me']),
  /** MH-24 — lich su sua mot ban ghi (BR-19). */
  attendanceChanges: (recordId: string) => scopedKey(['organizer', 'attendance', recordId, 'changes']),
  /** MH-25 — thong ke mot su kien. */
  /** Tien to: moi bao cao / nhat ky ra-vao (lam moi sau khi sua luot, BR-67). */
  reportsAll: () => scopedKey(['organizer', 'reports']),
  /** Tien to: moi phien + ket qua (lam moi sau khi sua luot, BR-67). */
  sessionsAll: () => scopedKey(['organizer', 'sessions']),
  report: (eventId: string) => scopedKey(['organizer', 'reports', eventId]),
  /** MH-25 — luot vao / ra theo khoang cho bieu do (docs/09). */
  reportFlow: (eventId: string) => scopedKey(['organizer', 'reports', eventId, 'flow']),
  /** Nhat ky ra/vao cua su kien (docs/09 muc 5b). */
  eventMovements: (eventId: string) => scopedKey(['organizer', 'reports', eventId, 'movements']),
  /** MH-25 — dong thoi gian ra / vao cua mot nguoi. */
  movements: (recordId: string) => scopedKey(['organizer', 'attendance', recordId, 'movements']),
} as const;
