import { Tag } from 'antd';
import { CalendarOutlined, CheckSquareOutlined, EditOutlined, PlayCircleOutlined } from '@ant-design/icons';
import type { ComponentType } from 'react';
import { EVENT_STATUS_LABEL, type EventStatus } from '@/shared/constants/events';
import { EVENT_STATUS_TONE } from '@/shared/theme/tokens';

/**
 * Nhan trang thai su kien. Icon khac nhau ve HINH DANG, khong chi khac mau: chup man
 * hinh chuyen sang den trang van phai doc duoc (CLAUDE.md muc 11).
 */
const ICON: Record<EventStatus, ComponentType> = {
  DRAFT: EditOutlined,
  REGISTRATION_OPEN: CalendarOutlined,
  ONGOING: PlayCircleOutlined,
  ENDED: CheckSquareOutlined,
};

export function EventStatusTag({ status }: { status: EventStatus }) {
  const tone = EVENT_STATUS_TONE[status];
  const Icon = ICON[status];
  return (
    <Tag icon={<Icon />} style={{ color: tone.color, background: tone.bg, borderColor: tone.border, marginInlineEnd: 0 }}>
      {EVENT_STATUS_LABEL[status]}
    </Tag>
  );
}
