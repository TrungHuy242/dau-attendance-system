import { Alert, Button, Card, Flex, Layout, Space, Typography } from 'antd';
import { useNavigate } from 'react-router-dom';
import { HOME_PATH, ROLE, ROLE_LABEL } from '@/shared/constants/roles';
import type { Role } from '@/shared/constants/roles';
import { useAuthStore } from '@/shared/stores/authStore';
import type { CurrentUser } from '@/shared/types/user';

/** TODO (bước 6): xóa toàn bộ phần đăng nhập giả lập, thay bằng form email + mật khẩu gọi mock API. */
const MOCK_USERS: Record<Role, CurrentUser> = {
  ADMIN: { id: 'u-admin-01', fullName: 'Nguyễn Văn Quản', role: ROLE.ADMIN },
  LECTURER: { id: 'u-lecturer-01', fullName: 'Trần Thị Giảng', role: ROLE.LECTURER },
  STUDENT: {
    id: 'u-student-01',
    fullName: 'Lê Minh Sinh',
    role: ROLE.STUDENT,
    studentCode: '2100000001',
  },
};

const ROLES: Role[] = [ROLE.ADMIN, ROLE.LECTURER, ROLE.STUDENT];

export function LoginPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);

  const handleLogin = (role: Role) => {
    setSession(MOCK_USERS[role], `mock-access-token-${role.toLowerCase()}`);
    navigate(HOME_PATH[role], { replace: true });
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Flex align="center" justify="center" style={{ minHeight: '100vh', padding: 16 }}>
        <Card style={{ width: 420 }}>
          <Typography.Title level={3} style={{ marginTop: 0 }}>
            Điểm danh DAU
          </Typography.Title>
          <Typography.Paragraph type="secondary">
            Hệ thống điểm danh bằng nhận diện khuôn mặt
          </Typography.Paragraph>

          <Alert
            type="warning"
            showIcon
            message="Đăng nhập giả lập"
            description="Phần này chỉ dùng khi phát triển, sẽ thay bằng form đăng nhập thật ở bước 6."
            style={{ marginBottom: 16 }}
          />

          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            {ROLES.map((role) => (
              <Button key={role} type="primary" block size="large" onClick={() => handleLogin(role)}>
                Vào với vai trò {ROLE_LABEL[role]}
              </Button>
            ))}
          </Space>
        </Card>
      </Flex>
    </Layout>
  );
}
