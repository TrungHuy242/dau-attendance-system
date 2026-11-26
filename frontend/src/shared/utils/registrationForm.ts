import { FACULTIES, FIELD_MODE, FORM_LIMIT, STANDARD_FIELD_ORDER } from '@/shared/constants/registrationForm';
import type { FormAnswers, RegistrationFormConfig } from '@/shared/schemas/registrationForm';

/**
 * Kiem cau tra loi PHIA TRINH DUYET (docs/09 BR-83) — CUNG luat voi may chu `kiem_cau_tra_loi`, de nguoi dien
 * thay loi ngay duoi o. May chu van kiem lai; khoa loi giong may chu: `field.<o>` / `question.<id>`.
 */
export const MSG_BAT_BUOC = 'Câu này bắt buộc';
export const MSG_KHONG_HOP_LE = 'Lựa chọn không hợp lệ';

export function kiemCauTraLoi(cfg: RegistrationFormConfig | null | undefined, a: FormAnswers): Record<string, string> {
  const loi: Record<string, string> = {};
  if (!cfg) return loi;
  for (const k of STANDARD_FIELD_ORDER) {
    const mode = cfg.fields[k] ?? FIELD_MODE.OFF;
    if (mode === FIELD_MODE.OFF) continue;
    const v = (a.fields[k] ?? '').trim();
    if (!v) {
      if (mode === FIELD_MODE.REQUIRED) loi[`field.${k}`] = MSG_BAT_BUOC;
    } else if (v.length > FORM_LIMIT.shortAnswer) loi[`field.${k}`] = `Tối đa ${FORM_LIMIT.shortAnswer} ký tự`;
    else if (k === 'faculty' && !(FACULTIES as readonly string[]).includes(v)) loi[`field.${k}`] = MSG_KHONG_HOP_LE;
  }
  for (const q of cfg.questions) {
    if (q.hidden) continue;
    const khoa = `question.${q.id}`;
    const tho = a.answers[q.id];
    if (q.type === 'MULTI') {
      const ds = (Array.isArray(tho) ? tho : tho ? [tho] : []).map((x) => x.trim()).filter(Boolean);
      if (ds.length === 0) {
        if (q.required) loi[khoa] = MSG_BAT_BUOC;
        continue;
      }
      const ngoai = ds.filter((x) => !q.options.includes(x));
      if (ngoai.length > (q.allowOther ? 1 : 0)) loi[khoa] = MSG_KHONG_HOP_LE;
      continue;
    }
    const v = (Array.isArray(tho) ? '' : (tho ?? '')).trim();
    if (!v) {
      if (q.required) loi[khoa] = MSG_BAT_BUOC;
      continue;
    }
    const toiDa = q.type === 'PARAGRAPH' ? FORM_LIMIT.paragraphAnswer : FORM_LIMIT.shortAnswer;
    if (v.length > toiDa) loi[khoa] = `Tối đa ${toiDa} ký tự`;
    else if (q.type === 'SINGLE' && !q.options.includes(v) && !q.allowOther) loi[khoa] = MSG_KHONG_HOP_LE;
  }
  return loi;
}

/** Bieu mau co o nao ngoai cac o co dinh khong — da dang nhap ma co thi phai hien bieu mau, khong mot nut. */
export function coOThem(cfg: RegistrationFormConfig | null | undefined): boolean {
  if (!cfg) return false;
  return Object.values(cfg.fields).some((m) => m && m !== FIELD_MODE.OFF) || cfg.questions.some((q) => !q.hidden);
}

/** Loi theo truong tu may chu (`apiFieldErrors`) -> chi giu cac khoa cua bieu mau them. */
export function loiBieuMau(loi: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(loi).filter(([k]) => k.startsWith('field.') || k.startsWith('question.')));
}

/** Sinh id cau hoi on dinh, khong trung (phia nguoi tao su kien). */
export function idCauHoiMoi(daCo: readonly string[]): string {
  let i = daCo.length + 1;
  while (daCo.includes(`q${i}`)) i += 1;
  return `q${i}`;
}
