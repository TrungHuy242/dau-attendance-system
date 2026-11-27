import { useState } from 'react';
import { Checkbox, Flex, Form, Input, Radio, Select } from 'antd';
import {
  FACULTIES,
  FIELD_MODE,
  FORM_LIMIT,
  STANDARD_FIELD_LABEL,
  STANDARD_FIELD_ORDER,
  type StandardField,
} from '@/shared/constants/registrationForm';
import type { FormAnswers, FormQuestion, RegistrationFormConfig } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { REGISTER_LINK_LABEL as L } from '../../constants/labels';

interface Props {
  cfg: RegistrationFormConfig;
  value: FormAnswers;
  onChange: (v: FormAnswers) => void;
  /** Loi theo khoa `field.<o>` / `question.<id>` — tu kiem phia trinh duyet hoac tu may chu. */
  errors: Record<string, string>;
  /** O khoa khong sua (vd. MSSV lay tu tai khoan da dang nhap, BR-82). */
  locked?: Partial<Record<StandardField, boolean>>;
  disabled?: boolean;
}

/** Nhan "Muc khac:" giu tren MOT dong, khong bi o nhap ben canh ep xuong dong (ra soat ban deploy 27/11). */
const NHAN_KHAC = { flexShrink: 0, whiteSpace: 'nowrap' } as const;
/** O nhap "Muc khac" lay phan con lai cua hang; minWidth 0 de co lai duoc tren man hep thay vi tran ngang. */
const O_KHAC = { flex: 1, minWidth: 0 } as const;

/** Mot cau chon mot / chon nhieu, co "Muc khac" (cho nhap chu) neu nguoi tao bat. */
function CauLuaChon({ q, value, onChange, disabled }: { q: FormQuestion; value: string | string[] | undefined; onChange: (v: string | string[]) => void; disabled?: boolean }) {
  const nhieu = q.type === 'MULTI';
  const ds = nhieu ? (Array.isArray(value) ? value : []) : [];
  const mot = !nhieu && typeof value === 'string' ? value : '';
  const khacHienTai = nhieu ? (ds.find((x) => !q.options.includes(x)) ?? '') : !q.options.includes(mot) ? mot : '';
  // "Muc khac" dang chon ma chua go chu: giu trong state cua o, khong gui chuoi rong len.
  const [bat, setBat] = useState(khacHienTai !== '');
  const khac = bat || khacHienTai !== '';

  if (nhieu) {
    const chonSan = ds.filter((x) => q.options.includes(x));
    const dat = (chon: string[], chuKhac: string, coKhac: boolean) => onChange(coKhac && chuKhac.trim() ? [...chon, chuKhac] : chon);
    return (
      <Flex vertical gap={SPACE.xs}>
        <Checkbox.Group disabled={disabled} value={chonSan} onChange={(v) => dat(v as string[], khacHienTai, khac)}>
          <Flex vertical gap={SPACE.xs}>
            {q.options.map((o) => (
              <Checkbox key={o} value={o}>
                {o}
              </Checkbox>
            ))}
          </Flex>
        </Checkbox.Group>
        {q.allowOther ? (
          <Flex gap={SPACE.sm} align="center">
            <Checkbox style={NHAN_KHAC} disabled={disabled} checked={khac} onChange={(e) => { setBat(e.target.checked); dat(chonSan, khacHienTai, e.target.checked); }}>
              {L.other}
            </Checkbox>
            <Input style={O_KHAC} disabled={disabled || !khac} value={khacHienTai} maxLength={FORM_LIMIT.shortAnswer} onChange={(e) => dat(chonSan, e.target.value, true)} />
          </Flex>
        ) : null}
      </Flex>
    );
  }

  return (
    <Radio.Group
      disabled={disabled}
      value={khac ? '__khac__' : mot || undefined}
      onChange={(e) => {
        const v = e.target.value as string;
        setBat(v === '__khac__');
        onChange(v === '__khac__' ? '' : v);
      }}
    >
      <Flex vertical gap={SPACE.xs}>
        {q.options.map((o) => (
          <Radio key={o} value={o}>
            {o}
          </Radio>
        ))}
        {q.allowOther ? (
          <Flex gap={SPACE.sm} align="center">
            <Radio style={NHAN_KHAC} value="__khac__">{L.other}</Radio>
            <Input style={O_KHAC} disabled={disabled || !khac} value={khacHienTai} maxLength={FORM_LIMIT.shortAnswer} onChange={(e) => onChange(e.target.value)} />
          </Flex>
        ) : null}
      </Flex>
    </Radio.Group>
  );
}

/**
 * Cac o THEM cua bieu mau dang ky (docs/09 muc 4): o chuan dang bat + cau hoi rieng khong an. Dung chung cho
 * bieu mau khach (MH-08) va nguoi da dang nhap. Loi gan dung o theo khoa giong may chu.
 */
export function ExtraFields({ cfg, value, onChange, errors, locked = {}, disabled }: Props) {
  const datO = (k: StandardField, v: string) => onChange({ ...value, fields: { ...value.fields, [k]: v } });
  const datCau = (id: string, v: string | string[]) => onChange({ ...value, answers: { ...value.answers, [id]: v } });

  return (
    <>
      {STANDARD_FIELD_ORDER.filter((k) => (cfg.fields[k] ?? FIELD_MODE.OFF) !== FIELD_MODE.OFF).map((k) => (
        <Form.Item
          key={k}
          htmlFor={`bm-${k}`}
          label={STANDARD_FIELD_LABEL[k]}
          required={cfg.fields[k] === FIELD_MODE.REQUIRED}
          validateStatus={errors[`field.${k}`] ? 'error' : undefined}
          help={errors[`field.${k}`]}
        >
          {k === 'faculty' ? (
            <Select
              id={`bm-${k}`}
              size="large"
              allowClear
              disabled={disabled}
              value={value.fields[k] || undefined}
              placeholder={L.facultyPlaceholder}
              onChange={(v?: string) => datO(k, v ?? '')}
              options={FACULTIES.map((f) => ({ value: f, label: f }))}
            />
          ) : (
            <Input
              id={`bm-${k}`}
              size="large"
              disabled={disabled || locked[k]}
              value={value.fields[k] ?? ''}
              maxLength={FORM_LIMIT.shortAnswer}
              onChange={(e) => datO(k, e.target.value)}
            />
          )}
        </Form.Item>
      ))}
      {cfg.questions
        .filter((q) => !q.hidden)
        .map((q) => (
          <Form.Item
            key={q.id}
            htmlFor={`bm-${q.id}`}
            label={q.label}
            required={q.required}
            validateStatus={errors[`question.${q.id}`] ? 'error' : undefined}
            help={errors[`question.${q.id}`]}
          >
            {q.type === 'SHORT' ? (
              <Input id={`bm-${q.id}`} size="large" disabled={disabled} maxLength={FORM_LIMIT.shortAnswer} value={(value.answers[q.id] as string) ?? ''} onChange={(e) => datCau(q.id, e.target.value)} />
            ) : q.type === 'PARAGRAPH' ? (
              <Input.TextArea id={`bm-${q.id}`} disabled={disabled} autoSize={{ minRows: 2, maxRows: 6 }} maxLength={FORM_LIMIT.paragraphAnswer} value={(value.answers[q.id] as string) ?? ''} onChange={(e) => datCau(q.id, e.target.value)} />
            ) : (
              <CauLuaChon q={q} disabled={disabled} value={value.answers[q.id]} onChange={(v) => datCau(q.id, v)} />
            )}
          </Form.Item>
        ))}
    </>
  );
}
