import { z } from 'zod';
import { idSchema } from './common';

export const classSectionSchema = z.object({
  id: idSchema,
  /** VD: "CNTT2024.01" */
  code: z.string().min(1),
  name: z.string().min(1),
  credits: z.number().int().positive(),
  lecturerId: idSchema.nullable(),
  lecturerName: z.string().nullable(),
  studentCount: z.number().int().nonnegative(),
  /** Tong so tiet cua hoc phan — mau so cua BR-09. */
  totalPeriods: z.number().int().positive(),
  /**
   * BR-09 [XM] — tham so cau hinh, KHONG hard-code.
   * Tinh tren totalPeriods, khong phai so tiet da dien ra. Chi ADMIN sua duoc.
   * He thong chi canh bao, khong tu ket luan cam thi.
   */
  absenceThresholdPercent: z.number().min(0).max(100),
});

export type ClassSection = z.infer<typeof classSectionSchema>;

export const createClassSectionRequestSchema = z.object({
  code: z.string().trim().min(1, 'Nhập mã lớp học phần'),
  name: z.string().trim().min(1, 'Nhập tên học phần'),
  credits: z.number().int().positive('Số tín chỉ phải lớn hơn 0'),
  totalPeriods: z.number().int().positive('Tổng số tiết phải lớn hơn 0'),
  absenceThresholdPercent: z.number().min(0).max(100).default(20),
});

export type CreateClassSectionRequest = z.infer<typeof createClassSectionRequestSchema>;

export const updateClassSectionRequestSchema = createClassSectionRequestSchema.partial();

export type UpdateClassSectionRequest = z.infer<typeof updateClassSectionRequestSchema>;

/** PUT /class-sections/:id/lecturer — RBAC danh 📝. null = go phan cong. */
export const assignLecturerRequestSchema = z.object({
  lecturerId: idSchema.nullable(),
  reason: z.string().trim().min(5, 'Nhập lý do, tối thiểu 5 ký tự'),
});

export type AssignLecturerRequest = z.infer<typeof assignLecturerRequestSchema>;
