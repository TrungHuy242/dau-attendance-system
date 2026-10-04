import { Flex, Tag } from 'antd';
import { ClockCircleOutlined, TeamOutlined } from '@ant-design/icons';
import { EVENT_STATUS } from '@/shared/constants/events';
import { useNow } from '@/shared/hooks/useNow';
import type { Event } from '@/shared/schemas';
import { PALETTE, SPACE } from '@/shared/theme/tokens';
import { MY_EVENTS_LABEL as L } from '../constants/labels';

const kieu = { color: PALETTE.warning, background: PALETTE.warningBg, borderColor: PALETTE.warningBorder, marginInlineEnd: 0 };

/**
 * Canh bao dang ky — dai mau am DANH RIENG cho loai canh bao nay (CLAUDE.md muc 11): su
 * kien DA DU CHO, DA HET HAN dang ky. Kem icon + chu, in den trang van doc duoc. Khong
 * doi trang thai su kien: day la su that cua so cho va moc han, trang thai van do may chu.
 * Su kien da ket thuc hay con la ban nhap thi khong can canh bao.
 */
export function RegistrationFlags({ event }: { event: Event }) {
  const now = useNow();
  if (event.status === EVENT_STATUS.ENDED || event.status === EVENT_STATUS.DRAFT) return null;
  const day = event.capacity !== null && event.registeredCount >= event.capacity;
  const hetHan = now > Date.parse(event.registrationDeadline);
  if (!day && !hetHan) return null;
  return (
    <Flex gap={SPACE.xs} wrap>
      {day ? (
        <Tag icon={<TeamOutlined />} style={kieu}>
          {L.full}
        </Tag>
      ) : null}
      {hetHan ? (
        <Tag icon={<ClockCircleOutlined />} style={kieu}>
          {L.deadlinePassed}
        </Tag>
      ) : null}
    </Flex>
  );
}
