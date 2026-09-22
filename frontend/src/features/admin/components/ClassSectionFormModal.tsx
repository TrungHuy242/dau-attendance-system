import { useEffect } from 'react';
import { Alert, Form, Input, InputNumber, Modal } from 'antd';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { apiErrorMessage, apiFieldErrors } from '@/shared/api/axiosClient';
import {
  createClassSectionRequestSchema,
  type ClassSection,
  type CreateClassSectionRequest,
} from '@/shared/schemas';
import { FONT, PALETTE, RADIUS, SPACE } from '@/shared/theme/tokens';
import { CLASS_SECTION_ADMIN_LABEL as L } from '../constants/labels';

/**
 * `absenceThresholdPercent` co `.default(20)` trong schema, nen kieu VAO (form
 * dang go) va kieu RA (da parse) khac nhau: vao thi tuy chon, ra thi bat buoc.
 * React Hook Form lam viec voi kieu VAO; `handleSubmit` parse mot lan de tra ve
 * kieu RA cho noi goi. Ep kieu bang `as` o day se giau mat dung cho khac biet do.
 */
type FormValues = z.input<typeof createClassSectionRequestSchema>;

const MAC_DINH: FormValues = {
  code: '',
  name: '',
  credits: 3,
  totalPeriods: 45,
  absenceThresholdPercent: 20,
};

interface Props {
  open: boolean;
  /** `null` la them moi, co gia tri la sua. */
  editing: ClassSection | null;
  submitting: boolean;
  error: unknown;
  onSubmit: (values: CreateClassSectionRequest) => void;
  onCancel: () => void;
}

export function ClassSectionFormModal({
  open,
  editing,
  submitting,
  error,
  onSubmit,
  onCancel,
}: Props) {
  const { control, handleSubmit, reset, setError } = useForm<FormValues>({
    resolver: zodResolver(createClassSectionRequestSchema),
    defaultValues: MAC_DINH,
    mode: 'onSubmit',
  });

  // Nap lai gia tri moi lan mo: modal dung `destroyOnHidden` nhung form song
  // ngoai no, khong nap lai thi lan sua thu hai se hien du lieu cua lan truoc.
  useEffect(() => {
    if (!open) return;
    reset(
      editing
        ? {
            code: editing.code,
            name: editing.name,
            credits: editing.credits,
            totalPeriods: editing.totalPeriods,
            absenceThresholdPercent: editing.absenceThresholdPercent,
          }
        : MAC_DINH,
    );
  }, [open, editing, reset]);

  // Loi theo tung truong tu may chu (ma lop trung -> 409) gan dung duoi o do.
  useEffect(() => {
    if (!error) return;
    for (const [ten, loi] of Object.entries(apiFieldErrors(error))) {
      if (ten in MAC_DINH && loi) {
        setError(ten as keyof FormValues, { type: 'server', message: loi });
      }
    }
  }, [error, setError]);

  const submit = handleSubmit((values) => onSubmit(createClassSectionRequestSchema.parse(values)));
  const loiChung = error && Object.keys(apiFieldErrors(error)).length === 0;

  return (
    <Modal
      open={open}
      title={editing ? L.modalEditTitle : L.modalCreateTitle}
      okText={editing ? L.edit : L.create}
      cancelText="Hủy"
      confirmLoading={submitting}
      onOk={submit}
      onCancel={onCancel}
      destroyOnHidden
    >
      {loiChung ? (
        <Alert
          type="error"
          showIcon
          message={apiErrorMessage(error)}
          style={{ marginBottom: SPACE.base }}
        />
      ) : null}

      <Form layout="vertical" onFinish={submit}>
        <Controller
          control={control}
          name="code"
          render={({ field, fieldState }) => (
            <Form.Item
              label={L.code}
              required
              validateStatus={fieldState.error ? 'error' : undefined}
              help={fieldState.error?.message}
            >
              <Input {...field} placeholder="TTNT2026.01" style={{ fontFamily: FONT.mono }} />
            </Form.Item>
          )}
        />

        <Controller
          control={control}
          name="name"
          render={({ field, fieldState }) => (
            <Form.Item
              label={L.name}
              required
              validateStatus={fieldState.error ? 'error' : undefined}
              help={fieldState.error?.message}
            >
              <Input {...field} placeholder="Nhập môn Trí tuệ nhân tạo" />
            </Form.Item>
          )}
        />

        <Controller
          control={control}
          name="credits"
          render={({ field, fieldState }) => (
            <Form.Item
              label={L.credits}
              required
              validateStatus={fieldState.error ? 'error' : undefined}
              help={fieldState.error?.message}
            >
              <InputNumber {...field} min={1} max={20} style={{ width: '100%' }} />
            </Form.Item>
          )}
        />

        <Controller
          control={control}
          name="totalPeriods"
          render={({ field, fieldState }) => (
            <Form.Item
              label={L.totalPeriods}
              required
              validateStatus={fieldState.error ? 'error' : undefined}
              help={fieldState.error?.message}
              extra="Mẫu số của tỷ lệ vắng (BR-09)"
            >
              <InputNumber {...field} min={1} max={300} style={{ width: '100%' }} />
            </Form.Item>
          )}
        />

        <Controller
          control={control}
          name="absenceThresholdPercent"
          render={({ field, fieldState }) => (
            <Form.Item
              label={L.threshold}
              required
              validateStatus={fieldState.error ? 'error' : undefined}
              help={fieldState.error?.message}
              extra={editing ? L.thresholdReadonlyNote : L.thresholdExtra}
            >
              <InputNumber
                {...field}
                min={0}
                max={100}
                // Che do SUA: khoa o nay. Doi nguong la thao tac rieng, bat buoc
                // ly do (file 01 muc 4.1). De sua duoc o day thi nguoi dung co
                // the doi nguong ma khong phai giai trinh gi.
                disabled={editing !== null}
                // `suffix` chu khong `addonAfter`: AntD 5.29 da khai tu addonAfter
                // cua InputNumber, dung no la mot dong loi trong console.
                suffix="%"
                style={{ width: '100%' }}
              />
              {/*
                BR-09 mang nhan [XM]. Cau nay phai nam NGAY CANH o nhap, khong
                phai o cuoi trang: nguoi dat nguong can biet ngay luc go rang con
                so nay chua duoc van ban nao cua truong chot.
              */}
              {editing ? null : <div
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
              </div>}
            </Form.Item>
          )}
        />
      </Form>
    </Modal>
  );
}
