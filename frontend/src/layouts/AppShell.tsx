import { Layout, Menu, Dropdown, Avatar, Flex } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import type { MenuProps } from 'antd';
import { BrandMark } from '@/shared/components/BrandMark';
import { useAuthStore } from '@/shared/stores/authStore';
import { HOME_PATH, ROLE_LABEL } from '@/shared/constants/roles';
import { PALETTE, SPACE, STROKE } from '@/shared/theme/tokens';

const { Header, Sider, Content } = Layout;

/**
 * Bo cuc giong cong thong tin DAU (design.md muc 2.0): header mot thanh ngang TOAN
 * CHIEU RONG mau xanh DAU, logo ben trai; menu trai nam DUOI header, nen sang.
 */
export function AppShell({ items }: { items: MenuProps['items'] }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, clearSession } = useAuthStore();
  // Moi man, ke ca S-23, dung chung header xanh DAU (30/09/2026) -> chu tren header onDauBlue.
  const mauChu = PALETTE.onDauBlue;

  const selectedKey = (items ?? [])
    .map((i) => String(i!.key))
    .filter((key) => location.pathname === key || location.pathname.startsWith(key + '/'))
    .sort((a, b) => b.length - a.length)[0];

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: SPACE.md,
        }}
      >
        <BrandMark />
        <Flex gap={SPACE.md} align="center">
          <span style={{ color: mauChu }}>{user && ROLE_LABEL[user.role]}</span>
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
            <span style={{ cursor: 'pointer', color: mauChu, whiteSpace: 'nowrap' }}>
              <Avatar size="small" icon={<UserOutlined />} /> {user?.fullName}
            </span>
          </Dropdown>
        </Flex>
      </Header>
      <Layout>
        <Sider breakpoint="lg" collapsedWidth="0" theme="light" style={{ borderRight: `${STROKE.hairline}px solid ${PALETTE.border}` }}>
          <Menu
            mode="inline"
            items={items}
            selectedKeys={selectedKey ? [selectedKey] : []}
            onClick={({ key }) => navigate(key)}
            style={{ paddingTop: SPACE.sm, borderInlineEnd: 'none' }}
          />
        </Sider>
        <Content style={{ margin: SPACE.base }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
