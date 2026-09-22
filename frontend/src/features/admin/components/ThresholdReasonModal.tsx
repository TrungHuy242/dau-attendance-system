import { useState } from 'react';
import { Form, InputNumber } from 'antd';
import { ReasonModal, type ReasonFormValues } from '@/shared/components/ReasonModal';
import type { ClassSection } from '@/shared/schemas';
import { PALETTE, RADIUS, SPACE } from '@/shared/theme/tokens';
import { CLASS_SECTION_ADMIN_LABEL as L } from '../constants/labels';

interface Props {
  /** `null` la dong. */
  target: ClassSection | null;
  submitting: boolean;
  onSubmit: (percent: number, reason: string) => void;
  onCancel: () => void;
}

/**
 * Doi nguong vang la thao tac RIENG, tach khoi form sua lop.
 *
 * Ly do khong gop chung: nguong vang tinh tren TONG tiet vang da tich luy, nen
 * ha nguong giua hoc ky lam mot loat sinh vien dang "an toan" bong thanh "vuot
 * nguong" cho tat ca cac buoi DA qua. Doi tao tinh chat khac han voi sua ten lop
 * hay so tin chi, nen no mang nhan 📝 va di qua `ReasonModal` — cung mot cua voi
 * moi thao tac bat buoc ly do khac (file 01 muc 4.1, sua 22/09/2026).
 */
export function ThresholdReasonModal({ target, submitting, onSubmit, onCancel }: Props) {
  /**
   * Khoi tao tu lop dang mo. Noi goi truyen `key={target?.id}` nen doi lop la
   * component duoc mount lai — khong can effect dong bo, va khong mang nguong
   * cua lop vua xem sang lop moi.
   */
  const [percent, setPercent] = useState<number>(target?.absenceThresholdPercent ?? 20);

  const khongDoi = target !== null && percent === target.absenceThresholdPercent;

  return (
    <ReasonModal
      open={target !== null}
      title={`${L.thresholdModalTitle}${target ? ` — ${target.code}` : ''}`}
      hint={L.thresholdModalHint}
      okText={L.save}
      confirmLoading={submitting}
      onSubmit={(values: ReasonFormValues) => onSubmit(percent, values.reason)}
      onCancel={onCancel}
      extra={
        <Form.Item
          label={L.threshold}
          required
          validateStatus={khongDoi ? 'warning' : undefined}
          help={khongDoi ? L.thresholdUnchanged : undefined}
          extra={
            <div
              style={{
                marginTop: SPACE.xs,
                padding: `${SPACE.xs}px ${SPACE.sm}px`,
                border: `1px dashed ${PALETTE.warningBorder}`,
                background: PALETTE.warningBg,
                color: PALETTE.warning,
                borderRadius: RADIUS.sm,
              }}
            >
              {L.thresholdHint}
            </div>
          }
        >
          <InputNumber
            value={percent}
            onChange={(v) => setPercent(v ?? 0)}
            min={0}
            max={100}
            suffix="%"
            style={{ width: '100%' }}
          />
        </Form.Item>
      }
    />
  );
}
