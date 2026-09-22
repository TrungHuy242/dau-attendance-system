import { z } from 'zod';
import { isoDateTimeSchema } from './common';

/**
 * GET /admin/overview — so lieu tong hop cho man hinh S-10.
 *
 * THEM VAO HOP DONG 22/09/2026 (Phu luc A.7). May chu tinh san va tra ve mot
 * lan, KHONG de trinh duyet goi sau endpoint roi tu cong: sau lan goi la sau
 * co hoi lech nhau, va cong o FE nghia la logic NFR-01 ton tai o hai noi.
 */
export const adminOverviewSchema = z.object({
  classSectionCount: z.number().int().nonnegative(),
  studentCount: z.number().int().nonnegative(),

  /** Ho so khuon mat: bao nhieu ho so ACTIVE tren tong so sinh vien. */
  faceProfileActiveCount: z.number().int().nonnegative(),
  faceProfileActivePercent: z.number().min(0).max(100),

  /** BR-02 — moi lop toi da mot buoi OPEN. */
  openSessionCount: z.number().int().nonnegative(),

  /**
   * BR-09 — so sinh vien vuot nguong vang, tinh tren cac buoi DA XAC NHAN.
   * He thong chi canh bao, khong tu ket luan dieu kien du thi.
   */
  overThresholdCount: z.number().int().nonnegative(),

  /**
   * NFR-01 — ty le diem danh thu cong TOAN TRUONG.
   * Don vi la cap (sinh vien, buoi). SV vang hoan toan khong vao mau so.
   * 20% la tin hieu can phan tich, khong phai nguong that bai.
   */
  manualRatePercent: z.number().min(0).max(100),
  totalStudentSessions: z.number().int().nonnegative(),
  manualStudentSessions: z.number().int().nonnegative(),

  generatedAt: isoDateTimeSchema,
});

export type AdminOverview = z.infer<typeof adminOverviewSchema>;
