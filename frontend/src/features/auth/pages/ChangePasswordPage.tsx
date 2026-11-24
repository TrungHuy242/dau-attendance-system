/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 */
import { Alert, Button, Card, Flex, Form, Input, Typography } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { apiErrorMessage, apiFieldErrors } from '@/shared/api/axiosClient';
import { useScopedMutation } from '@/shared/api/scopedQuery';
import { PageHeader } from '@/shared/components/PageHeader';
import { homePathOf } from '@/shared/utils/roles';
import { changePasswordRequestSchema, type ChangePasswordRequest } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { changePassword } from '../api/authApi';
import { SetPasswordForm } from '../components/SetPasswordForm';
import { CHANGE_PASSWORD_LABEL as L, LOGIN_LABEL } from '../constants/labels';

const GIA_TRI_RONG: ChangePasswordRequest = {
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
};

/** Ba o nhap, khai mot lan de khong lap ba khoi JSX gan giong nhau. */
const CAC_O = [
  { name: 'currentPassword', label: L.currentPassword, autoComplete: 'current-password' },
  { name: 'newPassword', label: L.newPassword, autoComplete: 'new-password' },
  { name: 'confirmPassword', label: L.confirmPassword, autoComplete: 'new-password' },
] as const;

export function ChangePasswordPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const setNotice = useAuthStore((s) => s.setNotice);

  const { control, handleSubmit, setError } = useForm<ChangePasswordRequest>({
    resolver: zodResolver(changePasswordRequestSchema),
    defaultValues: GIA_TRI_RONG,
    mode: 'onSubmit',
  });

  const doiMatKhau = useScopedMutation<void, unknown, ChangePasswordRequest>({
    mutationFn: changePassword,

    onError: (error) => {
      /**
       * Loi theo tung truong (422 kem `details`) duoc gan DUNG duoi o sai, khong
       * gom thanh mot thong bao chung chung o dau trang: nguoi dung phai thay
       * ngay o nao hong chu khong phai doc roi tu do tim.
       */
      const theoTruong = apiFieldErrors(error);
      for (const [ten, loi] of Object.entries(theoTruong)) {
        if (ten in GIA_TRI_RONG && loi) {
          setError(ten as keyof ChangePasswordRequest, { type: 'server', message: loi });
        }
      }
    },

    onSuccess: () => {
      /**
       * Doi mat khau lam moi token cu mat hieu luc (token_version).
       * Giu nguoi dung o lai bang mot phien da chet chi de ho gap 401 o thao tac
       * tiep theo, nen dua thang ve trang dang nhap.
       *
       * Loi nhan di qua store chu khong qua `location.state`: `logout()`
       * lam guard `RequireAuth` tu dieu huong ve /login kem `state` cua rieng no,
       * de mat loi nhan minh gui. Da gap dung loi do khi chup man hinh.
       *
       * Moc don cache theo `user.id` (SEC-01) tu chay khi `user` ve null.
       */
      setNotice(LOGIN_LABEL.passwordChanged);
      logout();
      navigate('/login', { replace: true });
    },
  });

  const onSubmit = handleSubmit((values) => doiMatKhau.mutate(values));

  // Tai khoan tao qua link / QR chua co mat khau: khong co "mat khau hien tai" de hoi -> dat lan dau (BR-40).
  if (user && !user.hasPassword) return <SetPasswordForm />;

  return (
    <>
      <PageHeader title={L.pageTitle} />

      <Card style={{ maxWidth: 480 }}>
        {/*
          Tai khoan dung mat khau tam thi bi chan moi man hinh khac. Phai noi ro
          vi sao, neu khong nguoi dung bam menu ma khong di duoc dau va tuong
          he thong hong.
        */}
        {user?.mustChangePassword ? (
          <Alert
            type="info"
            showIcon
            message={L.forcedTitle}
            description={L.forcedHint}
            style={{ marginBottom: SPACE.base }}
          />
        ) : null}

        <Alert
          type="warning"
          showIcon
          message={L.warnRelogin}
          style={{ marginBottom: SPACE.base }}
        />

        {/* Loi khong gan duoc vao o nao (mat mang, 500) thi moi hien o day. */}
        {doiMatKhau.isError && Object.keys(apiFieldErrors(doiMatKhau.error)).length === 0 && (
          <Alert
            type="error"
            showIcon
            message={apiErrorMessage(doiMatKhau.error, L.failed)}
            style={{ marginBottom: SPACE.base }}
          />
        )}

        <Form layout="vertical" onFinish={onSubmit} disabled={doiMatKhau.isPending}>
          {CAC_O.map((o) => (
            <Controller
              key={o.name}
              control={control}
              name={o.name}
              render={({ field, fieldState }) => (
                <Form.Item
                  htmlFor={`mk-${o.name}`}
                  label={o.label}
                  validateStatus={fieldState.error ? 'error' : undefined}
                  help={fieldState.error?.message}
                >
                  <Input.Password
                    id={`mk-${o.name}`}
                    {...field}
                    size="large"
                    autoComplete={o.autoComplete}
                    prefix={<LockOutlined />}
                  />
                </Form.Item>
              )}
            />
          ))}

          <Flex gap={SPACE.sm}>
            <Button type="primary" htmlType="submit" size="large" loading={doiMatKhau.isPending}>
              {L.submit}
            </Button>
            {/* Dang bi ep doi thi khong co duong "Huy" — bam cung bi day ve day. */}
            {user?.mustChangePassword ? null : (
              <Button
                size="large"
                onClick={() => navigate(user ? homePathOf(user) : '/login')}
              >
                {L.cancel}
              </Button>
            )}
          </Flex>
        </Form>

        <Typography.Paragraph
          type="secondary"
          style={{ marginTop: SPACE.base, marginBottom: 0, fontSize: FONT_SIZE.xs }}
        >
          {user?.email}
        </Typography.Paragraph>
      </Card>
    </>
  );
}
