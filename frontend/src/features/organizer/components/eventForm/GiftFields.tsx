import { Checkbox, Flex, Form, InputNumber, Typography } from 'antd';
import { Controller, useWatch, type Control, type UseFormSetValue } from 'react-hook-form';
import { EVENT_CAPACITY_MAX } from '@/shared/constants/events';
import type { EventForm } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { EVENT_FORM_LABEL as L } from '../../constants/labels';

const SO_QUA_WIDTH = 240;

interface GiftFieldsProps {
  control: Control<EventForm>;
  disabled: boolean;
  setValue?: UseFormSetValue<EventForm>;
}

/**
 * Các ô cấu hình quà tặng sự kiện (MH-21).
 * Tách riêng từ EventFormFields để giữ component dưới 250 dòng.
 * Ô số lượng chỉ hiện khi bật "Có quà tặng", để trống là không giới hạn.
 */
export function GiftFields({ control, disabled, setValue }: GiftFieldsProps) {
  const hasGifts = useWatch({ control, name: 'hasGifts' });

  return (
    <Flex vertical gap={SPACE.xs}>
      <Controller
        control={control}
        name="hasGifts"
        render={({ field }) => (
          <Form.Item style={{ marginBottom: hasGifts ? SPACE.sm : SPACE.base }}>
            <Checkbox
              id="sk-hasGifts"
              checked={field.value}
              disabled={disabled}
              onChange={(e) => {
                const checked = e.target.checked;
                field.onChange(checked);
                if (!checked && setValue) {
                  setValue('giftQuantity', null);
                }
              }}
            >
              {L.hasGifts}
            </Checkbox>
          </Form.Item>
        )}
      />

      {hasGifts ? (
        <Controller
          control={control}
          name="giftQuantity"
          render={({ field, fieldState }) => (
            <Form.Item
              htmlFor="sk-giftQuantity"
              label={L.giftQuantity}
              extra={<Typography.Text type="secondary">{L.giftQuantityHint}</Typography.Text>}
              validateStatus={fieldState.error ? 'error' : undefined}
              help={fieldState.error?.message}
              style={{ marginBottom: SPACE.base }}
            >
              <InputNumber
                id="sk-giftQuantity"
                min={1}
                max={EVENT_CAPACITY_MAX}
                precision={0}
                placeholder={L.giftQuantityPlaceholder}
                suffix={L.giftQuantityUnit}
                value={typeof field.value === 'number' && Number.isFinite(field.value) ? field.value : null}
                disabled={disabled}
                onChange={(v) => field.onChange(typeof v === 'number' ? v : null)}
                onBlur={field.onBlur}
                style={{ width: SO_QUA_WIDTH }}
              />
            </Form.Item>
          )}
        />
      ) : null}
    </Flex>
  );
}
