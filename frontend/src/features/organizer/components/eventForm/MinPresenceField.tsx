import { Form, InputNumber } from 'antd';
import { Controller, type Control } from 'react-hook-form';
import type { EventForm } from '@/shared/schemas';
import { EVENT_FORM_LABEL as L } from '../../constants/labels';

/** Be rong o so phan tram. */
const O_SO = 200;

/**
 * Nguong "du thoi luong" (docs/09 BR-66): chi la NHAN tren bao cao, khong tu doi Co mat -> Vang. De trong = khong xet.
 * Gui lai moi lan sua su kien de khong bi xoa (PATCH gui ca `values`).
 */
export function MinPresenceField({ control, disabled }: { control: Control<EventForm>; disabled: boolean }) {
  return (
    <Controller
      control={control}
      name="minPresencePercent"
      render={({ field, fieldState }) => (
        <Form.Item
          htmlFor="sk-minPresence"
          label={L.minPresence}
          extra={L.minPresenceHint}
          validateStatus={fieldState.error ? 'error' : undefined}
          help={fieldState.error?.message}
        >
          <InputNumber
            id="sk-minPresence"
            min={1}
            max={100}
            precision={0}
            suffix="%"
            placeholder={L.minPresencePlaceholder}
            disabled={disabled}
            value={field.value}
            onChange={(v) => field.onChange(v ?? null)}
            style={{ width: O_SO }}
          />
        </Form.Item>
      )}
    />
  );
}
