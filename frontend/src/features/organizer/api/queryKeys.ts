import { scopedKey } from '@/shared/api/queryKeys';

/**
 * Khoa cache cua khoi Giang vien. Dat theo cap bac de `invalidateQueries` dung
 * dung nhanh can lam moi, khong bao gio goi `invalidateQueries()` trong
 * (STEP5 muc 8).
 *
 * Moi khoa deu di qua `scopedKey` nen mang san user.id o dau — xem
 * `shared/api/queryKeys.ts` de biet vi sao day la rang buoc bao mat.
 * Vi vay `all` la HAM chu khong phai hang: no phu thuoc nguoi dang dang nhap.
 *
 * VD: sau khi mo mot buoi diem danh moi thi chi can
 * `invalidateQueries({ queryKey: organizerKeys.classSections() })`.
 */
export const organizerKeys = {
  all: () => scopedKey(['organizer']),
  /** Danh sach lop hoc phan duoc phan cong cho nguoi dang dang nhap. */
  classSections: () => scopedKey(['organizer', 'class-sections']),

  /** S-21 — danh sach sinh vien cua mot lop. */
  classStudents: (classSectionId: string) =>
    scopedKey(['organizer', 'class-sections', classSectionId, 'students']),
  /** S-21 — trang thai ho so khuon mat cua ca lop (UC-19). */
  classFaceProfiles: (classSectionId: string) =>
    scopedKey(['organizer', 'class-sections', classSectionId, 'face-profiles']),
  /** S-21 — lich su buoi diem danh cua mot lop (Phu luc A.10). */
  classSessions: (classSectionId: string) =>
    scopedKey(['organizer', 'class-sections', classSectionId, 'sessions']),

  /** S-23 — thong tin mot buoi. */
  session: (sessionId: string) => scopedKey(['organizer', 'sessions', sessionId]),
  /**
   * S-23 — bang diem danh cua mot buoi. Vong nhan dien CHEN THANG ban ghi vao day
   * bang `setQueryData` (Phu luc A.8), chi refetch luc mo man hinh va luc dong buoi.
   */
  sessionAttendance: (sessionId: string) =>
    scopedKey(['organizer', 'sessions', sessionId, 'attendance']),
  /** S-25, S-27 — su kien, khoang va tong ket ra/vao cua mot buoi. */
  sessionPresence: (sessionId: string) => scopedKey(['organizer', 'sessions', sessionId, 'presence']),
  /** S-27 — lich su hieu chinh mot su kien ra/vao (BR-28). */
  presenceEventChanges: (eventId: string) => scopedKey(['organizer', 'presence-events', eventId, 'changes']),
  /** S-31 — bao cao chuyen can mot lop (A.6.3). */
  report: (classSectionId: string) => scopedKey(['organizer', 'reports', classSectionId]),
  /** S-22, S-30 — danh sach phong (Phu luc A.15). */
  rooms: () => scopedKey(['organizer', 'rooms']),
  /** S-30 — cau hinh camera + vach ao cua mot phong (UC-20). */
  cameraConfig: (roomId: string) => scopedKey(['organizer', 'rooms', roomId, 'camera-config']),
  /** S-25 — lich su sua mot ban ghi (BR-07). */
  attendanceChanges: (recordId: string) => scopedKey(['organizer', 'attendance', recordId, 'changes']),
} as const;
