import { Flex, Typography } from 'antd';
import { CheckOutlined, LoginOutlined, LogoutOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';
import { SUCCESS_KIND, type RecentEntry, type SuccessKind } from '@/shared/utils/recognitionMachine';
import { FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { RECOGNITION_LABEL as L } from '../../constants/labels';

/**
 * Moi loai luot mot BIEU TUONG + mot CHU rieng (docs/09): in den trang van doc duoc ai vao, ai ra.
 * Check-in lan dau giu dau tich xanh nhu cu; check-out va vao lai dung mau trung tinh — chung la
 * luot da ghi nhan, nhung khong phai "mot nguoi moi vua co mat".
 */
const LOAI: Record<SuccessKind, { icon: ReactNode; chu: string }> = {
  [SUCCESS_KIND.IN]: { icon: <CheckOutlined style={{ color: PALETTE.success }} />, chu: L.recentIn },
  [SUCCESS_KIND.OUT]: { icon: <LogoutOutlined style={{ color: PALETTE.slate }} />, chu: L.recentOut },
  [SUCCESS_KIND.REENTER]: { icon: <LoginOutlined style={{ color: PALETTE.slate }} />, chu: L.recentReenter },
};

/**
 * "5 luot gan nhat" — luon hien, KHONG tu mat (CLAUDE.md muc 8). Banner la de doi
 * chieu nguoi dang dung truoc camera; dai nay la de nguoi quan ly ra lai neu vua ngoanh di.
 * Ho ten + don vi, khong MSSV — man hinh cong khai (BR-16).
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
            {LOAI[r.kind].icon}{' '}
            <span style={{ fontSize: FONT_SIZE.sm, color: PALETTE.textSecondary }}>{LOAI[r.kind].chu}</span> {r.fullName}{' '}
            <span style={{ fontSize: FONT_SIZE.sm, color: PALETTE.textSecondary }}>{r.organization}</span>
          </Typography.Text>
        ))
      )}
    </Flex>
  );
}
