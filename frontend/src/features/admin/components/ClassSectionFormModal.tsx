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
import { FONT, SPACE } from '@/shared/theme/tokens';
import { CLASS_SECTION_ADMIN_LABEL as L } from '../constants/labels';

type FormValues = z.input<typeof createClassSectionRequestSchema>;

const MAC_DINH: FormValues = {
  code: '',
  name: '',
  credits: 3,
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

      </Form>
    </Modal>
  );
}
