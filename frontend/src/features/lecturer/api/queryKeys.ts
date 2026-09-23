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
 * `invalidateQueries({ queryKey: lecturerKeys.classSections() })`.
 */
export const lecturerKeys = {
  all: () => scopedKey(['lecturer']),
  /** Danh sach lop hoc phan duoc phan cong cho nguoi dang dang nhap. */
  classSections: () => scopedKey(['lecturer', 'class-sections']),

  /** S-21 — danh sach sinh vien cua mot lop. */
  classStudents: (classSectionId: string) =>
    scopedKey(['lecturer', 'class-sections', classSectionId, 'students']),
  /** S-21 — trang thai ho so khuon mat cua ca lop (UC-19). */
  classFaceProfiles: (classSectionId: string) =>
    scopedKey(['lecturer', 'class-sections', classSectionId, 'face-profiles']),
  /** S-21 — lich su buoi diem danh cua mot lop (Phu luc A.10). */
  classSessions: (classSectionId: string) =>
    scopedKey(['lecturer', 'class-sections', classSectionId, 'sessions']),
} as const;
