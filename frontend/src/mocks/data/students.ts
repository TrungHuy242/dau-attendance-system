import type { Student } from '@/shared/schemas';

/**
 * Pool sinh vien dung chung cho moi lop. TEN VA MSSV LA GIA HOAN TOAN.
 *
 * !!! POOL PHAI >= SI SO LOP LON NHAT (88) !!!
 * STEP5 muc 7 ban dau ghi 60, nhung mot lop khong the chua cung mot SV hai lan,
 * nen 60 < 88 la bat kha thi. Doi len 95: lop 88 dung 88/95 SV, tong 203 suat
 * chia cho 95 SV la trung binh 2,1 lop moi SV — dung thuc te vi mot SV hoc nhieu hoc phan.
 */
export const STUDENT_POOL_SIZE = 95;

/**
 * Ten sinh vien gia. Chon co chu dich de phu cac dau tieng Viet KHO:
 *   ệ ộ ợ ự ỹ ẩ ẫ ắ ằ ặ ế ề ể ễ ướ ượ ỉ ĩ Đ
 * Seed data dong thoi la du lieu thu font — bang du lieu that se lo ngay
 * neu font thieu glyph to hop, thu ma man hinh styleguide khong bat duoc.
 * (Rieng `ẵ` khong xuat hien tu nhien trong ten nguoi; da phu o STACKED_LINE
 * cua trang /dev/styleguide.)
 */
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

/** `st-001` .. `st-095` */
export const studentId = (index: number) => `st-${String(index + 1).padStart(3, '0')}`;

/** MSSV gia: 2100000001 .. 2100000095 */
export const studentCode = (index: number) => `21${String(index + 1).padStart(8, '0')}`;

export const students: Student[] = FULL_NAMES.map((fullName, i) => ({
  id: studentId(i),
  studentCode: studentCode(i),
  fullName,
  email: `sv.${studentCode(i)}@dau.edu.vn`,
}));

export const studentById = new Map(students.map((s) => [s.id, s]));
