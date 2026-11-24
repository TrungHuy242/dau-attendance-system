import { Card, Flex, Tag, Typography } from 'antd';
import { CheckOutlined, EnvironmentOutlined, LockOutlined, RightOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';
import { EventStatusTag } from '@/shared/components/EventStatusTag';
import { RegistrationStateTag } from '@/shared/components/RegistrationStateTag';
import { EVENT_AUDIENCE, EVENT_AUDIENCE_LABEL, EVENT_STATUS, EVENT_VENUE_TYPE_LABEL } from '@/shared/constants/events';
import type { Event } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { PUBLIC_LIST_LABEL as L } from '../constants/labels';

const mono = { fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' } as const;
const TAG_TRUNG_TINH = { color: PALETTE.slate, background: PALETTE.slateBg, borderColor: PALETTE.slateBorder, marginInlineEnd: 0 };

/** Mot su kien trong danh sach cong khai. Noi bo truong van hien, kem nhan rieng (BR-06). */
export function EventCard({ event, registered }: { event: Event; registered: boolean }) {
  const bd = dayjs(event.startsAt);
  const kt = dayjs(event.endsAt);
  return (
    <Card size="small" style={{ height: '100%' }} styles={{ body: { height: '100%' } }}>
      <Flex vertical gap={SPACE.sm} style={{ height: '100%' }}>
        <Flex gap={SPACE.xs} wrap>
          {/* Trang cong khai chi co su kien da cong bo -> nhan "Đã công bố" khong noi them gi (ra soat 24/11/2026).
              Chi hien khi trang thai mang tin: Dang dien ra, Da ket thuc. */}
          {event.status === EVENT_STATUS.PUBLISHED ? null : <EventStatusTag status={event.status} />}
          <RegistrationStateTag event={event} />
          {event.audience === EVENT_AUDIENCE.INTERNAL ? (
            <Tag icon={<LockOutlined />} style={TAG_TRUNG_TINH}>
              {EVENT_AUDIENCE_LABEL.INTERNAL}
            </Tag>
          ) : null}
        </Flex>
        <Typography.Title level={5} style={{ margin: 0 }}>
          <Link to={`/events/${event.id}`}>{event.name}</Link>
        </Typography.Title>
        <Typography.Text style={mono}>
          {bd.format('HH:mm DD/MM/YYYY')} – {kt.isSame(bd, 'day') ? kt.format('HH:mm') : kt.format('HH:mm DD/MM/YYYY')}
        </Typography.Text>
        <Typography.Text type="secondary">
          <EnvironmentOutlined /> {event.venueName} · {EVENT_VENUE_TYPE_LABEL[event.venueType]}
        </Typography.Text>
        <Flex justify="space-between" align="center" wrap gap={SPACE.xs} style={{ marginTop: 'auto' }}>
          <Typography.Text type="secondary" style={{ ...mono, fontSize: FONT_SIZE.sm }}>
            {L.registered(event.registeredCount, event.capacity)}
          </Typography.Text>
          {/* Da dang ky van giu link chi tiet — truoc day bi thay mat nen khong vao duoc de huy (test tay 11/11/2026). */}
          <Flex gap={SPACE.sm} align="center" wrap>
            {registered ? (
              <Typography.Text style={{ fontSize: FONT_SIZE.sm }}>
                <CheckOutlined /> {L.youRegistered}
              </Typography.Text>
            ) : null}
            <Link to={`/events/${event.id}`}>
              {L.detail} <RightOutlined />
            </Link>
          </Flex>
        </Flex>
      </Flex>
    </Card>
  );
}
