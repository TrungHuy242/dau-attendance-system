/**
 * Am thanh ket qua nhan dien o man check-in MH-23.
 * Sinh bang Web Audio API (oscillator): khong tep am thanh, khong thu vien.
 *
 * Ly do co am thanh: nguoi tham gia dung cach man hinh va khong phai luc nao cung nhin dung
 * cho. Tieng "ting" / tieng tram cho biet ket qua ma khong can nhin.
 */

export type ToneKind = 'success' | 'failure';

/** "ting" cao va ngan cho ACCEPTED; tieng tram ngan cho NOT_REGISTERED, LIVENESS_FAILED. */
const TONE: Record<ToneKind, { hz: number; ms: number; type: OscillatorType }> = {
  success: { hz: 1320, ms: 140, type: 'sine' },
  failure: { hz: 220, ms: 220, type: 'triangle' },
};

let ctx: AudioContext | null = null;

/**
 * Trinh duyet chi cho phat am thanh sau mot thao tac cua nguoi dung. AudioContext
 * tao luc chua co thao tac se o trang thai `suspended`; `resume()` o lan phat dau.
 * Nguoi quan ly luon bam it nhat mot nut truoc khi nhan dien chay, nen thuc te khong mat tieng.
 */
export function playTone(kind: ToneKind): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const t = TONE[kind];
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = t.type;
    osc.frequency.value = t.hz;
    // Tat dan thay vi cat ngang — cat ngang nghe thanh tieng "tach".
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t.ms / 1000);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + t.ms / 1000);
  } catch {
    // Khong co Web Audio (trinh duyet cu, moi truong test): im lang, khong lam hong gi.
  }
}

const KHOA_AM_THANH = 'dau.s23.sound';

/** Bat/tat am thanh luu localStorage — quy uoc giao dien, KHONG phai du lieu (muc 9). Mac dinh BAT. */
export function readSoundEnabled(): boolean {
  try {
    return localStorage.getItem(KHOA_AM_THANH) !== 'off';
  } catch {
    return true;
  }
}

export function writeSoundEnabled(on: boolean): void {
  try {
    localStorage.setItem(KHOA_AM_THANH, on ? 'on' : 'off');
  } catch {
    /* che do rieng tu: khong luu duoc thi thoi */
  }
}
