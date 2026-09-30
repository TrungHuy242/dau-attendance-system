import { Layout, Menu, Dropdown, Avatar } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import type { MenuProps } from 'antd';
import { BrandMark } from '@/shared/components/BrandMark';
import { useAuthStore } from '@/shared/stores/authStore';
import { HOME_PATH, ROLE_LABEL } from '@/shared/constants/roles';
import { HEADER_HEIGHT } from '@/shared/theme/antdTheme';
import { PALETTE, SPACE, STROKE } from '@/shared/theme/tokens';

const { Header, Sider, Content } = Layout;

/** Sider mac dinh cua AntD rong 200px; logo vua khoi do tru le hai ben va tam nen. */
const SIDER_LOGO_WIDTH = 152;

/**
 * S-23 la man hinh CONG KHAI quay ve phia lop: header khong to do ca thanh, chi mot
 * vach do DAU mong o mep tren, de khung do khong lan banner trang thai (design.md 2.0).
 */
const laManCongKhai = (path: string) => path.endsWith('/recognition');

export function AppShell({ items }: { items: MenuProps['items'] }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, clearSession } = useAuthStore();
  const congKhai = laManCongKhai(location.pathname);
  // Chu tren header: nen do -> onDauRed; header trung tinh cua S-23 -> mau chu thuong.
  const mauChu = congKhai ? PALETTE.textSecondary : PALETTE.onDauRed;

  const selectedKey = (items ?? [])
    .map((i) => String(i!.key))
    .filter((key) => location.pathname === key || location.pathname.startsWith(key + '/'))
    .sort((a, b) => b.length - a.length)[0];

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider breakpoint="lg" collapsedWidth="0" theme="light">
        {/* Khoi logo dau menu trai — mot trong ba cho duoc dung do DAU. */}
        <div style={{ background: PALETTE.dauRed, padding: SPACE.base }}>
          <BrandMark logoWidth={SIDER_LOGO_WIDTH} />
        </div>
        <Menu
          mode="inline"
          items={items}
          selectedKeys={selectedKey ? [selectedKey] : []}
          onClick={({ key }) => navigate(key)}
          style={{ paddingTop: SPACE.sm }}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
            gap: SPACE.md,
            ...(congKhai
              ? {
                  background: PALETTE.bgContainer,
                  borderTop: `${STROKE.brandBar}px solid ${PALETTE.dauRed}`,
                  // Giu dung chieu cao HEADER_HEIGHT: S-23 tinh "mot khung nhin tru header".
                  height: HEADER_HEIGHT,
                  boxSizing: 'border-box',
                }
              : {}),
          }}
        >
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
            <span style={{ cursor: 'pointer', color: mauChu }}>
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
