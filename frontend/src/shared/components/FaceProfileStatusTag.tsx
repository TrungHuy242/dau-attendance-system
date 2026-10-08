import { Tag } from 'antd';
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  MinusCircleOutlined,
  StopOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import type { ComponentType } from 'react';
import { FACE_PROFILE_TONE } from '@/shared/theme/tokens';
import {
  FACE_PROFILE_STATUS_LABEL,
  type FaceProfileStatus,
} from '@/shared/constants/attendance';

/**
 * Nhãn trạng thái hồ sơ khuôn mặt — design.md mục 5.2.
 * Icon khác nhau về HÌNH DÁNG, không chỉ khác màu, để đọc được khi in đen trắng.
 */
const ICON: Record<FaceProfileStatus, ComponentType> = {
  NOT_ENROLLED: MinusCircleOutlined,
  PENDING_VERIFICATION: ClockCircleOutlined,
  ACTIVE: CheckCircleOutlined,
  DISABLED: StopOutlined,
  REPLACED: SwapOutlined,
};

export function FaceProfileStatusTag({ status }: { status: FaceProfileStatus }) {
  const tone = FACE_PROFILE_TONE[status];
  const Icon = ICON[status];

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
      {FACE_PROFILE_STATUS_LABEL[status]}
    </Tag>
  );
}
