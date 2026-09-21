import { Layout, Menu, Dropdown, Avatar, Typography } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import type { MenuProps } from 'antd';
import { useAuthStore } from '@/shared/stores/authStore';
import { HOME_PATH, ROLE_LABEL } from '@/shared/constants/roles';
import { PALETTE, SPACE } from '@/shared/theme/tokens';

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
        <div style={{ padding: SPACE.base, fontWeight: 600 }}>Điểm danh DAU</div>
        <Menu
          mode="inline"
          items={items}
          selectedKeys={selectedKey ? [selectedKey] : []}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            // bgContainer, khong phai trang thuan: CLAUDE.md muc 11 cam #fff.
            background: PALETTE.bgContainer,
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
            gap: SPACE.md,
          }}
        >
          <Typography.Text type="secondary">
            {user && ROLE_LABEL[user.role]}
          </Typography.Text>
          <Dropdown
            menu={{
              items: [
                {
                  key: 'password',
                  label: 'Đổi mật khẩu',
                  // Route con cua chinh vai tro dang dang nhap, de man hinh doi
                  // mat khau nam trong layout cua ho chu khong nhay ra ngoai.
                  onClick: () => user && navigate(`${HOME_PATH[user.role]}/change-password`),
                },
                { key: 'logout', label: 'Đăng xuất', danger: true, onClick: () => { clearSession(); navigate('/login'); } },
              ],
            }}
          >
            <span style={{ cursor: 'pointer' }}>
              <Avatar size="small" icon={<UserOutlined />} /> {user?.fullName}
            </span>
          </Dropdown>
        </Header>
        <Content style={{ margin: SPACE.base }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
