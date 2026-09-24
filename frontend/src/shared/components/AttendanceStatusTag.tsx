import { Tag } from 'antd';
import { CheckCircleOutlined, CloseCircleOutlined } from '@ant-design/icons';
import { ATTENDANCE_STATUS, ATTENDANCE_STATUS_LABEL, type AttendanceStatus } from '@/shared/constants/attendance';
import { ATTENDANCE_STATUS_TONE } from '@/shared/theme/tokens';

/**
 * Nhan Co mat / Vang. Icon khac HINH DANG (tich / nhan), khong chi khac mau —
 * in den trang van doc duoc (CLAUDE.md muc 11).
 */
export function AttendanceStatusTag({ status }: { status: AttendanceStatus }) {
  const tone = ATTENDANCE_STATUS_TONE[status];
  const Icon = status === ATTENDANCE_STATUS.PRESENT ? CheckCircleOutlined : CloseCircleOutlined;

  return (
    <Tag
      icon={<Icon />}
      style={{ color: tone.color, background: tone.bg, borderColor: tone.border, marginInlineEnd: 0 }}
    >
      {ATTENDANCE_STATUS_LABEL[status]}
    </Tag>
  );
}
