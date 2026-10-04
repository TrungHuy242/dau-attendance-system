/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-01 — Dang nhap. Dang nhap xong quay lai DUNG trang dang xem truoc do (vd. bam "Dang ky"
 * o chi tiet su kien khi chua dang nhap), khong co thi ve khu vuc cua vai tro.
 */
import { Suspense, lazy } from 'react';
import { Alert, Button, Form, Input, Typography } from 'antd';
import { LockOutlined, MailOutlined } from '@ant-design/icons';
import { useScopedMutation } from '@/shared/api/scopedQuery';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { apiErrorMessage, axiosClient } from '@/shared/api/axiosClient';
import { homePathOf } from '@/shared/utils/roles';
import { authResponseSchema, loginRequestSchema, type LoginRequest } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { APP_NAME } from '@/shared/constants/brand';
import { FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { AuthShell } from '../components/AuthShell';
import { AUTH_LINK_LABEL as LK, LOGIN_LABEL as L } from '../constants/labels';
import { duongQuayLai } from '@/shared/utils/quayLai';

/**
 * Khoi tai khoan mau CHI ton tai o moi truong dev. `import.meta.env.DEV` la hang so
 * luc build nen o ban production nhanh nay la code chet, keo theo ca `@/mocks/data`.
 */
const DevAccountHint = import.meta.env.DEV
  ? lazy(() => import('@/features/auth/components/DevAccountHint').then((m) => ({ default: m.DevAccountHint })))
  : null;

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const quayLai = duongQuayLai(location.state);

  /** Dat tu `ChangePasswordPage` khi doi mat khau xong va bi buoc dang nhap lai. */
  const notice = useAuthStore((s) => s.notice);
  const setSession = useAuthStore((s) => s.setSession);

  const { control, handleSubmit, setValue, formState } = useForm<LoginRequest>({
    resolver: zodResolver(loginRequestSchema),
    defaultValues: { email: '', password: '' },
    mode: 'onSubmit',
  });

  const login = useScopedMutation({
    mutationFn: async (values: LoginRequest) => {
      const res = await axiosClient.post('/auth/login', values);
      // Parse bang chinh schema hop dong: server tra sai hinh thi hong o day.
      return authResponseSchema.parse(res.data);
    },
    onSuccess: (data) => {
      setSession(data.user, data.accessToken);
      navigate(quayLai ?? homePathOf(data.user), { replace: true });
    },
  });

  // Da dang nhap ma quay lai /login thi di thang toi dich.
  if (user) return <Navigate to={quayLai ?? homePathOf(user)} replace />;

  const onSubmit = handleSubmit((values) => login.mutate(values));

  return (
    <AuthShell title={L.submit} subtitle={APP_NAME}>
      {notice && !login.isError ? <Alert type="success" showIcon message={notice} style={{ marginBottom: SPACE.base }} /> : null}
      {login.isError ? (
        <Alert type="error" showIcon message={apiErrorMessage(login.error, L.failed)} style={{ marginBottom: SPACE.base }} />
      ) : null}

      <Form layout="vertical" onFinish={onSubmit} disabled={login.isPending}>
        <Controller
          control={control}
          name="email"
          render={({ field, fieldState }) => (
            <Form.Item htmlFor="dn-email" label={L.email} validateStatus={fieldState.error ? 'error' : undefined} help={fieldState.error?.message}>
              <Input {...field} id="dn-email" size="large" autoFocus autoComplete="username" prefix={<MailOutlined />} placeholder={L.emailPlaceholder} />
            </Form.Item>
          )}
        />
        <Controller
          control={control}
          name="password"
          render={({ field, fieldState }) => (
            <Form.Item htmlFor="dn-matkhau" label={L.password} validateStatus={fieldState.error ? 'error' : undefined} help={fieldState.error?.message}>
              <Input.Password {...field} id="dn-matkhau" size="large" autoComplete="current-password" prefix={<LockOutlined />} placeholder={L.passwordPlaceholder} />
            </Form.Item>
          )}
        />
        <Button type="primary" htmlType="submit" block size="large" loading={login.isPending} disabled={formState.isSubmitting}>
          {L.submit}
        </Button>
      </Form>

      <Typography.Paragraph style={{ marginTop: SPACE.base, marginBottom: 0 }}>
        {LK.noAccount}{' '}
        {/* Giu `from` qua trang tao tai khoan: tao xong van quay lai dung su kien dang xem. */}
        <Link to="/register" state={location.state}>
          {LK.register}
        </Link>
      </Typography.Paragraph>
      <Typography.Paragraph type="secondary" style={{ marginTop: SPACE.xs, marginBottom: 0, fontSize: FONT_SIZE.xs }}>
        {L.forgot}
      </Typography.Paragraph>

      {DevAccountHint ? (
        <Suspense fallback={null}>
          <DevAccountHint onPick={(email) => setValue('email', email, { shouldValidate: false })} />
        </Suspense>
      ) : null}
    </AuthShell>
  );
}
