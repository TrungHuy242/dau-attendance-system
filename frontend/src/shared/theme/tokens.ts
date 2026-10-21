/**
 * Token nền — nguồn chân lý là `design.md` cùng thư mục.
 * Không viết mã màu hex hay px rời trong component; lấy từ đây hoặc từ `antdTheme.ts`.
 */

/** Bảng màu gốc. Sinh từ OKLCH (xem design.md mục 2), quy đổi sang hex vì
 *  @ctrl/tinycolor của Ant Design không đọc được cú pháp oklch(). */
export const PALETTE = {
  bgContainer: '#fbfdfe',
  bgLayout: '#f3f5f8',
  bgHover: '#f0f3f6',
  bgMuted: '#ebeff3',

  border: '#dadee3',
  borderStrong: '#c3c8ce',

  textPrimary: '#192029',
  textSecondary: '#424852',
  textTertiary: '#6c727a',

  /**
   * Cobalt dieu chinh theo nhan dien DAU — 30/09/2026 (design.md muc 2.0).
   * XANH DAU do tu header cong thong tin CHINH THUC cua truong. (Lan doi
   * truoc lay do tu pixel logo la suy luan sai — do chi nam trong anh logo.)
   * Dung cho: thanh header toan chieu rong, dai header trang dang nhap.
   */
  dauBlue: '#0a5ab5',
  /** Chu va icon tren nen xanh DAU — 6.55:1 (AA). */
  onDauBlue: '#fbfdfe',

  /** MAU CHINH = xanh DAU: nut chinh, muc menu dang chon, focus ring. 6.55:1 chu trang. */
  primary: '#0a5ab5',
  /** 4.66:1 voi chu trang (AA). */
  primaryHover: '#2a74c7',
  /** 8.49:1 voi chu trang. */
  primaryActive: '#084a95',
  /** Nen muc menu dang chon, nhan "dang mo"; chu xanh DAU tren nen nay 5.76:1. */
  primaryBg: '#e7eff9',
  /** Vien trang tri (nhan "dang mo", nhan "Ban", banner thu thach MH-23) — khong mang chu. */
  primaryBorder: '#b3cbe9',

  // Xanh info Cobalt #006ddd DA BO (30/09/2026): chi cach xanh DAU dE00 = 7.8.
  // He con MOT mau xanh duy nhat — xanh DAU (design.md muc 2.0, 2.3).

  success: '#007e46',
  successBg: '#e2f6e8',
  successBorder: '#b7e0c4',

  warning: '#a96100',
  warningBg: '#ffedd9',
  warningBorder: '#f7cfa4',

  error: '#c51e21',
  errorBg: '#ffe9e5',
  errorBorder: '#ffc3bc',

  violet: '#65389f',
  violetBg: '#f1eaff',
  violetBorder: '#d8cbf4',

  slate: '#656970',
  slateBg: '#eef0f3',
  slateBorder: '#d6d9de',
} as const;

/** Chữ. Inter cho giao diện, JetBrains Mono cho MSSV / mã sự kiện / số liệu / mốc thời gian. */
export const FONT = {
  sans: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  mono: "'JetBrains Mono', 'Cascadia Mono', Consolas, 'Courier New', monospace",
} as const;

