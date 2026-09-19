import { Flex, Typography } from 'antd';
import type { ReactNode } from 'react';
import { FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';

interface PageHeaderProps {
  title: string;
  /** Mô tả ngắn dưới tiêu đề */
  description?: string;
  /** Nút hành động bên phải */
  extra?: ReactNode;
}

/** Tiêu đề màn hình. Ngăn cách bằng hairline 1px, không đổ bóng. */
export function PageHeader({ title, description, extra }: PageHeaderProps) {
  return (
    <Flex
      align="flex-start"
      justify="space-between"
      gap={SPACE.base}
      wrap
      style={{
        paddingBottom: SPACE.base,
        marginBottom: SPACE.lg,
        borderBottom: `1px solid ${PALETTE.border}`,
      }}
    >
      <div style={{ minWidth: 0 }}>
        <Typography.Title level={3} style={{ margin: 0, fontSize: FONT_SIZE.xl }}>
          {title}
        </Typography.Title>
        {description ? (
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.base }}>
            {description}
          </Typography.Text>
        ) : null}
      </div>
      {extra ? <Flex gap={SPACE.sm}>{extra}</Flex> : null}
    </Flex>
  );
}
