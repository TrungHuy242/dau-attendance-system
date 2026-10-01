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
});

export type ClassSection = z.infer<typeof classSectionSchema>;

export const createClassSectionRequestSchema = z.object({
  code: z.string().trim().min(1, 'Nhập mã lớp học phần'),
  name: z.string().trim().min(1, 'Nhập tên học phần'),
  credits: z.number().int().positive('Số tín chỉ phải lớn hơn 0'),
});

export type CreateClassSectionRequest = z.infer<typeof createClassSectionRequestSchema>;

export const updateClassSectionRequestSchema = createClassSectionRequestSchema.partial();

export type UpdateClassSectionRequest = z.infer<typeof updateClassSectionRequestSchema>;
