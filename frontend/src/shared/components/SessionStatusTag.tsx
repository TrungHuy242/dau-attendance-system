import { Tag } from 'antd';
import { CheckCircleOutlined, LockOutlined, PlayCircleOutlined } from '@ant-design/icons';
import type { ComponentType } from 'react';
import { SESSION_STATUS_LABEL, type SessionStatus } from '@/shared/constants/attendance';
import { SESSION_TONE } from '@/shared/theme/tokens';

/**
 * Nhan trang thai phien check-in.
 * Icon khac nhau ve HINH DANG, khong chi khac mau: chup man hinh chuyen sang
 * den trang van phai doc duoc (CLAUDE.md muc 11).
 */
const ICON: Record<SessionStatus, ComponentType> = {
  OPEN: PlayCircleOutlined,
  CLOSED: LockOutlined,
  CONFIRMED: CheckCircleOutlined,
};

export function SessionStatusTag({ status }: { status: SessionStatus }) {
  const tone = SESSION_TONE[status];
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
      {SESSION_STATUS_LABEL[status]}
    </Tag>
  );
}
