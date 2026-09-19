import { Tag } from 'antd';
import { EditOutlined, ScanOutlined } from '@ant-design/icons';
import { SOURCE_TONE } from '@/shared/theme/tokens';
import {
  ATTENDANCE_SOURCE,
  ATTENDANCE_SOURCE_LABEL,
  type AttendanceSource,
} from '@/shared/constants/attendance';

/**
 * Nhãn nguồn điểm danh. Phân biệt trên 4 kênh cùng lúc: sắc độ, độ sáng,
 * kiểu viền liền/đứt, và icon — xem design.md mục 5.1.
 * Kiểu viền là kênh sống sót khi in đen trắng.
 */
export function SourceTag({ source }: { source: AttendanceSource }) {
  const tone = SOURCE_TONE[source];
  const Icon = source === ATTENDANCE_SOURCE.FACE ? ScanOutlined : EditOutlined;

  return (
    <Tag
      icon={<Icon />}
      style={{
        color: tone.color,
        background: tone.bg,
        borderColor: tone.border,
        borderStyle: tone.borderStyle,
        marginInlineEnd: 0,
      }}
    >
      {ATTENDANCE_SOURCE_LABEL[source]}
    </Tag>
  );
}
