import type { ReactNode } from 'react';
import { Card, Flex, Typography } from 'antd';
import { FONT, FONT_SIZE, SPACE } from '@/shared/theme/tokens';

/** Be rong toi thieu mot the truoc khi xuong hang. */
const RONG_THE = 220;

/** Mot the so lieu: nhan, con so lon (mono), dong giai thich. Hairline, khong do bong. Dung chung o MH-25. */
export function TheSo({ nhan, so, chu, icon }: { nhan: string; so: string; chu: string; icon?: ReactNode }) {
  return (
    <Card size="small" style={{ flex: `1 1 ${RONG_THE}px`, minWidth: 0 }}>
      <Flex vertical gap={SPACE.xs}>
        <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
          {icon ? <>{icon} </> : null}
          {nhan}
        </Typography.Text>
        <span style={{ fontFamily: FONT.mono, fontSize: FONT_SIZE.xxl, fontVariantNumeric: 'tabular-nums' }}>{so}</span>
        <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
          {chu}
        </Typography.Text>
      </Flex>
    </Card>
  );
}
