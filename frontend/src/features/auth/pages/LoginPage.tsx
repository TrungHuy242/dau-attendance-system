import { Suspense, lazy } from 'react';
import { Alert, Button, Card, Flex, Form, Input, Layout, Typography } from 'antd';
import { LockOutlined, MailOutlined } from '@ant-design/icons';
import { useScopedMutation } from '@/shared/api/scopedQuery';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Navigate, useNavigate } from 'react-router-dom';
import { apiErrorMessage, axiosClient } from '@/shared/api/axiosClient';
import { HOME_PATH } from '@/shared/constants/roles';
import { authResponseSchema, loginRequestSchema, type LoginRequest } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { BrandMark } from '@/shared/components/BrandMark';
import { APP_NAME } from '@/shared/constants/brand';
import { HEADER_HEIGHT } from '@/shared/theme/antdTheme';
import { FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';

/**
 * Khoi tai khoan mau CHI ton tai o moi truong dev. `import.meta.env.DEV` la hang so
 * luc build nen o ban production nhanh nay la code chet, keo theo ca `@/mocks/data`
 * bi loai bo — giong cach lam voi bo chuyen kich ban trong `providers.tsx`.
 */
/** Be ngang khung dang nhap. Nam ngoai thang SPACE vi day la kich thuoc bo cuc. */
const CARD_WIDTH = 420;

const DevAccountHint = import.meta.env.DEV
  ? lazy(() =>
      import('@/features/auth/components/DevAccountHint').then((m) => ({
        default: m.DevAccountHint,
      })),
    )
  : null;

export function LoginPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);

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
      // Parse bang chinh schema hop dong: server tra sai hinh thi hong o day,
      // khong phai hong o mot man hinh nao do sau nay.
      return authResponseSchema.parse(res.data);
    },
    onSuccess: (data) => {
      setSession(data.user, data.accessToken);
      navigate(HOME_PATH[data.user.role], { replace: true });
    },
  });

  // Da dang nhap ma quay lai /login thi di thang ve khu vuc cua vai tro.
  if (user) return <Navigate to={HOME_PATH[user.role]} replace />;

  const onSubmit = handleSubmit((values) => login.mutate(values));

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {/*
        Dai header xanh DAU toan chieu rong, logo ben trai — giong trang dang nhap cua
        cong truong (design.md muc 2.0). KHONG dung anh chup sinh vien that lam nen.
      */}
      <Flex
        align="center"
        style={{ background: PALETTE.dauBlue, height: HEADER_HEIGHT, paddingInline: SPACE.lg }}
      >
        <BrandMark />
      </Flex>
      <Flex align="center" justify="center" style={{ flex: 1, padding: SPACE.base }}>
        <Card style={{ width: CARD_WIDTH }}>
          <Typography.Title level={3} style={{ marginTop: 0, marginBottom: SPACE.xs }}>
            Đăng nhập
          </Typography.Title>
          <Typography.Paragraph type="secondary" style={{ marginBottom: SPACE.lg }}>
            {APP_NAME}
          </Typography.Paragraph>

          {notice && !login.isError && (
            <Alert
              type="success"
              showIcon
              message={notice}
              style={{ marginBottom: SPACE.base }}
            />
          )}

          {login.isError && (
            <Alert
              type="error"
              showIcon
              message={apiErrorMessage(login.error, 'Đăng nhập không thành công.')}
              style={{ marginBottom: SPACE.base }}
            />
          )}

          <Form layout="vertical" onFinish={onSubmit} disabled={login.isPending}>
            <Controller
              control={control}
              name="email"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Email"
                  validateStatus={fieldState.error ? 'error' : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    size="large"
                    autoFocus
                    autoComplete="username"
                    prefix={<MailOutlined />}
                    placeholder="ten@dau.edu.vn"
                  />
                </Form.Item>
              )}
            />

            <Controller
              control={control}
              name="password"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Mật khẩu"
                  validateStatus={fieldState.error ? 'error' : undefined}
                  help={fieldState.error?.message}
                >
                  <Input.Password
                    {...field}
                    size="large"
                    autoComplete="current-password"
                    prefix={<LockOutlined />}
                    placeholder="Nhập mật khẩu"
                  />
                </Form.Item>
              )}
            />

            <Button
              type="primary"
              htmlType="submit"
              block
              size="large"
              loading={login.isPending}
              disabled={formState.isSubmitting}
            >
              Đăng nhập
            </Button>
          </Form>

          <Typography.Paragraph
            type="secondary"
            style={{ marginTop: SPACE.base, marginBottom: 0, fontSize: FONT_SIZE.xs }}
          >
            Quên mật khẩu? Liên hệ quản trị viên của khoa để được cấp lại.
          </Typography.Paragraph>

          {DevAccountHint ? (
            <Suspense fallback={null}>
              <DevAccountHint
                onPick={(email) => {
                  setValue('email', email, { shouldValidate: false });
                }}
              />
            </Suspense>
          ) : null}
        </Card>
      </Flex>
    </Layout>
  );
}
