import { Checkbox, DatePicker, Flex, Form, Input, InputNumber, Radio } from 'antd';
import dayjs from 'dayjs';
import { Controller, type Control, type FieldPath, type UseFormSetValue } from 'react-hook-form';
import {
  EVENT_AUDIENCE_LABEL,
  EVENT_CAPACITY_MAX,
  EVENT_VENUE_TYPE_LABEL,
  type EventAudience,
  type EventVenueType,
} from '@/shared/constants/events';
import type { EventForm } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { EVENT_FORM_LABEL as L } from '../../constants/labels';
import { GiftFields } from './GiftFields';

const DINH_DANG = 'HH:mm DD/MM/YYYY';
const O_NGAY = '1 1 220px';
const O_DIA_DIEM = '2 1 260px';
const O_LOAI = '1 1 200px';
const SO_NGUOI_WIDTH = 200;

export const SO_NGUOI_CHUA_CHON = Number.NaN;

const luaChon = <K extends string>(nhan: Record<K, string>) =>
  (Object.keys(nhan) as K[]).map((value) => ({ value, label: nhan[value] }));

interface Props {
  control: Control<EventForm>;
  disabled: boolean;
  khoaBatDau?: boolean;
  setValue?: UseFormSetValue<EventForm>;
}

function ONgayGio({
  control,
  name,
  label,
  extra,
  disabled,
  id,
}: Props & { name: FieldPath<EventForm>; label: string; extra?: string; id?: string }) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Form.Item
          htmlFor={id}
          label={label}
          required
          extra={extra}
          validateStatus={fieldState.error ? 'error' : undefined}
          help={fieldState.error?.message}
        >
          <DatePicker
            id={id}
            showTime={{ format: 'HH:mm' }}
            format={DINH_DANG}
            placeholder={L.pickTime}
            disabled={disabled}
            value={typeof field.value === 'string' && field.value ? dayjs(field.value) : null}
            onChange={(d) => field.onChange(d ? d.second(0).millisecond(0).format() : '')}
            onBlur={field.onBlur}
            style={{ width: '100%' }}
          />
        </Form.Item>
      )}
    />
  );
}

/**
 * Các ô của form sự kiện (MH-21).
 */
export function EventFormFields({ control, disabled, khoaBatDau = false, setValue }: Props) {
  return (
    <>
      <Controller
        control={control}
        name="name"
        render={({ field, fieldState }) => (
          <Form.Item
            htmlFor="sk-name"
            label={L.name}
            required
            validateStatus={fieldState.error ? 'error' : undefined}
            help={fieldState.error?.message}
          >
            <Input id="sk-name" {...field} placeholder={L.namePlaceholder} disabled={disabled} />
          </Form.Item>
        )}
      />
      <Controller
        control={control}
        name="description"
        render={({ field, fieldState }) => (
          <Form.Item
            htmlFor="sk-description"
            label={L.description}
            validateStatus={fieldState.error ? 'error' : undefined}
            help={fieldState.error?.message}
          >
            <Input.TextArea
              id="sk-description"
              {...field}
              autoSize={{ minRows: 2, maxRows: 6 }}
              disabled={disabled}
            />
          </Form.Item>
        )}
      />
      <Flex gap={SPACE.base} wrap>
        <div style={{ flex: O_NGAY }}>
          <ONgayGio
            id="sk-startsAt"
            control={control}
            name="startsAt"
            label={L.startsAt}
            extra={khoaBatDau ? L.startsLockedHint : undefined}
            disabled={disabled || khoaBatDau}
          />
        </div>
        <div style={{ flex: O_NGAY }}>
          <ONgayGio
            id="sk-endsAt"
            control={control}
            name="endsAt"
            label={L.endsAt}
            disabled={disabled}
          />
        </div>
      </Flex>
      <Flex gap={SPACE.base} wrap>
        <div style={{ flex: O_DIA_DIEM }}>
          <Controller
            control={control}
            name="venueName"
            render={({ field, fieldState }) => (
              <Form.Item
                htmlFor="sk-venueName"
                label={L.venueName}
                required
                validateStatus={fieldState.error ? 'error' : undefined}
                help={fieldState.error?.message}
              >
                <Input id="sk-venueName" {...field} placeholder={L.venuePlaceholder} disabled={disabled} />
              </Form.Item>
            )}
          />
        </div>
        <div style={{ flex: O_LOAI }}>
          <Controller
            control={control}
            name="venueType"
            render={({ field }) => (
              <Form.Item htmlFor="sk-venueType" label={L.venueType} required>
                <Radio.Group
                  id="sk-venueType"
                  optionType="button"
                  value={field.value}
                  disabled={disabled}
                  onChange={(e) => field.onChange(e.target.value as EventVenueType)}
                  options={luaChon(EVENT_VENUE_TYPE_LABEL)}
                />
              </Form.Item>
            )}
          />
        </div>
      </Flex>
      <Controller
        control={control}
        name="capacity"
        render={({ field, fieldState }) => (
          <Form.Item
            htmlFor="sk-capacity"
            label={L.capacity}
            required
            validateStatus={fieldState.error ? 'error' : undefined}
            help={fieldState.error?.message}
          >
            <Flex gap={SPACE.base} align="center" wrap>
              <InputNumber
                id="sk-capacity"
                min={1}
                max={EVENT_CAPACITY_MAX}
                precision={0}
                placeholder={L.capacityPlaceholder}
                suffix={L.capacityUnit}
                value={typeof field.value === 'number' && Number.isFinite(field.value) ? field.value : null}
                disabled={disabled || field.value === null}
                onChange={(v) => field.onChange(typeof v === 'number' ? v : SO_NGUOI_CHUA_CHON)}
                onBlur={field.onBlur}
                style={{ width: SO_NGUOI_WIDTH }}
              />
              <Checkbox
                checked={field.value === null}
                disabled={disabled}
                onChange={(e) => field.onChange(e.target.checked ? null : SO_NGUOI_CHUA_CHON)}
              >
                {L.unlimited}
              </Checkbox>
            </Flex>
          </Form.Item>
        )}
      />
      <ONgayGio
        id="sk-registrationDeadline"
        control={control}
        name="registrationDeadline"
        label={L.registrationDeadline}
        disabled={disabled}
      />
      <Controller
        control={control}
        name="audience"
        render={({ field }) => (
          <Form.Item htmlFor="sk-audience" label={L.audience} required>
            <Radio.Group
              id="sk-audience"
              optionType="button"
              value={field.value}
              disabled={disabled}
              onChange={(e) => field.onChange(e.target.value as EventAudience)}
              options={luaChon(EVENT_AUDIENCE_LABEL)}
            />
          </Form.Item>
        )}
      />
      <GiftFields control={control} disabled={disabled} setValue={setValue} />
    </>
  );
}
