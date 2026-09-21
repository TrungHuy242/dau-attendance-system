import { Flex, Typography } from 'antd';
import type { ReactNode } from 'react';
import { FONT_SIZE, LINE_HEIGHT, PALETTE, SPACE } from '@/shared/theme/tokens';

interface PageHeaderProps {
  title: string;
  /**
   * Dòng phụ ngay dưới tiêu đề. Đây là chỗ đặt số liệu tóm tắt của màn hình
   * ("Bạn đang phụ trách 2 lớp học phần"), không phải vùng bên phải.
   * Nhận ReactNode để chèn được số liệu bằng font mono.
   */
  description?: ReactNode;
  /**
   * CHỈ dành cho nút thao tác chính của màn hình (Tạo mới, Xuất Excel...).
   * Không đặt số liệu ở đây: ở màn rộng nó văng sang tận mép phải, cách tiêu đề
   * gần hết chiều ngang và đọc như một mẩu lạc lõng.
   */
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
          <Typography.Text
            type="secondary"
            style={{ fontSize: FONT_SIZE.base, lineHeight: LINE_HEIGHT.body }}
          >
            {description}
          </Typography.Text>
        ) : null}
      </div>
      {extra ? <Flex gap={SPACE.sm}>{extra}</Flex> : null}
    </Flex>
  );
}
