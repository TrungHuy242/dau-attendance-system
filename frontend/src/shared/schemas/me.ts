import { z } from 'zod';
import { SESSION_STATUS } from '@/shared/constants/attendance';
import { attendanceRecordSchema } from './attendance';
import { idSchema, isoDateTimeSchema } from './common';
import { sessionSchema } from './session';

/**
 * Endpoint cua NGUOI THAM GIA — chi du lieu cua chinh minh, danh tinh lay tu token,
 * khong co tham so id nguoi o bat ky dau.
 */

/** GET /me/attendance — mot dong = mot su kien DA DONG / DA XAC NHAN phien. */
export const myAttendanceRowSchema = z.object({
  record: attendanceRecordSchema,
  session: z.object({
    id: idSchema,
    eventId: idSchema,
    eventCode: z.string().min(1),
    eventName: z.string().min(1),
    openedAt: isoDateTimeSchema,
    status: z.enum(SESSION_STATUS),
  }),
});

export type MyAttendanceRow = z.infer<typeof myAttendanceRowSchema>;

/** GET /me/sessions/:id — chi tiet ket qua cua minh o mot su kien. */
export const mySessionDetailSchema = z.object({
  session: sessionSchema,
  record: attendanceRecordSchema,
});

export type MySessionDetail = z.infer<typeof mySessionDetailSchema>;
