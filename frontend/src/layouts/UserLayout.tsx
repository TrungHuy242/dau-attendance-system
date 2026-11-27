import type { MenuProps } from 'antd';
import { useBanToChuc } from '@/shared/hooks/useBanToChuc';
import { AppShell } from './AppShell';

const NHOM_QUAN_LY = [
  { key: '/organizer', label: 'Sự kiện của tôi' },
  { key: '/organizer/events/new', label: 'Tạo sự kiện' },
  { key: '/organizer/reports', label: 'Thống kê & xuất danh sách' },
];

/** Sinh vien trong ban to chuc (docs/09 muc 6): khong co "Tao su kien". */
const NHOM_BAN_TO_CHUC = [
  { key: '/organizer', label: 'Sự kiện tôi trong ban tổ chức' },
  { key: '/organizer/reports', label: 'Thống kê & xuất danh sách' },
];

const NHOM_THAM_GIA = [
  { key: '/participant', label: 'Trang chính' },
  { key: '/participant/face-profile', label: 'Hồ sơ khuôn mặt' },
  { key: '/participant/history', label: 'Sự kiện đã đăng ký' },
  { key: '/events', label: 'Tìm sự kiện' },
];

/**
 * Khung chung cho ORGANIZER va PARTICIPANT (docs/04 muc 2). Nguoi quan ly thay HAI
 * nhom menu: "Su kien toi quan ly" va "Su kien toi tham gia" — vai tro cong don.
 * Sinh vien trong ban to chuc (docs/09 muc 6) thay nhom "Ban to chuc" (khong co Tao su kien).
 * Nguoi tham gia thuan chi co mot nhom nen menu phang, khong can tieu de nhom.
 */
export function UserLayout() {
  const { laQuanLy, laBanToChuc } = useBanToChuc();
  const items: MenuProps['items'] = laBanToChuc
    ? [
        laQuanLy
          ? { type: 'group', key: 'nhom-quan-ly', label: 'Sự kiện tôi quản lý', children: NHOM_QUAN_LY }
          : { type: 'group', key: 'nhom-ban-to-chuc', label: 'Ban tổ chức', children: NHOM_BAN_TO_CHUC },
        { type: 'group', key: 'nhom-tham-gia', label: 'Sự kiện tôi tham gia', children: NHOM_THAM_GIA },
      ]
    : NHOM_THAM_GIA;
  return <AppShell items={items} />;
}
