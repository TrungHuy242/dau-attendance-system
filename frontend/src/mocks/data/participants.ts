/**
 * Pool nguoi tham gia. TEN, MSSV, EMAIL DEU LA GIA (CLAUDE.md muc 9).
 *
 * 95 nguoi: 80 sinh vien DAU (co MSSV, email @dau.edu.vn) va 15 khach ngoai truong
 * (khong MSSV, email ten mien `.test` — ten mien khong co that, va don vi gia lap).
 *
 * Ten chon co chu dich de phu cac dau tieng Viet KHO:
 *   ệ ộ ợ ự ỹ ẩ ẫ ắ ằ ặ ế ề ể ễ ướ ượ ỉ ĩ Đ
 * Seed data dong thoi la du lieu thu font.
 */
export const PARTICIPANT_POOL_SIZE = 95;

/** Chi so tu day tro di la khach ngoai truong. */
export const GUEST_FROM = 80;

const FULL_NAMES: readonly string[] = [
  'Nguyễn Tuấn Kiệt',
  'Trần Thị Ngọc Ánh',
  'Đặng Hữu Phước',
  'Lê Thị Quỳnh Như',
  'Phạm Đức Mạnh',
  'Huỳnh Thị Mỹ Duyên',
  'Hoàng Minh Triết',
  'Phan Thị Kiều Oanh',
  'Vũ Quốc Cường',
  'Võ Thị Diệu Hiền',
  'Bùi Hữu Nghĩa',
  'Đỗ Thị Kim Phượng',
  'Hồ Vĩnh Khang',
  'Ngô Thị Thu Hằng',
  'Dương Chí Hướng',
  'Lý Thị Tuyết Sương',
  'Đinh Quang Hiển',
  'Mai Thị Kim Ngân',
  'Tạ Minh Khuê',
  'Trương Quỳnh Giao',
  'Nguyễn Thị Ngọc Huệ',
  'Trần Phúc Lộc',
  'Đặng Thị Lợi',
  'Lê Minh Hiểu',
  'Phạm Thị Cẩm Tú',
  'Huỳnh Văn Tự',
  'Hoàng Thị Mẫn Nhi',
  'Phan Quyết Thắng',
  'Vũ Thị Diễm Kiều',
  'Võ Hữu Đạt',
  'Bùi Thị Ánh Nguyệt',
  'Đỗ Trường Giang',
  'Hồ Thị Tường Vy',
  'Ngô Nhật Quỳnh',
  'Dương Thị Bích Ngọc',
  'Lý Thành Đạt',
  'Đinh Thị Hồng Nhung',
  'Mai Chí Bảo',
  'Tạ Thị Lệ Quyên',
  'Trương Hữu Tín',
  'Nguyễn Thị Xuân Đào',
  'Trần Đăng Khoa',
  'Đặng Thị Yến Nhi',
  'Lê Bảo Quốc',
  'Phạm Thị Ngọc Trâm',
  'Huỳnh Gia Huy',
  'Hoàng Thị Thanh Trúc',
  'Phan Văn Chỉnh',
  'Vũ Thị Kiều Trang',
  'Võ Minh Nhật',
  'Bùi Thị Phương Uyên',
  'Đỗ Hữu Lượng',
  'Hồ Thị Mỹ Lệ',
  'Ngô Đức Thịnh',
  'Dương Thị Hoài Thương',
  'Lý Văn Sự',
  'Đinh Thị Tuyết Mai',
  'Mai Quốc Việt',
  'Tạ Thị Ngọc Bích',
  'Trương Văn Hậu',
  'Nguyễn Thị Kiều Diễm',
  'Trần Hữu Thế',
  'Đặng Ngọc Tuyền',
  'Lê Thị Bảo Trân',
  'Phạm Văn Hòa',
  'Huỳnh Thị Như Ý',
  'Hoàng Trọng Nghĩa',
  'Phan Thị Mộng Thu',
  'Vũ Đình Phúc',
  'Võ Thị Kim Chi',
  'Bùi Minh Quân',
  'Đỗ Thị Thúy Kiều',
  'Hồ Anh Kiệt',
  'Ngô Thị Lan Chi',
  'Dương Văn Cẩn',
  'Lý Thị Mỹ Hạnh',
  'Đinh Hoàng Phi',
  'Mai Thị Diễm Quỳnh',
  'Tạ Đức Trọng',
  'Trương Thị Ái Vân',
  'Nguyễn Hữu Toàn',
  'Trần Thị Tố Uyên',
  'Đặng Quốc Khánh',
  'Lê Thị Mộng Cầm',
  'Phạm Nhật Tường',
  'Huỳnh Thị Bảo Ngọc',
  'Hoàng Văn Nhượng',
  'Phan Thị Hồng Đào',
  'Vũ Tuấn Anh',
  'Võ Thị Cẩm Nhung',
  'Bùi Đức Mẫn',
  'Đỗ Thị Thanh Huyền',
  'Hồ Sỹ Nguyên',
  'Ngô Thị Yến Vy',
  'Dương Thành Được',
];

const KHOA = [
  'Khoa Kiến trúc, ĐH Kiến trúc Đà Nẵng',
  'Khoa Xây dựng, ĐH Kiến trúc Đà Nẵng',
  'Khoa Công nghệ thông tin, ĐH Kiến trúc Đà Nẵng',
  'Khoa Quản lý dự án, ĐH Kiến trúc Đà Nẵng',
] as const;

/** Don vi cua khach — GIA LAP, khong phai to chuc that. */
const DON_VI_KHACH = [
  'Công ty Kiến Tạo Việt (giả lập)',
  'Văn phòng Kiến trúc An Nhiên (giả lập)',
  'Trường Cao đẳng Miền Trung Mới (giả lập)',
  'Trường THPT Hải Vân Xanh (giả lập)',
  'Sở Xây dựng Thành phố Mẫu (giả lập)',
] as const;

const pad = (n: number, w: number) => String(n).padStart(w, '0');

export const isGuest = (i: number) => i >= GUEST_FROM;

/** `u-sv-001`..`u-sv-080`, khach `u-kh-001`..`u-kh-015`. */
export const participantId = (i: number) => (isGuest(i) ? `u-kh-${pad(i - GUEST_FROM + 1, 3)}` : `u-sv-${pad(i + 1, 3)}`);

/** MSSV gia 2100000001..2100000080; khach khong co. */
export const studentCodeOf = (i: number) => (isGuest(i) ? null : `21${pad(i + 1, 8)}`);

export interface ParticipantSeed {
  index: number;
  id: string;
  fullName: string;
  email: string;
  organization: string;
  studentCode: string | null;
}

export const participantSeeds: ParticipantSeed[] = FULL_NAMES.map((fullName, i) => {
  const code = studentCodeOf(i);
  return {
    index: i,
    id: participantId(i),
    fullName,
    email: code ? `sv.${code}@dau.edu.vn` : `khach${pad(i - GUEST_FROM + 1, 2)}@truong-ngoai.test`,
    organization: isGuest(i) ? DON_VI_KHACH[(i - GUEST_FROM) % DON_VI_KHACH.length]! : KHOA[i % KHOA.length]!,
    studentCode: code,
  };
});
