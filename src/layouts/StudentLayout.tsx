import { AppShell } from './AppShell';

export function StudentLayout() {
  return (
    <AppShell
      items={[
        { key: '/student', label: 'Trang chính' },
        { key: '/student/history', label: 'Lịch sử điểm danh' },
      ]}
    />
  );
}
