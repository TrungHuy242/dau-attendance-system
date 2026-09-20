/**
 * Khoa cache cua khoi Giang vien. Dat theo cap bac de `invalidateQueries` dung
 * dung nhanh can lam moi, khong bao gio goi `invalidateQueries()` trong
 * (STEP5 muc 8).
 *
 * VD: sau khi mo mot buoi diem danh moi thi chi can
 * `invalidateQueries({ queryKey: lecturerKeys.classSections() })`.
 */
export const lecturerKeys = {
  all: ['lecturer'] as const,
  /** Danh sach lop hoc phan duoc phan cong cho nguoi dang dang nhap. */
  classSections: () => [...lecturerKeys.all, 'class-sections'] as const,
} as const;
