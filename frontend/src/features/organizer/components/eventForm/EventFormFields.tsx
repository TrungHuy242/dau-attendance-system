import { Checkbox, DatePicker, Flex, Form, Input, InputNumber, Radio } from 'antd';
import dayjs from 'dayjs';
import { Controller, type Control, type FieldPath } from 'react-hook-form';
import {
  EVENT_AUDIENCE_LABEL,
  EVENT_VENUE_TYPE_LABEL,
  type EventAudience,
  type EventVenueType,
} from '@/shared/constants/events';
import type { EventForm } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { EVENT_FORM_LABEL as L } from '../../constants/labels';

const DINH_DANG = 'HH:mm DD/MM/YYYY';
/** Be rong toi thieu truoc khi xuong dong — hai o ngay gio dung canh nhau tu man hinh vua tro len. */
const NGAY_MIN = 220;
const DIA_DIEM_MIN = 260;
const LOAI_MIN = 200;
const O_NGAY = `1 1 ${NGAY_MIN}px`;
const O_DIA_DIEM = `2 1 ${DIA_DIEM_MIN}px`;
const O_LOAI = `1 1 ${LOAI_MIN}px`;

const luaChon = <K extends string>(nhan: Record<K, string>) =>
  (Object.keys(nhan) as K[]).map((value) => ({ value, label: nhan[value] }));

interface Props {
  control: Control<EventForm>;
  disabled: boolean;
}

/** O ngay gio: luu chuoi ISO co mui gio (hop dong), hien Day.js. Giay ve 0. */
function ONgayGio({ control, name, label, extra, disabled }: Props & { name: FieldPath<EventForm>; label: string; extra?: string }) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Form.Item label={label} required extra={extra} validateStatus={fieldState.error ? 'error' : undefined} help={fieldState.error?.message}>
          <DatePicker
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
 * Cac o cua form su kien (MH-21). Rang buoc thoi gian lay tu `eventFormSchema` — cung
 * schema may chu dung, nen loi hien duoi dung o truoc khi gui.
 */
export function EventFormFields({ control, disabled }: Props) {
  return (
    <>
      <Controller
        control={control}
        name="name"
        render={({ field, fieldState }) => (
          <Form.Item label={L.name} required validateStatus={fieldState.error ? 'error' : undefined} help={fieldState.error?.message}>
            <Input {...field} placeholder={L.namePlaceholder} disabled={disabled} />
          </Form.Item>
        )}
      />
      <Controller
        control={control}
        name="description"
        render={({ field, fieldState }) => (
          <Form.Item label={L.description} validateStatus={fieldState.error ? 'error' : undefined} help={fieldState.error?.message}>
            <Input.TextArea {...field} autoSize={{ minRows: 2, maxRows: 6 }} disabled={disabled} />
          </Form.Item>
        )}
      />
      <Flex gap={SPACE.base} wrap>
        <div style={{ flex: O_NGAY }}>
          <ONgayGio control={control} name="startsAt" label={L.startsAt} disabled={disabled} />
        </div>
        <div style={{ flex: O_NGAY }}>
          <ONgayGio control={control} name="endsAt" label={L.endsAt} disabled={disabled} />
        </div>
      </Flex>
      <Flex gap={SPACE.base} wrap>
        <div style={{ flex: O_DIA_DIEM }}>
          <Controller
            control={control}
            name="venueName"
            render={({ field, fieldState }) => (
              <Form.Item label={L.venueName} required validateStatus={fieldState.error ? 'error' : undefined} help={fieldState.error?.message}>
                <Input {...field} placeholder={L.venuePlaceholder} disabled={disabled} />
              </Form.Item>
            )}
          />
        </div>
        <div style={{ flex: O_LOAI }}>
          <Controller
            control={control}
            name="venueType"
            render={({ field }) => (
              <Form.Item label={L.venueType} required>
                <Radio.Group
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
          <Form.Item label={L.capacity} extra={L.capacityHint} validateStatus={fieldState.error ? 'error' : undefined} help={fieldState.error?.message}>
            <Flex gap={SPACE.base} align="center" wrap>
              <InputNumber
                min={1}
                precision={0}
                value={field.value}
                disabled={disabled || field.value === null}
                onChange={(v) => field.onChange(v ?? 1)}
              />
              <Checkbox checked={field.value === null} disabled={disabled} onChange={(e) => field.onChange(e.target.checked ? null : 50)}>
                {L.unlimited}
              </Checkbox>
            </Flex>
          </Form.Item>
        )}
      />
      <ONgayGio control={control} name="registrationDeadline" label={L.registrationDeadline} extra={L.deadlineHint} disabled={disabled} />
      <Controller
        control={control}
        name="audience"
        render={({ field }) => (
          <Form.Item label={L.audience} required extra={L.audienceHint}>
            <Radio.Group
              optionType="button"
              value={field.value}
              disabled={disabled}
              onChange={(e) => field.onChange(e.target.value as EventAudience)}
              options={luaChon(EVENT_AUDIENCE_LABEL)}
            />
          </Form.Item>
        )}
      />
    </>
  );
}
