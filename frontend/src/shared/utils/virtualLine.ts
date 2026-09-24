/**
 * Hinh hoc VACH AO cua S-30 (UC-20, file 02 muc 3.2). HAM THUAN, dung CHUNG cho man
 * hinh va mock — cung mot dinh nghia "vach hop le" o hai phia, nhu CENTER_ZONE cua S-23.
 *
 * Toa do chuan hoa 0..1 theo khung hinh, goc tren-trai, y huong XUONG (nhu anh).
 * "ABOVE" = phia co y NHO hon vach (phia tren khi nhin anh).
 */
import { INSIDE_SIDE, type InsideSide } from '@/shared/constants/presence';

export interface Point {
  x: number;
  y: number;
}

export type Line = readonly [Point, Point];

/**
 * Vach ngan hon 15% canh khung thi mot buoc chan qua cua cung du cat ngang no hai
 * lan do rung track — ENTER/EXIT nhieu. Gia tri khoi diem, chinh lai sau PoC-03.
 */
export const MIN_LINE_LENGTH = 0.15;

/** Buoc di chuyen dau mut bang phim mui ten; giu Shift thi buoc lon. */
export const HANDLE_STEP = 0.01;
export const HANDLE_STEP_LARGE = 0.05;

export const LINE_ERROR = {
  TOO_SHORT: 'TOO_SHORT',
  /**
   * Hop dong luu `insideSide` la ABOVE/BELOW. Vach doc hon 45 do thi "tren/duoi"
   * khong con nghia — hai phia cua no la TRAI/PHAI. Chan o day thay vi luu mot cau
   * hinh ma may chu khong phan xu duoc. (Bao cao 25/09/2026: de xuat doi hop dong.)
   */
  TOO_STEEP: 'TOO_STEEP',
} as const;

export type LineError = (typeof LINE_ERROR)[keyof typeof LINE_ERROR];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Luu 3 chu so thap phan — du min cho khung 1920px (0.001 ~ 2px), khong luu so rac. */
export const round3 = (v: number) => Math.round(v * 1000) / 1000;

export function lineLength([a, b]: Line): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** null = hop le. */
export function validateLine(line: Line): LineError | null {
  const [a, b] = line;
  if (lineLength(line) < MIN_LINE_LENGTH) return LINE_ERROR.TOO_SHORT;
  if (Math.abs(b.y - a.y) > Math.abs(b.x - a.x)) return LINE_ERROR.TOO_STEEP;
  return null;
}

/**
 * Dau cua diem so voi vach: < 0 la phia TREN, > 0 la phia DUOI, 0 la nam tren vach.
 * Chi co nghia khi vach hop le (khong doc hon 45 do).
 */
function side([a, b]: Line, p: Point): number {
  // Tich co huong, chuan hoa theo chieu trai -> phai de "tren" luon am.
  const [l, r] = a.x <= b.x ? [a, b] : [b, a];
  return (r.x - l.x) * (p.y - l.y) - (r.y - l.y) * (p.x - l.x);
}

export function sideOf(line: Line, p: Point): InsideSide {
  return side(line, p) < 0 ? INSIDE_SIDE.ABOVE : INSIDE_SIDE.BELOW;
}

/**
 * Vung "trong phong" trong khung — da giac cat tu hinh vuong don vi bang nua mat
 * phang (Sutherland-Hodgman mot canh cat). De to nhe vung do tren trinh ve.
 */
export function insideRegion(line: Line, inside: InsideSide): Point[] {
  const giu = (p: Point) => (inside === INSIDE_SIDE.ABOVE ? side(line, p) <= 0 : side(line, p) >= 0);
  const khung: Point[] = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  const ra: Point[] = [];
  for (let i = 0; i < khung.length; i += 1) {
    const p = khung[i]!;
    const q = khung[(i + 1) % khung.length]!;
    const sp = side(line, p);
    const sq = side(line, q);
    if (giu(p)) ra.push(p);
    // Canh pq cat vach: them giao diem.
    if (giu(p) !== giu(q) && sp !== sq) {
      const t = sp / (sp - sq);
      ra.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    }
  }
  return ra;
}

/**
 * Mui ten "vao phong": goc o trung diem vach, huong vuong goc, chi vao phia trong.
 * Tra ve vecto don vi — noi ve tu nhan do dai.
 */
export function enterDirection(line: Line, inside: InsideSide): { origin: Point; dir: Point } {
  const [a, b] = line;
  const origin = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const dai = lineLength(line) || 1;
  let dir = { x: -(b.y - a.y) / dai, y: (b.x - a.x) / dai };
  const muonAm = inside === INSIDE_SIDE.ABOVE;
  if (dir.y < 0 !== muonAm) dir = { x: -dir.x, y: -dir.y };
  return { origin, dir };
}

/** Toa do con tro -> toa do chuan hoa, kep trong khung. */
export function toNormalized(clientX: number, clientY: number, rect: { left: number; top: number; width: number; height: number }): Point {
  return {
    x: round3(clamp01((clientX - rect.left) / rect.width)),
    y: round3(clamp01((clientY - rect.top) / rect.height)),
  };
}

const PHIM: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/** Phim mui ten -> vi tri moi cua dau mut; phim khac -> null. Khong ai bi bat buoc dung chuot. */
export function moveByKey(p: Point, key: string, large = false): Point | null {
  const d = PHIM[key];
  if (!d) return null;
  const buoc = large ? HANDLE_STEP_LARGE : HANDLE_STEP;
  return { x: round3(clamp01(p.x + d.x * buoc)), y: round3(clamp01(p.y + d.y * buoc)) };
}

/** Cau hinh mac dinh khi phong chua co: vach ngang giua khung, trong phong o phia duoi. */
export const DEFAULT_LINE: Line = [
  { x: 0.2, y: 0.5 },
  { x: 0.8, y: 0.5 },
];
