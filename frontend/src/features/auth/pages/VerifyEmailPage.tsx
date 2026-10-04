/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-03 — Xac nhan email (UC-03). Mock: ma gia, o moi truong dev hien trong cong cu dev.
 * Can xac nhan truoc khi gui khuon mat (BR-03) va de dang ky su kien noi bo (BR-06).
 * Xac nhan xong quay lai dich `from` (vd. su kien dang xem), khong co thi ve trang chinh.
 */
import { Alert, App, Button, Flex, Form, Input, Result, Typography } from 'antd';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiErrorMessage, apiFieldErrors } from '@/shared/api/axiosClient';
import { useScopedMutation } from '@/shared/api/scopedQuery';
import { VERIFY_CODE_LENGTH, verifyEmailRequestSchema, type VerifyEmailRequest } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { FONT, FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { duongQuayLai } from '@/shared/utils/quayLai';
import { homePathOf } from '@/shared/utils/roles';
import { sendVerifyCode, verifyEmail } from '../api/authApi';
import { AuthShell } from '../components/AuthShell';
import { VERIFY_LABEL as L } from '../constants/labels';

const O_MA_WIDTH = 200;

export function VerifyEmailPage() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const dich = duongQuayLai(location.state) ?? (user ? homePathOf(user) : '/events');

  const { control, handleSubmit } = useForm<VerifyEmailRequest>({
    resolver: zodResolver(verifyEmailRequestSchema),
    defaultValues: { code: '' },
  });

  const xacNhan = useScopedMutation({
    mutationFn: (v: VerifyEmailRequest) => verifyEmail(v.code),
    onSuccess: (u) => {
      // Cung token, chi cap nhat ho so: cache gan theo user.id nen khong bi don.
      const token = useAuthStore.getState().accessToken;
      if (token) useAuthStore.getState().setSession(u, token);
    },
  });
  const guiLai = useScopedMutation({ mutationFn: sendVerifyCode, onSuccess: () => message.success(L.resent) });

  if (!user) return null;
  if (user.emailVerified) {
    return (
      <AuthShell title={L.title}>
        <Result
          status="success"
          title={L.doneTitle}
          subTitle={L.doneDesc}
          extra={
            <Button type="primary" onClick={() => navigate(dich, { replace: true })}>
              {L.continue}
            </Button>
          }
        />
      </AuthShell>
    );
  }

  const loiO = apiFieldErrors(xacNhan.error).code;
  return (
    <AuthShell title={L.title} subtitle={L.sent(user.email)}>
      <Typography.Paragraph type="secondary">{L.why}</Typography.Paragraph>
      {import.meta.env.DEV ? <Alert type="info" showIcon message={L.devHint} style={{ marginBottom: SPACE.base }} /> : null}
      {xacNhan.error && !loiO ? <Alert type="error" showIcon message={apiErrorMessage(xacNhan.error, L.failed)} style={{ marginBottom: SPACE.base }} /> : null}
      <Form layout="vertical" onFinish={handleSubmit((v) => xacNhan.mutate(v))} disabled={xacNhan.isPending}>
        <Controller
          control={control}
          name="code"
          render={({ field, fieldState }) => (
            <Form.Item
              htmlFor="ma-xac-nhan"
              label={L.code}
              validateStatus={fieldState.error || loiO ? 'error' : undefined}
              help={fieldState.error?.message ?? loiO}
            >
              <Input
                {...field}
                id="ma-xac-nhan"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={VERIFY_CODE_LENGTH}
                style={{ width: O_MA_WIDTH, fontFamily: FONT.mono, fontSize: FONT_SIZE.lg, letterSpacing: SPACE.xs }}
              />
            </Form.Item>
          )}
        />
        <Flex gap={SPACE.sm} wrap>
          <Button type="primary" htmlType="submit" loading={xacNhan.isPending}>
            {L.submit}
          </Button>
          <Button onClick={() => guiLai.mutate()} loading={guiLai.isPending}>
            {L.resend}
          </Button>
          <Button type="link" onClick={() => navigate(dich, { replace: true })}>
            {L.later}
          </Button>
        </Flex>
      </Form>
    </AuthShell>
  );
}
