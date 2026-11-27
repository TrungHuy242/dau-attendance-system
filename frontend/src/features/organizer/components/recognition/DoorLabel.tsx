import { Flex, Typography } from 'antd';
import { LoginOutlined, LogoutOutlined } from '@ant-design/icons';
import { MOVEMENT_DIRECTION, type MovementDirection } from '@/shared/constants/attendance';
import { FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { RECOGNITION_LABEL as L } from '../../constants/labels';

/**
 * Nhan cua cua mot camera (docs/09 muc 3.4): CHU + BIEU TUONG rieng cho VAO / RA, khong phan biet chi bang mau
 * (CLAUDE.md muc 11) — man quan ly nhin la biet o nao la cua vao, o nao la cua ra.
 */
export function DoorLabel({ direction }: { direction: MovementDirection }) {
  const ra = direction === MOVEMENT_DIRECTION.OUT;
  return (
    <Flex align="center" gap={SPACE.xs} style={{ color: PALETTE.primary }}>
      {ra ? <LogoutOutlined /> : <LoginOutlined />}
      <Typography.Text strong style={{ fontSize: FONT_SIZE.lg, color: PALETTE.primary }}>
        {ra ? L.doorOut : L.doorIn}
      </Typography.Text>
    </Flex>
  );
}
