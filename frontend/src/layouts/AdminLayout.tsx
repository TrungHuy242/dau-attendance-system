import { AppShell } from './AppShell';

export function AdminLayout() {
  return (
    <AppShell
      items={[
        { key: '/admin', label: 'Tổng quan' },
        { key: '/admin/accounts', label: 'Tài khoản' },
        { key: '/admin/events', label: 'Tất cả sự kiện' },
        { key: '/admin/face-profiles', label: 'Hồ sơ khuôn mặt' },
        { key: '/admin/audit-log', label: 'Nhật ký thao tác' },
      ]}
    />
  );
}
