import { useEffect, useState } from 'react';
import { Alert, Button, Checkbox, Form, Input } from 'antd';
import { SendOutlined } from '@ant-design/icons';
import { Controller, useForm, type FieldPath } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { apiErrorMessage, apiFieldErrors } from '@/shared/api/axiosClient';
import {
  EMPTY_FORM_ANSWERS,
  registrationFormSchema,
  type FormAnswers,
  type GuestRegistrationResult,
  type RegistrationForm,
  type RegistrationFormConfig,
} from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { coOThem, kiemCauTraLoi, loiBieuMau } from '@/shared/utils/registrationForm';
import { REGISTER_LINK_LABEL as L } from '../../constants/labels';
import { useGuestRegistration } from '../../hooks/usePublicEvents';
import { ExtraFields } from './ExtraFields';

type OText = 'fullName' | 'email' | 'organization' | 'phone';
type O = { name: OText; label: string; placeholder?: string; type?: 'email' | 'tel'; required?: boolean; auto?: string };

const CAC_O: O[] = [
  { name: 'fullName', label: L.fullName, placeholder: L.fullNamePlaceholder, required: true, auto: 'name' },
  { name: 'email', label: L.email, placeholder: 'ten@email.com', type: 'email', required: true, auto: 'email' },
  { name: 'organization', label: L.organization, placeholder: L.organizationPlaceholder, required: true, auto: 'organization' },
  { name: 'phone', label: L.phone, type: 'tel', auto: 'tel' },
];

const RONG: RegistrationForm = { fullName: '', email: '', organization: '', phone: '', contactConsent: false };

interface Props {
  eventId: string;
  /** Bieu mau cua su kien (docs/09 muc 4); null = chi cac o co dinh nhu truoc. */
  formConfig: RegistrationFormConfig | null;
  onDone: (result: GuestRegistrationResult) => void;
}

/**
 * Bieu mau chung (BR-04), KHONG ma email (docs/05 v0.3): gui la ghi dang ky ngay. Email cua tai khoan truong ma
 * ho ten khong khop -> may chu tra details.fullName; su kien noi bo voi email ngoai -> details.email; gan dung o.
 * Sau cac o co dinh la cac o THEM theo mau truong (docs/09): kiem ngay o trinh duyet, may chu kiem lai (BR-83).
 */
export function InfoStep({ eventId, formConfig, onDone }: Props) {
  const gui = useGuestRegistration(eventId);
  const { control, handleSubmit, setError } = useForm<RegistrationForm>({
    resolver: zodResolver(registrationFormSchema),
    defaultValues: RONG,
  });
  const coThem = coOThem(formConfig);
  const [traLoi, setTraLoi] = useState<FormAnswers>(EMPTY_FORM_ANSWERS);
  const [loiThem, setLoiThem] = useState<Record<string, string>>({});

  // Loi theo truong tu may chu: o co dinh gan vao form; o them (field.* / question.*) gan vao ExtraFields.
  useEffect(() => {
    if (!gui.error) return;
    const loi = apiFieldErrors(gui.error);
    for (const [ten, msg] of Object.entries(loi)) {
      if (msg && ten in RONG) setError(ten as FieldPath<RegistrationForm>, { type: 'server', message: msg });
    }
  }, [gui.error, setError]);

  // Loi o them: kiem tai trinh duyet luc bam Gui; khong co thi lay loi may chu (suy ra luc render, khong chep vao state).
  const loiHien = Object.keys(loiThem).length > 0 ? loiThem : gui.error ? loiBieuMau(apiFieldErrors(gui.error)) : {};
  const loiChung = gui.error && Object.keys(apiFieldErrors(gui.error)).length === 0;

  const nop = (v: RegistrationForm) => {
    const loi = coThem ? kiemCauTraLoi(formConfig, traLoi) : {};
    setLoiThem(loi);
    if (Object.keys(loi).length > 0) return;
    gui.mutate(coThem ? { ...v, formAnswers: traLoi } : v, { onSuccess: onDone });
  };

  return (
    <>
      {loiChung ? <Alert type="error" showIcon message={apiErrorMessage(gui.error)} style={{ marginBottom: SPACE.base }} /> : null}
      <Form layout="vertical" disabled={gui.isPending} onFinish={handleSubmit(nop)}>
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
        {coThem && formConfig ? (
          <ExtraFields cfg={formConfig} value={traLoi} onChange={setTraLoi} errors={loiHien} disabled={gui.isPending} />
        ) : null}
        <Controller
          control={control}
          name="contactConsent"
          render={({ field }) => (
            <Form.Item style={{ marginBottom: SPACE.base }}>
              <Checkbox id="dkl-contactConsent" checked={field.value} onChange={(e) => field.onChange(e.target.checked)}>
                {L.contactConsent}
              </Checkbox>
            </Form.Item>
          )}
        />
        {Object.keys(loiHien).length > 0 ? <Alert type="error" showIcon message={L.formError} style={{ marginBottom: SPACE.base }} /> : null}
        <Button type="primary" htmlType="submit" block size="large" icon={<SendOutlined />} loading={gui.isPending}>
          {L.submit}
        </Button>
      </Form>
    </>
  );
}
