/** Enum va tham so cua su kien — docs/04 muc 5, 7. Khop dung chuoi backend. */

/**
 * Vong doi su kien. `DRAFT -> PUBLISHED` do nguoi quan ly "Cong bo"; hai buoc sau
 * CHI theo thoi gian, may chu tinh tu dong ho khi doc (docs/04 muc 5.1). FE khong tu suy.
 */
export const EVENT_STATUS = {
  DRAFT: 'DRAFT',
  PUBLISHED: 'PUBLISHED',
  ONGOING: 'ONGOING',
  ENDED: 'ENDED',
} as const;

export type EventStatus = (typeof EVENT_STATUS)[keyof typeof EVENT_STATUS];

export const EVENT_STATUS_LABEL: Record<EventStatus, string> = {
  DRAFT: 'Nháp',
  PUBLISHED: 'Đã công bố',
  ONGOING: 'Đang diễn ra',
  ENDED: 'Đã kết thúc',
};

/** Loai dia diem — truc thuc nghiem trong nha / ngoai troi (file 03 muc 9). */
export const EVENT_VENUE_TYPE = {
  INDOOR: 'INDOOR',
  OUTDOOR: 'OUTDOOR',
} as const;

export type EventVenueType = (typeof EVENT_VENUE_TYPE)[keyof typeof EVENT_VENUE_TYPE];

export const EVENT_VENUE_TYPE_LABEL: Record<EventVenueType, string> = {
  INDOOR: 'Trong nhà',
  OUTDOOR: 'Ngoài trời',
};

/** Doi tuong: noi bo truong chi cho email thuoc ten mien da xac nhan (BR-06). */
export const EVENT_AUDIENCE = {
  INTERNAL: 'INTERNAL',
  PUBLIC: 'PUBLIC',
} as const;

export type EventAudience = (typeof EVENT_AUDIENCE)[keyof typeof EVENT_AUDIENCE];

export const EVENT_AUDIENCE_LABEL: Record<EventAudience, string> = {
  INTERNAL: 'Nội bộ trường',
  PUBLIC: 'Công khai',
};

/** BR-11 — mo phien check-in tu truoc gio bat dau bao nhieu phut. */
export const CHECKIN_OPEN_BEFORE_MINUTES = 30;

/** MH-21 — tran so nguoi toi da cua mot su kien, khop EVENT_CAPACITY_MAX cua backend (qua tran -> CSDL tran so). */
export const EVENT_CAPACITY_MAX = 100_000;

/** BR-06 — ten mien email cua tai khoan noi bo truong. */
export const INTERNAL_EMAIL_DOMAIN = 'dau.edu.vn';

/** BR-29 — tu xoa du lieu khuon mat sau so thang khong tham gia su kien nao (chi backend). */
export const FACE_RETENTION_MONTHS = 12;

/**
 * Tinh trang DANG KY — nhan TINH RA tu trang thai su kien, han dang ky va so cho; khong phai
 * mot trang thai luu tru. Su kien nhap hoac da ket thuc thi khong co nhan nay.
 */
export const REGISTRATION_STATE = {
  OPEN: 'OPEN',
  DEADLINE_PASSED: 'DEADLINE_PASSED',
  FULL: 'FULL',
} as const;

export type RegistrationState = (typeof REGISTRATION_STATE)[keyof typeof REGISTRATION_STATE];

export const REGISTRATION_STATE_LABEL: Record<RegistrationState, string> = {
  OPEN: 'Đang nhận đăng ký',
  DEADLINE_PASSED: 'Hết hạn đăng ký',
  FULL: 'Đã đủ chỗ',
};

/**
 * Nhom thanh vien ban to chuc — docs/08 muc 4, 7.
 * OPERATIONS: Nhom Quan ly su kien (check-in, mo/dong phien, xac minh giay to).
 * GUESTS: Nhom Moi khach (khach moi, qua tang, lien he).
 */
export const EVENT_TEAM = {
  OPERATIONS: 'OPERATIONS',
  GUESTS: 'GUESTS',
} as const;

export type EventTeam = (typeof EVENT_TEAM)[keyof typeof EVENT_TEAM];

export const EVENT_TEAM_LABEL: Record<EventTeam, string> = {
  OPERATIONS: 'Nhóm Quản lý sự kiện',
  GUESTS: 'Nhóm Mời khách',
};

/**
 * Tu cach cua NGUOI DANG XEM voi su kien — docs/08 muc 4, 7.
 * null neu khong thuoc ban to chuc su kien hoac la Admin / API cong khai.
 */
export const EVENT_ACCESS = {
  LEAD: 'LEAD',
  OPERATIONS: 'OPERATIONS',
  GUESTS: 'GUESTS',
} as const;

export type EventAccess = (typeof EVENT_ACCESS)[keyof typeof EVENT_ACCESS];

export const EVENT_ACCESS_LABEL: Record<EventAccess, string> = {
  LEAD: 'Trưởng ban',
  OPERATIONS: 'Nhóm Quản lý sự kiện',
  GUESTS: 'Nhóm Mời khách',
};

/**
 * Trang thai khach moi su kien — docs/08 muc 7, BR-54.
 * Tinh luc doc theo thu tu uu tien: GIFT_RECEIVED > ATTENDED > REGISTERED > INVITED.
 */
export const INVITATION_STATUS = {
  INVITED: 'INVITED',
  REGISTERED: 'REGISTERED',
  ATTENDED: 'ATTENDED',
  GIFT_RECEIVED: 'GIFT_RECEIVED',
} as const;

export type InvitationStatus = (typeof INVITATION_STATUS)[keyof typeof INVITATION_STATUS];

export const INVITATION_STATUS_LABEL: Record<InvitationStatus, string> = {
  INVITED: 'Đã mời',
  REGISTERED: 'Đã đăng ký',
  ATTENDED: 'Đã có mặt',
  GIFT_RECEIVED: 'Đã nhận quà',
};

