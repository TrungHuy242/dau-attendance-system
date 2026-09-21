import { Layout, Menu, Dropdown, Avatar, Typography } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import type { MenuProps } from 'antd';
import { useAuthStore } from '@/shared/stores/authStore';
import { ROLE_LABEL } from '@/shared/constants/roles';

const { Header, Sider, Content } = Layout;

export function AppShell({ items }: { items: MenuProps['items'] }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, clearSession } = useAuthStore();

  const selectedKey = (items ?? [])
    .map((i) => String(i!.key))
    .filter((key) => location.pathname === key || location.pathname.startsWith(key + '/'))
    .sort((a, b) => b.length - a.length)[0];

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider breakpoint="lg" collapsedWidth="0" theme="light">
        <div style={{ padding: 16, fontWeight: 600 }}>Điểm danh DAU</div>
        <Menu
          mode="inline"
          items={items}
          selectedKeys={selectedKey ? [selectedKey] : []}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header style={{ background: '#fff', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12 }}>
          <Typography.Text type="secondary">
            {user && ROLE_LABEL[user.role]}
          </Typography.Text>
          <Dropdown
            menu={{
              items: [
                { key: 'password', label: 'Đổi mật khẩu', onClick: () => navigate('/change-password') },
                { key: 'logout', label: 'Đăng xuất', danger: true, onClick: () => { clearSession(); navigate('/login'); } },
              ],
            }}
          >
            <span style={{ cursor: 'pointer' }}>
              <Avatar size="small" icon={<UserOutlined />} /> {user?.fullName}
            </span>
          </Dropdown>
        </Header>
        <Content style={{ margin: 16 }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
