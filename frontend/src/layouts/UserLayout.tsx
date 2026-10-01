import type { MenuProps } from 'antd';
import { ROLE } from '@/shared/constants/roles';
import { useAuthStore } from '@/shared/stores/authStore';
import { hasRole } from '@/shared/utils/roles';
import { AppShell } from './AppShell';

const NHOM_QUAN_LY = [
  { key: '/organizer', label: 'Lớp phụ trách' },
  { key: '/organizer/session', label: 'Buổi điểm danh' },
  { key: '/organizer/enrollment', label: 'Đăng ký khuôn mặt' },
  { key: '/organizer/reports', label: 'Thống kê & báo cáo' },
];

const NHOM_THAM_GIA = [
  { key: '/participant', label: 'Trang chính' },
  { key: '/participant/history', label: 'Lịch sử tham gia' },
];

/**
 * Khung chung cho ORGANIZER va PARTICIPANT (docs/04 muc 2). Nguoi quan ly thay HAI
 * nhom menu: "Su kien toi quan ly" va "Su kien toi tham gia" — vai tro cong don.
 * Nguoi tham gia thuan chi co mot nhom nen menu phang, khong can tieu de nhom.
 */
export function UserLayout() {
  const user = useAuthStore((s) => s.user);
  const items: MenuProps['items'] = hasRole(user, ROLE.ORGANIZER)
    ? [
        { type: 'group', key: 'nhom-quan-ly', label: 'Sự kiện tôi quản lý', children: NHOM_QUAN_LY },
        { type: 'group', key: 'nhom-tham-gia', label: 'Sự kiện tôi tham gia', children: NHOM_THAM_GIA },
      ]
    : NHOM_THAM_GIA;
  return <AppShell items={items} />;
}
