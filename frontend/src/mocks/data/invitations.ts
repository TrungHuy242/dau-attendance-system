import type { InvitationRecord } from './types';

/**
 * Du lieu seed cho khach moi su kien (docs/08 muc 7, BR-54).
 * 6 khach moi gia cua ev-01 phu DU 4 TRANG THAI:
 * 1. inv-01: u-sv-001 (sv.2100000001@dau.edu.vn) — da co mat va da nhan qua -> GIFT_RECEIVED
 * 2. inv-02: u-sv-002 (sv.2100000002@dau.edu.vn) — da co mat tai ses-01 -> ATTENDED
 * 3. inv-03: u-sv-029 (Sv.2100000029@DAU.EDU.VN, khac hoa thuong) — da dang ky ev-01, chua check-in -> REGISTERED
 * 4. inv-04: hai.dang@vien-nghien-cuu.test — khach ngoai truong, ten mien .test -> INVITED
 * 5. inv-05: trong.tan@kien-truc-viet.test — khach doanh nghiep, chua dang ky -> INVITED
 * 6. inv-06: thanh.binh@doanh-nghiep.test — khach moi chua dang ky -> INVITED
 */
export const invitationSeeds: InvitationRecord[] = [
  {
    id: 'inv-01',
    eventId: 'ev-01',
    fullName: 'Nguyễn Tuấn Kiệt',
    email: 'sv.2100000001@dau.edu.vn',
    organization: 'Khoa Kiến trúc, ĐH Kiến trúc Đà Nẵng',
    note: 'Đại diện sinh viên tiêu biểu',
    createdAt: '2026-10-01T08:00:00+07:00',
    updatedAt: '2026-10-01T08:00:00+07:00',
  },
  {
    id: 'inv-02',
    eventId: 'ev-01',
    fullName: 'Trần Thị Ngọc Ánh',
    email: 'sv.2100000002@dau.edu.vn',
    organization: 'Khoa Xây dựng, ĐH Kiến trúc Đà Nẵng',
    note: 'Trưởng nhóm đồ án đạt giải',
    createdAt: '2026-10-01T08:05:00+07:00',
    updatedAt: '2026-10-01T08:05:00+07:00',
  },
  {
    id: 'inv-03',
    eventId: 'ev-01',
    fullName: 'Hồ Vĩnh Khang',
    email: 'Sv.2100000029@DAU.EDU.VN',
    organization: 'Khoa Công nghệ thông tin, ĐH Kiến trúc Đà Nẵng',
    note: 'Đã gửi thư mời qua email khoa',
    createdAt: '2026-10-01T08:10:00+07:00',
    updatedAt: '2026-10-01T08:10:00+07:00',
  },
  {
    id: 'inv-04',
    eventId: 'ev-01',
    fullName: 'TS. Phạm Hải Đăng',
    email: 'hai.dang@vien-nghien-cuu.test',
    organization: 'Viện Nghiên cứu Đô thị Thông minh (giả lập)',
    note: 'Diễn giả khách mời tọa đàm',
    createdAt: '2026-10-01T08:15:00+07:00',
    updatedAt: '2026-10-01T08:15:00+07:00',
  },
  {
    id: 'inv-05',
    eventId: 'ev-01',
    fullName: 'ThS. Hoàng Trọng Tấn',
    email: 'trong.tan@kien-truc-viet.test',
    organization: 'Công ty Kiến trúc Xanh Mẫu (giả lập)',
    note: 'Đối tác doanh nghiệp tài trợ',
    createdAt: '2026-10-01T08:20:00+07:00',
    updatedAt: '2026-10-01T08:20:00+07:00',
  },
  {
    id: 'inv-06',
    eventId: 'ev-01',
    fullName: 'Lê Thanh Bình',
    email: 'thanh.binh@doanh-nghiep.test',
    organization: 'Hiệp hội Xây dựng Mẫu (giả lập)',
    note: 'Khách mời danh dự',
    createdAt: '2026-10-01T08:25:00+07:00',
    updatedAt: '2026-10-01T08:25:00+07:00',
  },
];
