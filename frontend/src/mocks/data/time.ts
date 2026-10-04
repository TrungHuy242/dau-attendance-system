/** Moi moc thoi gian trong seed deu o mui gio Viet Nam. STEP5 muc 3: ISO 8601 co mui gio. */
export const TZ_OFFSET = '+07:00';

const TZ_MS = 7 * 60 * 60 * 1000;

/** Cong them phut vao mot moc ISO, giu nguyen dinh dang `...+07:00`. */
export function addMinutes(iso: string, minutes: number): string {
  const shifted = new Date(Date.parse(iso) + minutes * 60_000 + TZ_MS);
  const p = (n: number) => String(n).padStart(2, '0');
  return (
    `${shifted.getUTCFullYear()}-${p(shifted.getUTCMonth() + 1)}-${p(shifted.getUTCDate())}` +
    `T${p(shifted.getUTCHours())}:${p(shifted.getUTCMinutes())}:${p(shifted.getUTCSeconds())}` +
    TZ_OFFSET
  );
}

export const minutesBetween = (fromIso: string, toIso: string) =>
  Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 60_000);

/**
 * Bam tat dinh tu chuoi ra so 0..1. Dung thay Math.random de seed on dinh
 * qua moi lan tai trang — khong co thi moi lan F5 lai ra du lieu khac.
 */
export function hashUnit(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

/** So nguyen tat dinh trong [min, max]. */
export const hashInt = (key: string, min: number, max: number) =>
  min + Math.floor(hashUnit(key) * (max - min + 1));

/** Moc ISO `...+07:00` tu mili giay. */
export const vnIso = (ms: number) => addMinutes(new Date(ms).toISOString(), 0);

/**
 * Moc "bay gio" cua seed, lam tron xuong 5 phut. Su kien sap toi / dang dien ra tinh
 * TUONG DOI moc nay de luc nao mo demo cung dung trang thai (dang dien ra, sap toi...).
 * Ngay co dinh thi qua mot tuan la moi su kien thanh "Da ket thuc".
 */
export const SEED_NOW = Math.floor(Date.now() / 300_000) * 300_000;

/** Moc cach SEED_NOW `phut` phut. */
export const tuBayGio = (phut: number) => vnIso(SEED_NOW + phut * 60_000);

export const NGAY = 24 * 60;
