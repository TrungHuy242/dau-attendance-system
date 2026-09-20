import { z } from 'zod';

/**
 * Import danh sach SV tu Excel (UC-04).
 * STEP5 muc 4 chi dinh nghia phan `errors`; hinh dang cua `rows` suy tu kieu Student.
 */
export const studentImportRowSchema = z.object({
  studentCode: z.string().min(1),
  fullName: z.string().min(1),
  email: z.email(),
});

export type StudentImportRow = z.infer<typeof studentImportRowSchema>;

export const importErrorSchema = z.object({
  /** So dong trong file Excel, tinh tu 1. */
  row: z.number().int().positive(),
  column: z.string().min(1),
  message: z.string().min(1),
});

export type ImportError = z.infer<typeof importErrorSchema>;

/** POST /imports/students/preview */
export const importPreviewResponseSchema = z.object({
  rows: z.array(studentImportRowSchema),
  errors: z.array(importErrorSchema),
});

export type ImportPreviewResponse = z.infer<typeof importPreviewResponseSchema>;

/** POST /imports/students/commit */
export const importCommitRequestSchema = z.object({
  classSectionId: z.string().min(1),
  rows: z.array(studentImportRowSchema).min(1),
});

export type ImportCommitRequest = z.infer<typeof importCommitRequestSchema>;

export const importCommitResponseSchema = z.object({
  insertedCount: z.number().int().nonnegative(),
  skippedCount: z.number().int().nonnegative(),
});

export type ImportCommitResponse = z.infer<typeof importCommitResponseSchema>;
