import { z } from 'zod';
import { isoDateTimeSchema } from './common';

/**
 * GET /admin/overview — so lieu tong hop MH-10. May chu tinh san, FE khong tu cong:
 * cong o FE nghia la cong thuc ty le thu cong ton tai o hai noi.
 */
export const adminOverviewSchema = z.object({
  /** Su kien da cong bo (khong tinh ban nhap). */
  eventCount: z.number().int().nonnegative(),
  upcomingEventCount: z.number().int().nonnegative(),
  participantCount: z.number().int().nonnegative(),

  faceProfileActiveCount: z.number().int().nonnegative(),
  faceProfileActivePercent: z.number().min(0).max(100),
  /** BR-26 — ho so trung dang cho Admin duyet. */
  faceProfilePendingVerificationCount: z.number().int().nonnegative(),

  openSessionCount: z.number().int().nonnegative(),

  /** BR-21 — don vi la cap (nguoi, su kien) da xac nhan; nguoi khong den khong vao mau so. */
  manualRatePercent: z.number().min(0).max(100),
  totalParticipations: z.number().int().nonnegative(),
  manualParticipations: z.number().int().nonnegative(),

  generatedAt: isoDateTimeSchema,
});

export type AdminOverview = z.infer<typeof adminOverviewSchema>;
