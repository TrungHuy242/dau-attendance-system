import { Tag } from 'antd';
import { CheckCircleOutlined, CloseCircleOutlined, WarningOutlined } from '@ant-design/icons';
import type { ComponentType } from 'react';
import { ABSENCE_TONE, type AbsenceLevel } from '@/shared/theme/tokens';
import { ABSENCE_LEVEL_LABEL } from '@/shared/constants/attendance';

/**
 * Cảnh báo ngưỡng vắng — design.md mục 5.3.
 * Hệ thống chỉ cảnh báo, KHÔNG tự quy đổi ra số tiết vắng. Giảng viên nhập và xác nhận.
 */
const ICON: Record<AbsenceLevel, ComponentType> = {
  SAFE: CheckCircleOutlined,
  NEAR: WarningOutlined,
  OVER: CloseCircleOutlined,
};

export function AbsenceLevelTag({ level }: { level: AbsenceLevel }) {
  const tone = ABSENCE_TONE[level];
  const Icon = ICON[level];

  return (
    <Tag
      icon={<Icon />}
      style={{
        color: tone.color,
        background: tone.bg,
        borderColor: tone.border,
        marginInlineEnd: 0,
      }}
    >
      {ABSENCE_LEVEL_LABEL[level]}
    </Tag>
  );
}
