import { SESSION_STATUS, type SessionStatus } from '@/shared/constants/attendance';
import {
  EVENT_AUDIENCE,
  EVENT_VENUE_TYPE,
  type EventAudience,
  type EventVenueType,
} from '@/shared/constants/events';
import { participantId } from './participants';
import { NGAY, tuBayGio } from './time';
import { ORGANIZER_MAIN_ID, ORGANIZER_OTHER_ID } from './users';

export const EVENT_ONGOING_ID = 'ev-01';
export const EVENT_MANUAL_ZERO_ID = 'ev-02';
export const EVENT_MANUAL_HIGH_ID = 'ev-03';
export const EVENT_NORMAL_ID = 'ev-04';
export const EVENT_CLOSED_ID = 'ev-05';
/** Su kien cua nguoi quan ly KHAC — de thu 403; nguoi quan ly chinh tham gia o day. */
export const EVENT_OTHER_ID = 'ev-06';
/** Sap bat dau trong 20 phut — khung gio check-in DA mo, chua co phien. */
export const EVENT_SOON_ID = 'ev-07';
/** Noi bo truong, DA DAY cho — thu dang ky khi het cho va huy de tra cho (BR-34). */
export const EVENT_FULL_ID = 'ev-08';
export const EVENT_DRAFT_ID = 'ev-09';
/** Cong khai, cua nguoi quan ly khac, con nhieu cho — thu dang ky moi. */
export const EVENT_PUBLIC_ID = 'ev-10';
/** Da qua han dang ky — khong dang ky them, khong huy duoc (BR-07, BR-34). */
export const EVENT_DEADLINE_PASSED_ID = 'ev-11';

export const SESSION_OPEN_ID = 'ses-01';
export const SESSION_MANUAL_ZERO_ID = 'ses-02';
export const SESSION_MANUAL_HIGH_ID = 'ses-03';
export const SESSION_NORMAL_ID = 'ses-04';
export const SESSION_CLOSED_ID = 'ses-05';
export const SESSION_OTHER_ID = 'ses-06';

const khoang = (tu: number, den: number) => Array.from({ length: den - tu + 1 }, (_, k) => tu + k);

export interface EventSeed {
  id: string;
  code: string;
  name: string;
  description: string;
  /** Phut tinh tu SEED_NOW. */
  startMin: number;
  durationMin: number;
  venueName: string;
  venueType: EventVenueType;
  capacity: number | null;
  /** Phut tinh tu SEED_NOW. */
  deadlineMin: number;
  audience: EventAudience;
  published: boolean;
  organizerId: string;
  /** Chi so trong pool nguoi tham gia. */
  registrantIndexes: number[];
  /** Tai khoan ngoai pool cung dang ky (nguoi quan ly di tham gia). */
  extraRegistrants: string[];
  session: { id: string; status: SessionStatus } | null;
  note: string;
}

