import { useMemo, useState } from 'react';
import { Layout, Menu, Dropdown, Avatar, Flex, Button, Drawer } from 'antd';
import { UserOutlined, MenuOutlined } from '@ant-design/icons';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import type { MenuProps } from 'antd';
import { BrandMark } from '@/shared/components/BrandMark';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { useAuthStore } from '@/shared/stores/authStore';
import { ROLE_LABEL } from '@/shared/constants/roles';
import { homePathOf, primaryRole } from '@/shared/utils/roles';
import { FONT_SIZE, LAYOUT, PALETTE, SPACE, STROKE } from '@/shared/theme/tokens';

const { Header, Sider, Content } = Layout;

/** Dưới mốc `md` (điện thoại): header chỉ còn logo + avatar, không đủ chỗ nhãn vai trò và họ tên. */
const MAN_HEP = '(max-width: 767.98px)';
/** Dưới mốc `lg` (992px): menu chuyển sang Drawer, bỏ nút ☰ nổi đè nội dung của Sider (Đợt A - A3). */
const DUOI_LG = '(max-width: 991.98px)';

type MenuItem = NonNullable<MenuProps['items']>[number];

/** Lọc bỏ các mục menu không có key trước khi đưa vào Menu (TODO.md dòng 242). */
function locItems(items: MenuProps['items']): MenuProps['items'] {
  if (!items) return [];
  const result: MenuItem[] = [];
  for (const item of items) {
    if (!item) continue;
    if ('type' in item && item.type === 'divider') {
      result.push(item);
      continue;
    }
    if ('children' in item && Array.isArray(item.children)) {
      const filteredChildren = locItems(item.children);
      result.push({ ...item, children: filteredChildren } as MenuItem);
      continue;
    }
    if (item.key !== undefined && item.key !== null) {
      result.push(item);
    }
  }
  return result;
}


/** Khóa của mọi mục menu thật (bỏ qua nhóm) — để chọn đúng mục đang mở khi menu có nhóm. */
function cacKhoa(items: MenuProps['items']): string[] {
  return (items ?? []).flatMap((i) => {
    if (!i) return [];
    if ('children' in i && i.children) return cacKhoa(i.children);
    return i.key === undefined ? [] : [String(i.key)];
  });
}

/**
 * Bố cục giống cổng thông tin DAU (design.md mục 2.0): header một thanh ngang TOÀN
 * CHIỀU RỘNG màu xanh DAU, logo bên trái; menu trái nằm DƯỚI header, nền sáng.
 */
export function AppShell({ items }: { items: MenuProps['items'] }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Mọi màn, kể cả màn check-in, dùng chung header xanh DAU (30/09/2026) -> chữ trên header onDauBlue.
  const mauChu = PALETTE.onDauBlue;
  const hep = useMediaQuery(MAN_HEP);
  const duoiLg = useMediaQuery(DUOI_LG);
  // Man check-in (MH-23) quay ve phia dam dong: menu trai thu vao nut ☰ nhu tren dien thoai, nhuong cho camera
  // (ra soat 24/11/2026). Van dieu huong duoc, chi khong chiem cho thuong truc.
  const laManCheckin = /^\/organizer\/events\/[^/]+\/checkin$/.test(location.pathname);
  const dungDrawer = duoiLg || laManCheckin;

  const menuItems = useMemo(() => locItems(items), [items]);

  const selectedKey = cacKhoa(menuItems)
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
        <Flex align="center" gap={SPACE.sm}>
          {dungDrawer ? (
            <Button
              type="text"
              icon={<MenuOutlined style={{ color: mauChu, fontSize: FONT_SIZE.lg }} />}
              aria-label="Mở menu"
              onClick={() => setDrawerOpen(true)}
              style={{
                padding: 0,
                width: SPACE.xl,
                height: SPACE.xl,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            />
          ) : null}
          <BrandMark />
        </Flex>

        <Flex gap={SPACE.md} align="center">
          {hep ? null : <span style={{ color: mauChu }}>{user && ROLE_LABEL[primaryRole(user.roles)]}</span>}
          <Dropdown
            menu={{
              items: [
                {
                  key: 'password',
                  label: 'Đổi mật khẩu',
                  // Route con cua chinh vai tro dang dang nhap, de man hinh doi
                  // mat khau nam trong layout cua ho chu khong nhay ra ngoai.
                  onClick: () => user && navigate(`${homePathOf(user)}/change-password`),
                },
                {
                  key: 'logout',
                  label: 'Đăng xuất',
                  danger: true,
                  onClick: () => {
                    logout();
                    navigate('/login');
                  },
                },
              ],
            }}
          >
            <span
              role="button"
              aria-label={user?.fullName}
              style={{ cursor: 'pointer', color: mauChu, whiteSpace: 'nowrap' }}
            >
              <Avatar size="small" icon={<UserOutlined />} /> {hep ? null : user?.fullName}
            </span>
          </Dropdown>
        </Flex>
      </Header>

      <Layout>
        {/* Màn hình hẹp (dưới lg): dùng Drawer, không dùng Sider để không bị nút nổi đè nội dung */}
        {dungDrawer ? (
          <Drawer
            placement="left"
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            styles={{ body: { padding: 0 } }}
            width={LAYOUT.menuWidth}
            title={<BrandMark />}
          >
            <Menu
              mode="inline"
              items={menuItems}
              selectedKeys={selectedKey ? [selectedKey] : []}
              onClick={({ key }) => {
                navigate(key);
                setDrawerOpen(false);
              }}
              style={{ borderInlineEnd: 'none', paddingTop: SPACE.sm }}
            />
          </Drawer>
        ) : (
          <Sider
            width={LAYOUT.menuWidth}
            theme="light"
            style={{ borderRight: `${STROKE.hairline}px solid ${PALETTE.border}` }}
          >
            <Menu
              mode="inline"
              items={menuItems}
              selectedKeys={selectedKey ? [selectedKey] : []}
              onClick={({ key }) => navigate(key)}
              style={{ paddingTop: SPACE.sm, borderInlineEnd: 'none' }}
            />
          </Sider>
        )}

        <Content style={{ margin: SPACE.base }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
