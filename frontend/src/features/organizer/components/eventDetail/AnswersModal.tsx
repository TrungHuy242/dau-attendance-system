import { Descriptions, Modal, Typography } from 'antd';
import { FIELD_MODE, STANDARD_FIELD_LABEL, STANDARD_FIELD_ORDER } from '@/shared/constants/registrationForm';
import type { RegistrationFormConfig, RegistrationRow } from '@/shared/schemas';
import { EVENT_DETAIL_LABEL as L } from '../../constants/labels';

/** Be ngang hop: cau hoi dai xuong dong, khong cuon ngang. */
const RONG_HOP = 560;

interface Props {
  row: RegistrationRow | null;
  cfg: RegistrationFormConfig | null;
  onClose: () => void;
}

const gach = <Typography.Text type="secondary">—</Typography.Text>;

/**
 * Cau tra loi bieu mau cua MOT nguoi dang ky (docs/09 muc 4). Chi Truong ban / Nhom Moi khach mo duoc — Nhom
 * Check-in nhan `formAnswers = null` tu may chu (BR-84). Hien theo NHAN hien tai cua bieu mau; cau da an van hien
 * neu nguoi nay da tra loi (khong mat du lieu cu, BR-81).
 */
export function AnswersModal({ row, cfg, onClose }: Props) {
  const a = row?.formAnswers ?? null;
  const items = [
    ...STANDARD_FIELD_ORDER.filter((k) => (cfg?.fields[k] ?? FIELD_MODE.OFF) !== FIELD_MODE.OFF || a?.fields[k]).map((k) => ({
      key: `f-${k}`,
      label: STANDARD_FIELD_LABEL[k],
      children: a?.fields[k] || gach,
    })),
    ...(cfg?.questions ?? [])
      .filter((q) => !q.hidden || a?.answers[q.id] !== undefined)
      .map((q) => {
        const v = a?.answers[q.id];
        return {
          key: `q-${q.id}`,
          label: q.hidden ? `${q.label} (${L.answersHidden})` : q.label,
          children: Array.isArray(v) ? v.join('; ') || gach : v || gach,
        };
      }),
  ];

  return (
    <Modal open={row !== null} title={row ? L.answersTitle(row.fullName) : ''} onCancel={onClose} footer={null} width={RONG_HOP} destroyOnHidden>
      {items.length === 0 ? <Typography.Text type="secondary">{L.answersEmpty}</Typography.Text> : <Descriptions column={1} size="small" bordered items={items} />}
    </Modal>
  );
}
