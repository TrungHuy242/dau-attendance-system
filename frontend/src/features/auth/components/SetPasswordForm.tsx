import { Alert, App, Button, Card, Form, Input } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { apiErrorMessage, apiFieldErrors } from '@/shared/api/axiosClient';
import { useScopedMutation } from '@/shared/api/scopedQuery';
import { PageHeader } from '@/shared/components/PageHeader';
import { setPasswordRequestSchema, type SetPasswordRequest } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { SPACE } from '@/shared/theme/tokens';
import { homePathOf } from '@/shared/utils/roles';
import { setPassword } from '../api/authApi';
import { SET_PASSWORD_LABEL as L } from '../constants/labels';

/** Cung be rong voi the Doi mat khau (MH-04). */
const THE_WIDTH = 480;
const RONG: SetPasswordRequest = { newPassword: '', confirmPassword: '' };
const CAC_O = [
  { name: 'newPassword', label: L.newPassword },
  { name: 'confirmPassword', label: L.confirmPassword },
] as const;

/**
 * MH-04 cho tai khoan tao qua link / QR (BR-40): CHUA tung co mat khau nen khong hoi mat khau cu.
 * Dat xong phien van giu (may chu khong tang phien ban token), chi cap nhat `hasPassword` trong store.
 */
export function SetPasswordForm() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const accessToken = useAuthStore((s) => s.accessToken);
  const setSession = useAuthStore((s) => s.setSession);
  const { control, handleSubmit, setError } = useForm<SetPasswordRequest>({
    resolver: zodResolver(setPasswordRequestSchema),
    defaultValues: RONG,
  });

  const dat = useScopedMutation({
    mutationFn: setPassword,
    onSuccess: (user) => {
      if (accessToken) setSession(user, accessToken);
      message.success(L.done);
      navigate(homePathOf(user), { replace: true });
    },
    onError: (error) => {
      for (const [ten, loi] of Object.entries(apiFieldErrors(error))) {
        if (loi && ten in RONG) setError(ten as keyof SetPasswordRequest, { type: 'server', message: loi });
      }
    },
  });

  return (
    <>
      <PageHeader title={L.pageTitle} />
      <Card style={{ maxWidth: THE_WIDTH }}>
        {dat.isError && Object.keys(apiFieldErrors(dat.error)).length === 0 ? (
          <Alert type="error" showIcon message={apiErrorMessage(dat.error, L.failed)} style={{ marginBottom: SPACE.base }} />
        ) : null}
        <Form layout="vertical" onFinish={handleSubmit((v) => dat.mutate(v))} disabled={dat.isPending}>
          {CAC_O.map((o) => (
            <Controller
              key={o.name}
              control={control}
              name={o.name}
              render={({ field, fieldState }) => (
                <Form.Item
                  htmlFor={`dmk-${o.name}`}
                  label={o.label}
                  validateStatus={fieldState.error ? 'error' : undefined}
                  help={fieldState.error?.message}
                >
                  <Input.Password {...field} id={`dmk-${o.name}`} size="large" autoComplete="new-password" prefix={<LockOutlined />} />
                </Form.Item>
              )}
            />
          ))}
          <Button type="primary" htmlType="submit" block size="large" loading={dat.isPending}>
            {L.submit}
          </Button>
        </Form>
      </Card>
    </>
  );
}
