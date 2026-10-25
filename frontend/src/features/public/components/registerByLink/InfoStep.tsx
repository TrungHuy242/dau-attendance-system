import { useEffect } from 'react';
import { Alert, Button, Form, Input } from 'antd';
import { SendOutlined } from '@ant-design/icons';
import { Controller, useForm, type FieldPath } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { apiErrorMessage, apiFieldErrors } from '@/shared/api/axiosClient';
import { registrationFormSchema, type RegistrationForm, type RegistrationRequestCreated } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { REGISTER_LINK_LABEL as L } from '../../constants/labels';
import { useCreateRegistrationRequest } from '../../hooks/usePublicEvents';

type O = { name: FieldPath<RegistrationForm>; label: string; placeholder?: string; type?: 'email' | 'tel'; required?: boolean; auto?: string };

const CAC_O: O[] = [
  { name: 'fullName', label: L.fullName, placeholder: L.fullNamePlaceholder, required: true, auto: 'name' },
  { name: 'email', label: L.email, placeholder: 'ten@dau.edu.vn', type: 'email', required: true, auto: 'email' },
  { name: 'organization', label: L.organization, placeholder: L.organizationPlaceholder, required: true, auto: 'organization' },
  { name: 'phone', label: L.phone, type: 'tel', auto: 'tel' },
];

const RONG: RegistrationForm = { fullName: '', email: '', organization: '', phone: '' };

interface Props {
  eventId: string;
  /** Giu lai noi dung da go khi nguoi dung bam "Sua thong tin" o buoc nhap ma. */
  initial?: RegistrationForm;
  onSent: (created: RegistrationRequestCreated, values: RegistrationForm) => void;
}

/** Buoc 1 — bieu mau co dinh (BR-04). Gui xong may chu chi phat ma, CHUA ghi dang ky (BR-38). */
export function InfoStep({ eventId, initial, onSent }: Props) {
  const gui = useCreateRegistrationRequest(eventId);
  const { control, handleSubmit, setError } = useForm<RegistrationForm>({
    resolver: zodResolver(registrationFormSchema),
    defaultValues: initial ?? RONG,
  });

  // Loi theo truong tu may chu (vd. email ngoai ten mien o su kien noi bo) gan dung o.
  useEffect(() => {
    if (!gui.error) return;
    for (const [ten, loi] of Object.entries(apiFieldErrors(gui.error))) {
      if (loi && ten in RONG) setError(ten as FieldPath<RegistrationForm>, { type: 'server', message: loi });
    }
  }, [gui.error, setError]);

  const loiChung = gui.error && Object.keys(apiFieldErrors(gui.error)).length === 0;

  return (
    <>
      {loiChung ? <Alert type="error" showIcon message={apiErrorMessage(gui.error)} style={{ marginBottom: SPACE.base }} /> : null}
      <Form
        layout="vertical"
        disabled={gui.isPending}
        onFinish={handleSubmit((v) => gui.mutate(v, { onSuccess: (created) => onSent(created, v) }))}
      >
        {CAC_O.map((o) => (
          <Controller
            key={o.name}
            control={control}
            name={o.name}
            render={({ field, fieldState }) => (
              <Form.Item
                htmlFor={`dkl-${o.name}`}
                label={o.label}
                required={o.required}
                validateStatus={fieldState.error ? 'error' : undefined}
                help={fieldState.error?.message}
              >
                <Input {...field} id={`dkl-${o.name}`} type={o.type} placeholder={o.placeholder} autoComplete={o.auto} size="large" />
              </Form.Item>
            )}
          />
        ))}
        <Button type="primary" htmlType="submit" block size="large" icon={<SendOutlined />} loading={gui.isPending}>
          {L.submit}
        </Button>
      </Form>
    </>
  );
}
