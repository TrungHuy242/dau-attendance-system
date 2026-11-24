import { useEffect } from 'react';
import { Form, Input, Modal } from 'antd';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { addInvitationSchema, type AddInvitationInput, type Invitation } from '@/shared/schemas';
import { INVITATIONS_TAB_LABEL as L } from '../../constants/labels';

interface InvitationFormModalProps {
  open: boolean;
  initialData?: Invitation | null;
  confirmLoading?: boolean;
  onCancel: () => void;
  onSubmit: (values: AddInvitationInput) => void;
}

export function InvitationFormModal({
  open,
  initialData,
  confirmLoading,
  onCancel,
  onSubmit,
}: InvitationFormModalProps) {
  const isEdit = !!initialData;
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AddInvitationInput>({
    resolver: zodResolver(addInvitationSchema),
    defaultValues: {
      fullName: '',
      email: '',
      organization: '',
      note: '',
    },
  });

  useEffect(() => {
    if (open) {
      if (initialData) {
        reset({
          fullName: initialData.fullName,
          email: initialData.email ?? '',
          organization: initialData.organization,
          note: initialData.note ?? '',
        });
      } else {
        reset({
          fullName: '',
          email: '',
          organization: '',
          note: '',
        });
      }
    }
  }, [open, initialData, reset]);

  return (
    <Modal
      open={open}
      title={isEdit ? L.modalEditTitle : L.modalAddTitle}
      okText={isEdit ? L.btnSave : L.btnAdd}
      cancelText={L.btnCancel}
      confirmLoading={confirmLoading}
      onCancel={onCancel}
      onOk={() => void handleSubmit(onSubmit)()}
      destroyOnHidden
    >
      <Form layout="vertical">
        <Form.Item
          htmlFor="km-fullName"
          label={L.fieldFullName}
          required
          validateStatus={errors.fullName ? 'error' : ''}
          help={errors.fullName?.message}
        >
          <Controller
            name="fullName"
            control={control}
            render={({ field }) => (
              <Input id="km-fullName" {...field} placeholder={L.fieldFullNamePlaceholder} />
            )}
          />
        </Form.Item>

        <Form.Item
          htmlFor="km-email"
          label={L.fieldEmail}
          required
          validateStatus={errors.email ? 'error' : ''}
          help={errors.email?.message}
        >
          <Controller
            name="email"
            control={control}
            render={({ field }) => (
              <Input id="km-email" {...field} placeholder={L.fieldEmailPlaceholder} />
            )}
          />
        </Form.Item>

        <Form.Item
          htmlFor="km-organization"
          label={L.fieldOrganization}
          required
          validateStatus={errors.organization ? 'error' : ''}
          help={errors.organization?.message}
        >
          <Controller
            name="organization"
            control={control}
            render={({ field }) => (
              <Input id="km-organization" {...field} placeholder={L.fieldOrganizationPlaceholder} />
            )}
          />
        </Form.Item>

        <Form.Item
          htmlFor="km-note"
          label={L.fieldNote}
          validateStatus={errors.note ? 'error' : ''}
          help={errors.note?.message}
        >
          <Controller
            name="note"
            control={control}
            render={({ field }) => (
              <Input.TextArea id="km-note" {...field} rows={3} placeholder={L.fieldNotePlaceholder} />
            )}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
