import { useEffect } from 'react';
import { Form, Input, Modal } from 'antd';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { revokeGiftSchema, type RevokeGiftInput } from '@/shared/schemas';
import { GIFTS_TAB_LABEL as L } from '../../constants/labels';

interface RevokeGiftModalProps {
  open: boolean;
  participantName: string;
  confirmLoading?: boolean;
  onCancel: () => void;
  onSubmit: (values: RevokeGiftInput) => void;
}

export function RevokeGiftModal({
  open,
  participantName,
  confirmLoading,
  onCancel,
  onSubmit,
}: RevokeGiftModalProps) {
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RevokeGiftInput>({
    resolver: zodResolver(revokeGiftSchema),
    defaultValues: { reason: '' },
  });

  useEffect(() => {
    if (open) {
      reset({ reason: '' });
    }
  }, [open, reset]);

  return (
    <Modal
      open={open}
      title={`${L.revokeModalTitle} · ${participantName}`}
      okText={L.revokeConfirm}
      cancelText={L.revokeCancel}
      confirmLoading={confirmLoading}
      onCancel={onCancel}
      onOk={() => void handleSubmit(onSubmit)()}
      destroyOnHidden
    >
      <Form layout="vertical">
        <Form.Item
          htmlFor="qua-reason"
          label={L.revokeReasonLabel}
          required
          validateStatus={errors.reason ? 'error' : ''}
          help={errors.reason?.message}
        >
          <Controller
            name="reason"
            control={control}
            render={({ field }) => (
              <Input.TextArea id="qua-reason" {...field} rows={3} placeholder={L.revokeReasonPlaceholder} />
            )}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
