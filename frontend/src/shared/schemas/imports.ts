import { z } from 'zod';
import { IMPORT_ROW_KIND } from '@/shared/constants/imports';
import { idSchema, isoDateTimeSchema } from './common';

/**
 * Import danh sach SV tu Excel (UC-04, S-13).
 *
 * HINH DANG NAY THAY CHO BAN O STEP5 muc 4. Ban cu chi co `{rows, errors}` —
 * khong dien dat duoc ba loai dong (MOI / DA CO / LOI), khong co canh bao ho ten
 * lech, va khong co ma ban xem truoc de chan nhan doi du lieu.
 */
export const importErrorSchema = z.object({
  /** So dong trong file Excel, tinh tu 1 va KHONG ke dong tieu de. */
  row: z.number().int().positive(),
  column: z.string().min(1),
  message: z.string().min(1),
});

export type ImportError = z.infer<typeof importErrorSchema>;

export const importPreviewRowSchema = z.object({
  row: z.number().int().positive(),
  kind: z.enum(IMPORT_ROW_KIND),
  /** `null` khi dong thieu han o do — van phai hien de nguoi dung biet dong nao hong. */
  studentCode: z.string().nullable(),
  fullName: z.string().nullable(),
  email: z.string().nullable(),
  /**
   * Chi co voi dong DA CO va chi khi ho ten trong file KHAC ho ten dang luu.
   * Co the la go nham, cung co the la doi ten that — he thong khong doan,
   * chi canh bao va van cho nhap. Thong tin cu KHONG bi ghi de.
   */
  existingFullName: z.string().nullable(),
  errors: z.array(importErrorSchema),
});

export type ImportPreviewRow = z.infer<typeof importPreviewRowSchema>;

/** POST /imports/students/preview */
export const importPreviewResponseSchema = z.object({
  /**
   * Ma ban xem truoc. Dung MOT LAN, het han sau 15 phut.
   * Khong co no thi bam xac nhan hai lan la nhan doi du lieu.
   */
  previewToken: z.string().min(1),
  expiresAt: isoDateTimeSchema,
  classSectionId: idSchema,
  classSectionCode: z.string().min(1),
  fileName: z.string().min(1),
  totalRows: z.number().int().nonnegative(),
  newCount: z.number().int().nonnegative(),
  existingCount: z.number().int().nonnegative(),
  errorCount: z.number().int().nonnegative(),
  rows: z.array(importPreviewRowSchema),
});

export type ImportPreviewResponse = z.infer<typeof importPreviewResponseSchema>;

/** POST /imports/students/commit — chi gui ma, du lieu da nam o may chu. */
export const importCommitRequestSchema = z.object({
  previewToken: z.string().min(1),
});

export type ImportCommitRequest = z.infer<typeof importCommitRequestSchema>;

export const importCommitResponseSchema = z.object({
  /** So sinh vien tao moi. */
  insertedCount: z.number().int().nonnegative(),
  /** So sinh vien da co, chi duoc them vao lop. */
  linkedCount: z.number().int().nonnegative(),
  /**
   * So tai khoan dang nhap duoc tao. Mat khau ban dau = MSSV, kem co bat buoc
   * doi o lan dang nhap dau. Xem SEC-02 trong TODO.md.
   */
  accountCount: z.number().int().nonnegative(),
  /** Si so cua lop sau khi nhap. */
  classStudentCount: z.number().int().nonnegative(),
});

export type ImportCommitResponse = z.infer<typeof importCommitResponseSchema>;
