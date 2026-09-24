import { Flex, Typography } from 'antd';
import { CheckOutlined } from '@ant-design/icons';
import type { RecentEntry } from '@/shared/utils/recognitionMachine';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { RECOGNITION_LABEL as L } from '../../constants/labels';

/**
 * "5 luot gan nhat" — luon hien, KHONG tu mat (CLAUDE.md muc 8). Banner la de doi
 * chieu nguoi dang dung truoc camera; dai nay la de GV ra lai neu vua ngoanh di.
 * MSSV DA CHE — man hinh cong khai (dac ta muc 2).
 */
export function RecentStrip({ recent }: { recent: RecentEntry[] }) {
  return (
    <Flex align="center" gap={SPACE.sm} wrap style={{ minHeight: FONT_SIZE.lg * 2 }}>
      <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
        {L.recentTitle}:
      </Typography.Text>
      {recent.length === 0 ? (
        <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
          {L.recentEmpty}
        </Typography.Text>
      ) : (
        recent.map((r, i) => (
          <Typography.Text key={`${r.at}-${i}`} style={{ fontSize: FONT_SIZE.lg }}>
            {i > 0 ? <span style={{ color: PALETTE.textTertiary }}> · </span> : null}
            <CheckOutlined style={{ color: PALETTE.success }} /> {r.fullName}{' '}
            <span style={{ fontFamily: FONT.mono, fontSize: FONT_SIZE.sm, color: PALETTE.textSecondary }}>
              {r.maskedCode}
            </span>
          </Typography.Text>
        ))
      )}
    </Flex>
  );
}
