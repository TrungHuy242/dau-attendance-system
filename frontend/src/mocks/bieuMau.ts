import type { FormAnswers, RegistrationFormConfig, StoredFormAnswers } from '@/shared/schemas';
import { kiemCauTraLoi } from '@/shared/utils/registrationForm';
import { validationError } from './utils';

/**
 * Bieu mau dang ky trong mock (docs/09 muc 4) — khop backend `chuan_bi_cau_hinh_moi` / `kiem_cau_tra_loi` o muc
 * du cho man hinh va e2e: tang phien ban khi noi dung doi; kiem cau tra loi bang CUNG ham voi trinh duyet.
 */
export function bieuMauMoi(cu: RegistrationFormConfig | null | undefined, moi: RegistrationFormConfig | null | undefined) {
  if (!moi) return null;
  const { version: _bo, ...noiDung } = moi;
  if (!cu) return { ...noiDung, version: 1 };
  const { version, ...noiDungCu } = cu;
  return { ...noiDung, version: version + (JSON.stringify(noiDungCu) === JSON.stringify(noiDung) ? 0 : 1) };
}

/** Cau tra loi -> dang luu; sai -> Response 400 theo tung o (khoa `field.*` / `question.*`). */
export function luuCauTraLoi(
  cfg: RegistrationFormConfig | null | undefined,
  a: FormAnswers | undefined,
): { ok: true; value: StoredFormAnswers | null } | { ok: false; response: Response } {
  if (!cfg) return { ok: true, value: null };
  const traLoi = a ?? { fields: {}, answers: {} };
  const loi = kiemCauTraLoi(cfg, traLoi);
  if (Object.keys(loi).length > 0) {
    return { ok: false, response: validationError('Biểu mẫu đăng ký chưa hợp lệ. Vui lòng kiểm tra lại.', loi) };
  }
  return { ok: true, value: { version: cfg.version, fields: traLoi.fields, answers: traLoi.answers } };
}
