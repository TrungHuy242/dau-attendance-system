import { AppShell } from './AppShell';

export function LecturerLayout() {
  return (
    <AppShell
      items={[
        { key: '/lecturer', label: 'Lớp phụ trách' },
        { key: '/lecturer/session', label: 'Buổi điểm danh' },
        { key: '/lecturer/enrollment', label: 'Đăng ký khuôn mặt' },
        { key: '/lecturer/reports', label: 'Thống kê & báo cáo' },
      ]}
    />
  );
}