/** Thang cỡ chữ — 6 bậc, không thêm bậc mới. */
export const FONT_SIZE = {
  xs: 12,
  sm: 13,
  base: 14,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

/**
 * NGOAI LE — bac chu "man hinh cong khai", CHI man check-in MH-23 duoc dung (design.md muc 3).
 * MH-23 quay ve phia dam dong, nguoi doc dung cach 1,5-2 m; thang 6 bac o tren toi da
 * 24px khong doc duoc tu khoang cach do. oxlint chan import o moi noi khac.
 * Gia tri TAM THOI — se chot lai sau khi dung thu cach laptop 2 m.
 */
export const FONT_SIZE_PUBLIC = {
  /** Ho ten + dau tich trong banner ACCEPTED / CHALLENGE_PENDING. */
  displayLg: 48,
  /** Cau huong dan tren banner. */
  displayMd: 32,
} as const;

export const LINE_HEIGHT = {
  /** Chữ chạy */
  body: 1.5,
  /** Tiêu đề */
  heading: 1.35,
} as const;

/** Bo góc — vẽ bằng thước, không bo tròn kiểu viên thuốc. */
export const RADIUS = {
  sm: 4,
  base: 6,
  lg: 8,
} as const;

/** Khoảng cách — thang 4px. Không dùng giá trị ngoài thang. */
export const SPACE = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

/**
 * Bố cục khung ứng dụng. `menuWidth` bằng chiều rộng mặc định của `Sider` (200px): menu trái ở màn
 * rộng và `Drawer` menu ở màn hẹp rộng như nhau. Đổi số này là đổi chiều rộng vùng nội dung của MỌI
 * trang (bảng nhiều cột có thể bị đẩy tràn), nên phải chạy lại bộ e2e sau khi đổi.
 */
export const LAYOUT = {
  menuWidth: 200,
} as const;

/**
 * Nét viền. `hairline` dựng mọi bề mặt; `edge` là vạch nhấn bên trái của Alert info —
 * chỗ duy nhất được dày hơn hairline, thay cho việc tô nền cả khối bằng màu chính.
 */
export const STROKE = {
  hairline: 1,
  edge: 3,
  /** Vach xanh DAU mong o mep tren header MH-23 — thay cho ca thanh mau (design.md muc 2.0). */
  brandBar: 4,
} as const;

/**
 * Đổ bóng. Cobalt cấm dùng bóng tạo chiều sâu — chiều sâu đến từ hairline 1px.
 * Chỉ 3 giá trị, dùng đúng chỗ đã nêu trong design.md mục 4.
 */
export const SHADOW = {
  /** Mặc định cho mọi bề mặt phẳng: Card, Table, Panel */
  none: 'none',
  /** Chỉ cho phần tử nổi lên trên: Dropdown, Popover, Tooltip */
  subtle: '0 1px 2px rgba(25, 32, 41, 0.05)',
  /** Chỉ Modal và Drawer */
  overlay: '0 6px 16px rgba(25, 32, 41, 0.08)',
} as const;

/**
 * Bộ ba màu của một nhãn trạng thái: chữ/icon, nền, viền.
 * Màu không bao giờ là kênh phân biệt duy nhất — xem design.md mục 6.
 */
export interface StatusTone {
  color: string;
  bg: string;
  border: string;
}

const TONE = {
  primary: { color: PALETTE.primary, bg: PALETTE.primaryBg, border: PALETTE.primaryBorder },
  success: { color: PALETTE.success, bg: PALETTE.successBg, border: PALETTE.successBorder },
  warning: { color: PALETTE.warning, bg: PALETTE.warningBg, border: PALETTE.warningBorder },
  error: { color: PALETTE.error, bg: PALETTE.errorBg, border: PALETTE.errorBorder },
  violet: { color: PALETTE.violet, bg: PALETTE.violetBg, border: PALETTE.violetBorder },
  slate: { color: PALETTE.slate, bg: PALETTE.slateBg, border: PALETTE.slateBorder },
} as const satisfies Record<string, StatusTone>;

/**
 * Nguồn điểm danh (design.md mục 5.1, sửa 30/09/2026). "Khuôn mặt" là trường hợp
 * thường -> TRUNG TÍNH, cùng nguyên tắc với nhãn "Có mặt". Phân biệt với "Thủ công"
 * KHÔNG dựa vào màu: viền liền/đứt, icon, và dòng nguyên nhân dưới nhãn Thủ công.
 */
export const SOURCE_TONE = {
  FACE: { ...TONE.slate, borderStyle: 'solid' },
  MANUAL: { ...TONE.violet, bg: PALETTE.bgContainer, borderStyle: 'dashed' },
} as const satisfies Record<string, StatusTone & { borderStyle: 'solid' | 'dashed' }>;

/** Trạng thái hồ sơ khuôn mặt. */
export const FACE_PROFILE_TONE = {
  NOT_ENROLLED: TONE.slate,
  /** Cho xac minh giay to (BR-26, BR-36) — dai am, dung cho duoc danh rieng (CLAUDE.md muc 11). */
  PENDING_VERIFICATION: TONE.warning,
  ACTIVE: TONE.success,
  DISABLED: TONE.error,
  REPLACED: TONE.violet,
} as const satisfies Record<string, StatusTone>;

/**
 * Vong doi su kien. Ban nhap va da ket thuc la trung tinh; "Mo dang ky" va "Dang dien ra"
 * la hai trang thai can chu y — phan biet nhau bang icon va chu, khong chi bang mau.
 */
export const EVENT_STATUS_TONE = {
  DRAFT: TONE.slate,
  PUBLISHED: TONE.primary,
  ONGOING: TONE.success,
  ENDED: TONE.slate,
} as const satisfies Record<string, StatusTone>;

/**
 * Trạng thái phiên check-in.
 * `CLOSED` dùng tone trung tính: phiên đã đóng không phải lỗi, chỉ là chưa chốt.
 * Chỉ `CONFIRMED` mới là trạng thái "xong".
 */
export const SESSION_TONE = {
  // "Dang mo" dung xanh DAU (30/09/2026, bo xanh info Cobalt).
  OPEN: TONE.primary,
  CLOSED: TONE.slate,
  CONFIRMED: TONE.success,
} as const satisfies Record<string, StatusTone>;

/**
 * Trạng thái check-in của một người trong một sự kiện.
 * Trong bảng điểm danh, NGOẠI LỆ mới cần nổi bật: Có mặt là trạng thái thường —
 * tone trung tính; chỉ Vắng mang màu (dải ấm, đúng chỗ được dành riêng — CLAUDE.md
 * mục 11). Chốt 25/09/2026: 83 nhãn xanh làm 5 dòng vắng chìm mất.
 */
export const ATTENDANCE_STATUS_TONE = {
  PRESENT: TONE.slate,
  ABSENT: TONE.error,
} as const satisfies Record<string, StatusTone>;

