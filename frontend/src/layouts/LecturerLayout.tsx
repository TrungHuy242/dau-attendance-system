import { AppShell } from './AppShell';

export function LecturerLayout() {
  return (
    <AppShell
      items={[
        { key: '/lecturer', label: 'Lớp phụ trách' },
        { key: '/lecturer/session', label: 'Buổi điểm danh' },
        { key: '/lecturer/presence', label: 'Timeline ra/vào' },
        { key: '/lecturer/enrollment', label: 'Đăng ký khuôn mặt' },
        { key: '/lecturer/camera-config', label: 'Cấu hình camera' },
        { key: '/lecturer/reports', label: 'Thống kê & báo cáo' },
      ]}
    />
  );
}
