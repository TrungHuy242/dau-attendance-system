/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-02 — Tao tai khoan (UC-02). Ho ten, email, mat khau, don vi bat buoc; so dien thoai
 * khong bat buoc (BR-04). Tai khoan tu tao la Nguoi tham gia (BR-01). Tao xong may chu dang
 * nhap luon, chuyen sang xac nhan email (MH-03), giu dich quay lai `from`.
 */
import { Alert, Button, Form, Input, Typography } from 'antd';
import { Controller, useForm, type FieldPath } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { apiErrorMessage, apiFieldErrors } from '@/shared/api/axiosClient';
import { useScopedMutation } from '@/shared/api/scopedQuery';
import { registerRequestSchema, type RegisterRequest } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { SPACE } from '@/shared/theme/tokens';
import { homePathOf } from '@/shared/utils/roles';
import { register } from '../api/authApi';
import { AuthShell } from '../components/AuthShell';
import { AUTH_LINK_LABEL as LK, REGISTER_LABEL as L } from '../constants/labels';

type O = { name: FieldPath<RegisterRequest>; label: string; placeholder?: string; extra?: string; type?: 'password' | 'email' | 'tel'; required?: boolean };

const CAC_O: O[] = [
  { name: 'fullName', label: L.fullName, placeholder: L.fullNamePlaceholder, required: true },
  { name: 'email', label: L.email, placeholder: 'ten@dau.edu.vn', extra: L.emailHint, type: 'email', required: true },
  { name: 'password', label: L.password, extra: L.passwordHint, type: 'password', required: true },
  { name: 'confirmPassword', label: L.confirmPassword, type: 'password', required: true },
  { name: 'organization', label: L.organization, placeholder: L.organizationPlaceholder, extra: L.organizationHint, required: true },
  { name: 'phone', label: `${L.phone} ${L.optional}`, extra: L.phoneHint, type: 'tel' },
];

export function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const setSession = useAuthStore((s) => s.setSession);

  const { control, handleSubmit, setError } = useForm<RegisterRequest>({
    resolver: zodResolver(registerRequestSchema),
    defaultValues: { fullName: '', email: '', password: '', confirmPassword: '', organization: '', phone: '' },
  });

  const tao = useScopedMutation({
    mutationFn: register,
    onSuccess: (data) => {
      setSession(data.user, data.accessToken);
      navigate('/verify-email', { replace: true, state: location.state });
    },
  });

  // Loi theo truong tu may chu (email da co tai khoan -> 409) gan dung o.
  useEffect(() => {
    if (!tao.error) return;
    for (const [ten, loi] of Object.entries(apiFieldErrors(tao.error))) {
      if (loi) setError(ten as FieldPath<RegisterRequest>, { type: 'server', message: loi });
    }
  }, [tao.error, setError]);

  // `onSuccess` chay khi mutation con o trang thai pending: setSession lam render lai truoc,
  // khong chan pending thi nhanh nay day ve trang chinh thay vi sang xac nhan email.
  if (user && !tao.isPending && !tao.isSuccess) return <Navigate to={homePathOf(user)} replace />;
  const loiChung = tao.error && Object.keys(apiFieldErrors(tao.error)).length === 0;

  return (
    <AuthShell title={L.title} subtitle={L.subtitle}>
      {loiChung ? <Alert type="error" showIcon message={apiErrorMessage(tao.error, L.failed)} style={{ marginBottom: SPACE.base }} /> : null}
      <Form layout="vertical" onFinish={handleSubmit((v) => tao.mutate(v))} disabled={tao.isPending}>
        {CAC_O.map((o) => (
          <Controller
            key={o.name}
            control={control}
            name={o.name}
            render={({ field, fieldState }) => (
              <Form.Item
                htmlFor={`dk-${o.name}`}
                label={o.label}
                required={o.required}
                extra={o.extra}
                validateStatus={fieldState.error ? 'error' : undefined}
                help={fieldState.error?.message}
              >
                {o.type === 'password' ? (
                  <Input.Password {...field} id={`dk-${o.name}`} autoComplete="new-password" />
                ) : (
                  <Input {...field} id={`dk-${o.name}`} type={o.type} placeholder={o.placeholder} autoComplete={o.type === 'email' ? 'email' : undefined} />
                )}
              </Form.Item>
            )}
          />
        ))}
        <Button type="primary" htmlType="submit" block size="large" loading={tao.isPending}>
          {L.submit}
        </Button>
      </Form>
      <Typography.Paragraph style={{ marginTop: SPACE.base, marginBottom: 0 }}>
        {LK.hasAccount}{' '}
        <Link to="/login" state={location.state}>
          {LK.login}
        </Link>
      </Typography.Paragraph>
    </AuthShell>
  );
}
