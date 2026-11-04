import { Checkbox, DatePicker, Flex, Form, Input, InputNumber, Radio } from 'antd';
import dayjs from 'dayjs';
import { Controller, type Control, type FieldPath } from 'react-hook-form';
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

const DINH_DANG = 'HH:mm DD/MM/YYYY';
/** Bề rộng tối thiểu trước khi xuống dòng — hai ô ngày giờ đứng cạnh nhau từ màn hình vừa trở lên. */
const NGAY_MIN = 220;
const DIA_DIEM_MIN = 260;
const LOAI_MIN = 200;
const O_NGAY = `1 1 ${NGAY_MIN}px`;
const O_DIA_DIEM = `2 1 ${DIA_DIEM_MIN}px`;
const O_LOAI = `1 1 ${LOAI_MIN}px`;
/** O so nguoi du rong de doc ro so 6 chu so kem don vi "nguoi". */
const SO_NGUOI_WIDTH = 200;

/**
 * So nguoi "chua chon" (chua nhap so, chua tick Khong gioi han). Dung NaN chu KHONG dung undefined: React Hook
 * Form gap undefined thi tra lai gia tri ban dau — su kien dang Khong gioi han (null) se khong bo tick duoc.
 * Schema bao NaN bang cung cau "Nhap so nguoi toi da hoac chon Khong gioi han".
 */
export const SO_NGUOI_CHUA_CHON = Number.NaN;

const luaChon = <K extends string>(nhan: Record<K, string>) =>
  (Object.keys(nhan) as K[]).map((value) => ({ value, label: nhan[value] }));

interface Props {
  control: Control<EventForm>;
  disabled: boolean;
  /** B10 — su kien da mo phien check-in: khoa gio bat dau (may chu cung chan, day chi la noi truoc). */
  khoaBatDau?: boolean;
}

/** Ô ngày giờ: lưu chuỗi ISO có múi giờ (hợp đồng), hiện Day.js. Giây về 0. */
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
 * Các ô của form sự kiện (MH-21). Ràng buộc thời gian lấy từ `eventFormSchema` — cùng
 * schema máy chủ dùng, nên lỗi hiện dưới đúng ô trước khi gửi.
 * Gắn nhãn htmlFor với id tương ứng (Đợt A - A4).
 */
export function EventFormFields({ control, disabled, khoaBatDau = false }: Props) {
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
          // Bat buoc chon mot trong hai: nhap so nguoi HOAC tick "Khong gioi han" — khong tick san, de nguoi tao
          // khong bo sot o nay. Gia tri: so = gioi han, null = khong gioi han, NaN = chua chon (schema bao loi).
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
          <Form.Item label={L.audience} required>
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
