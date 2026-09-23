/**
 * Enum module theo doi ra/vao. Xem STEP5 Phu luc A.2.
 * `PRESENCE_EVENT` doi ten thanh `PRESENCE_EVENT_TYPE` de khong va voi kieu `PresenceEvent`.
 */

export const PRESENCE_EVENT_TYPE = {
  ENTER: 'ENTER',
  EXIT: 'EXIT',
} as const;

export type PresenceEventType = (typeof PRESENCE_EVENT_TYPE)[keyof typeof PRESENCE_EVENT_TYPE];

export const PRESENCE_EVENT_TYPE_LABEL: Record<PresenceEventType, string> = {
  ENTER: 'Vào',
  EXIT: 'Ra',
};

/**
 * Nguon sinh ra su kien. Ten truong la `origin`, KHONG phai `source`,
 * de khong va voi ATTENDANCE_SOURCE = FACE | MANUAL.
 */
export const PRESENCE_EVENT_ORIGIN = {
  AUTO: 'AUTO',
  MANUAL: 'MANUAL',
} as const;

export type PresenceEventOrigin =
  (typeof PRESENCE_EVENT_ORIGIN)[keyof typeof PRESENCE_EVENT_ORIGIN];

export const PRESENCE_EVENT_ORIGIN_LABEL: Record<PresenceEventOrigin, string> = {
  AUTO: 'Tự động',
  MANUAL: 'Giảng viên hiệu chỉnh',
};

/**
 * Ly do mot khoang co mat bi dong lai.
 *
 * `TRACKING_OFF` them 23/09/2026 (Phu luc A.11). Khong dung lai `SESSION_CLOSE`
 * cho truong hop nay: buoi VAN dang mo, ghi la "dong buoi" thi nhat ky noi sai
 * ve viec da xay ra. Cung mot nguyen tac voi viec khong tinh nguoc thoi luong —
 * he thong chi duoc ghi dung thu no quan sat duoc.
 */
export const INTERVAL_CLOSED_BY = {
  EVENT: 'EVENT',
  SESSION_CLOSE: 'SESSION_CLOSE',
  TRACKING_OFF: 'TRACKING_OFF',
} as const;

export type IntervalClosedBy = (typeof INTERVAL_CLOSED_BY)[keyof typeof INTERVAL_CLOSED_BY];

export const INTERVAL_CLOSED_BY_LABEL: Record<IntervalClosedBy, string> = {
  EVENT: 'Theo sự kiện ra/vào',
  SESSION_CLOSE: 'Đóng buổi học',
  TRACKING_OFF: 'Tắt theo dõi ra/vào',
};

/** Phia nao cua vach ao duoc coi la ben trong phong. */
export const INSIDE_SIDE = {
  ABOVE: 'ABOVE',
  BELOW: 'BELOW',
} as const;

export type InsideSide = (typeof INSIDE_SIDE)[keyof typeof INSIDE_SIDE];

export const INSIDE_SIDE_LABEL: Record<InsideSide, string> = {
  ABOVE: 'Phía trên vạch',
  BELOW: 'Phía dưới vạch',
};