export const EVENT_SEEDS: EventSeed[] = [
  {
    id: EVENT_ONGOING_ID,
    code: 'SK-2026-001',
    name: 'Hội thảo Kiến trúc xanh và đô thị bền vững',
    description: 'Chia sẻ kinh nghiệm thiết kế công trình tiết kiệm năng lượng và quy hoạch đô thị xanh.',
    startMin: -30,
    durationMin: 180,
    venueName: 'Hội trường A',
    venueType: EVENT_VENUE_TYPE.INDOOR,
    capacity: 120,
    deadlineMin: 60,
    audience: EVENT_AUDIENCE.PUBLIC,
    published: true,
    organizerId: ORGANIZER_MAIN_ID,
    registrantIndexes: [...khoang(0, 39), ...khoang(88, 92)],
    extraRegistrants: [ORGANIZER_MAIN_ID],
    session: { id: SESSION_OPEN_ID, status: SESSION_STATUS.OPEN },
    note: 'Đang diễn ra, phiên check-in đang mở — để thử màn hình check-in',
  },
  {
    id: EVENT_MANUAL_ZERO_ID,
    code: 'SK-2026-002',
    name: 'Workshop Mô hình thông tin công trình (BIM) cơ bản',
    description: 'Thực hành dựng mô hình BIM cho một công trình nhà ở thấp tầng.',
    startMin: -25 * NGAY,
    durationMin: 180,
    venueName: 'Phòng máy B203',
    venueType: EVENT_VENUE_TYPE.INDOOR,
    capacity: 45,
    deadlineMin: -26 * NGAY,
    audience: EVENT_AUDIENCE.PUBLIC,
    published: true,
    organizerId: ORGANIZER_MAIN_ID,
    registrantIndexes: khoang(0, 39),
    extraRegistrants: [],
    session: { id: SESSION_MANUAL_ZERO_ID, status: SESSION_STATUS.CONFIRMED },
    note: 'Tỷ lệ thủ công 0% — cực dưới của chỉ số',
  },
  {
    id: EVENT_MANUAL_HIGH_ID,
    code: 'SK-2026-003',
    name: 'Ngày hội việc làm ngành Xây dựng 2026',
    description: 'Gặp gỡ doanh nghiệp, phỏng vấn thực tập ngay tại gian hàng.',
    startMin: -23 * NGAY,
    durationMin: 225,
    venueName: 'Sân trung tâm',
    venueType: EVENT_VENUE_TYPE.OUTDOOR,
    capacity: 300,
    deadlineMin: -24 * NGAY,
    audience: EVENT_AUDIENCE.INTERNAL,
    published: true,
    organizerId: ORGANIZER_MAIN_ID,
    registrantIndexes: khoang(0, 87),
    extraRegistrants: [],
    session: { id: SESSION_MANUAL_HIGH_ID, status: SESSION_STATUS.CONFIRMED },
    note: 'Tỷ lệ thủ công 30%, đủ cả 6 nguyên nhân — cực trên của chỉ số; ngoài trời',
  },
  {
    id: EVENT_NORMAL_ID,
    code: 'SK-2026-004',
    name: 'Tọa đàm Bảo tồn di sản kiến trúc',
    description: 'Các chuyên gia trao đổi về bảo tồn nhà cổ và phố cổ miền Trung.',
    startMin: -16 * NGAY,
    durationMin: 180,
    venueName: 'Hội trường B',
    venueType: EVENT_VENUE_TYPE.INDOOR,
    capacity: null,
    deadlineMin: -17 * NGAY,
    audience: EVENT_AUDIENCE.PUBLIC,
    published: true,
    organizerId: ORGANIZER_MAIN_ID,
    registrantIndexes: khoang(0, 87),
    extraRegistrants: [],
    session: { id: SESSION_NORMAL_ID, status: SESSION_STATUS.CONFIRMED },
    note: 'Sự kiện bình thường, không giới hạn chỗ',
  },
  {
    id: EVENT_CLOSED_ID,
    code: 'SK-2026-005',
    name: 'Triển lãm đồ án tốt nghiệp ngoài trời',
    description: 'Trưng bày mô hình và bản vẽ đồ án tốt nghiệp khóa 2021.',
    startMin: -13 * NGAY,
    durationMin: 180,
    venueName: 'Khuôn viên khu A',
    venueType: EVENT_VENUE_TYPE.OUTDOOR,
    capacity: 150,
    deadlineMin: -14 * NGAY,
    audience: EVENT_AUDIENCE.PUBLIC,
    published: true,
    organizerId: ORGANIZER_MAIN_ID,
    registrantIndexes: khoang(0, 87),
    extraRegistrants: [],
    session: { id: SESSION_CLOSED_ID, status: SESSION_STATUS.CLOSED },
    note: 'Phiên đã đóng nhưng CHƯA xác nhận — để thử màn hình kết quả',
  },
  {
    id: EVENT_OTHER_ID,
    code: 'SK-2026-006',
    name: 'Seminar Vật liệu xây dựng mới',
    description: 'Giới thiệu bê tông nhẹ, kính tiết kiệm năng lượng và vật liệu tái chế.',
    startMin: -18 * NGAY,
    durationMin: 180,
    venueName: 'Phòng hội thảo C101',
    venueType: EVENT_VENUE_TYPE.INDOOR,
    capacity: 60,
    deadlineMin: -19 * NGAY,
    audience: EVENT_AUDIENCE.INTERNAL,
    published: true,
    organizerId: ORGANIZER_OTHER_ID,
    registrantIndexes: khoang(0, 39),
    extraRegistrants: [ORGANIZER_MAIN_ID],
    session: { id: SESSION_OTHER_ID, status: SESSION_STATUS.CONFIRMED },
    note: 'Của người quản lý khác; người quản lý chính đi tham gia (vai trò cộng dồn)',
  },
  {
    id: EVENT_SOON_ID,
    code: 'SK-2026-007',
    name: 'Câu lạc bộ Ký họa — buổi sinh hoạt tháng 10',
    description: 'Ký họa phối cảnh công trình quanh khuôn viên trường.',
    startMin: 20,
    durationMin: 120,
    venueName: 'Phòng A305',
    venueType: EVENT_VENUE_TYPE.INDOOR,
    capacity: 30,
    deadlineMin: 20,
    audience: EVENT_AUDIENCE.PUBLIC,
    published: true,
    organizerId: ORGANIZER_MAIN_ID,
    registrantIndexes: [...khoang(0, 9), 88],
    extraRegistrants: [],
    session: null,
    note: 'Bắt đầu sau 20 phút — khung giờ check-in đã mở, chưa có phiên',
  },
  {
    id: EVENT_FULL_ID,
    code: 'SK-2026-008',
    name: 'Hội nghị sinh viên nghiên cứu khoa học',
    description: 'Sinh viên trình bày đề tài nghiên cứu khoa học cấp khoa.',
    startMin: 3 * NGAY,
    durationMin: 240,
    venueName: 'Hội trường A',
    venueType: EVENT_VENUE_TYPE.INDOOR,
    capacity: 12,
    deadlineMin: 2 * NGAY,
    audience: EVENT_AUDIENCE.INTERNAL,
    published: true,
    organizerId: ORGANIZER_MAIN_ID,
    registrantIndexes: khoang(0, 11),
    extraRegistrants: [],
    session: null,
    note: 'Nội bộ, đã đủ 12 chỗ — thử hết chỗ và hủy để trả chỗ',
  },
  {
    id: EVENT_DRAFT_ID,
    code: 'SK-2026-009',
    name: 'Chuyến tham quan công trình thực tế',
    description: 'Tham quan công trường một tòa nhà văn phòng đang thi công.',
    startMin: 14 * NGAY,
    durationMin: 300,
    venueName: 'Tập trung tại cổng chính',
    venueType: EVENT_VENUE_TYPE.OUTDOOR,
    capacity: 40,
    deadlineMin: 10 * NGAY,
    audience: EVENT_AUDIENCE.PUBLIC,
    published: false,
    organizerId: ORGANIZER_MAIN_ID,
    registrantIndexes: [],
    extraRegistrants: [],
    session: null,
    note: 'Bản nháp, chưa công bố',
  },
  {
    id: EVENT_PUBLIC_ID,
    code: 'SK-2026-010',
    name: 'Ngày hội Kiến trúc mở cho cộng đồng',
    description: 'Mở cửa xưởng thực hành và triển lãm cho người dân tham quan.',
    startMin: 10 * NGAY,
    durationMin: 300,
    venueName: 'Sân trung tâm',
    venueType: EVENT_VENUE_TYPE.OUTDOOR,
    capacity: 200,
    deadlineMin: 8 * NGAY,
    audience: EVENT_AUDIENCE.PUBLIC,
    published: true,
    organizerId: ORGANIZER_OTHER_ID,
    registrantIndexes: [...khoang(1, 5), 81, 82],
    extraRegistrants: [],
    session: null,
    note: 'Công khai, còn nhiều chỗ — thử đăng ký mới (cả khách ngoài trường)',
  },
  {
    id: EVENT_DEADLINE_PASSED_ID,
    code: 'SK-2026-011',
    name: 'Lớp kỹ năng thuyết trình đồ án',
    description: 'Rèn kỹ năng trình bày đồ án trước hội đồng.',
    startMin: 2 * NGAY,
    durationMin: 120,
    venueName: 'Phòng B105',
    venueType: EVENT_VENUE_TYPE.INDOOR,
    capacity: 50,
    deadlineMin: -NGAY,
    audience: EVENT_AUDIENCE.PUBLIC,
    published: true,
    organizerId: ORGANIZER_MAIN_ID,
    registrantIndexes: khoang(0, 5),
    extraRegistrants: [],
    session: null,
    note: 'Đã quá hạn đăng ký — không đăng ký thêm, không hủy được',
  },
];

export const eventSeedById = new Map(EVENT_SEEDS.map((e) => [e.id, e]));

/** Danh sach id nguoi dang ky cua mot su kien, theo dung thu tu seed. */
export const registrantIdsOf = (e: EventSeed) => [
  ...e.registrantIndexes.map(participantId),
  ...e.extraRegistrants,
];

/** Moc gio cua mot su kien seed. */
export const mocCua = (e: EventSeed) => ({
  startsAt: tuBayGio(e.startMin),
  endsAt: tuBayGio(e.startMin + e.durationMin),
  registrationDeadline: tuBayGio(e.deadlineMin),
  publishedAt: e.published ? tuBayGio(Math.min(e.startMin, e.deadlineMin) - 20 * NGAY) : null,
  createdAt: tuBayGio(Math.min(e.startMin, e.deadlineMin) - 21 * NGAY),
});
