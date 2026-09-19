import { AppShell } from './AppShell';

export function AdminLayout() {
  return (
    <AppShell
      items={[
        { key: '/admin', label: 'Tổng quan' },
        { key: '/admin/accounts', label: 'Tài khoản' },
        { key: '/admin/classes', label: 'Lớp học phần' },
        { key: '/admin/import', label: 'Import sinh viên' },
        { key: '/admin/assignment', label: 'Phân công giảng viên' },
        { key: '/admin/face-profiles', label: 'Hồ sơ khuôn mặt' },
        { key: '/admin/audit-log', label: 'Audit Log' },
      ]}
    />
  );
}
