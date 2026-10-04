import { Card, Descriptions, Typography } from 'antd';
import dayjs from 'dayjs';
import { EVENT_AUDIENCE_LABEL, EVENT_VENUE_TYPE_LABEL } from '@/shared/constants/events';
import type { Event } from '@/shared/schemas';
import { FONT } from '@/shared/theme/tokens';
import { EVENT_DETAIL_LABEL as L } from '../../constants/labels';
import { RegistrationStateTag } from '@/shared/components/RegistrationStateTag';

const mono = (v: string) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
const NGAY_GIO = 'HH:mm DD/MM/YYYY';

/** Thong tin su kien (MH-22) — chi doc. Sua o MH-21. */
export function EventInfoCard({ event }: { event: Event }) {
  const bd = dayjs(event.startsAt);
  const kt = dayjs(event.endsAt);
  const khoang = `${bd.format(NGAY_GIO)} – ${kt.isSame(bd, 'day') ? kt.format('HH:mm') : kt.format(NGAY_GIO)}`;

  return (
    <Card size="small">
      <Descriptions column={{ xs: 1, md: 2 }} size="small">
        <Descriptions.Item label={L.time}>{mono(khoang)}</Descriptions.Item>
        <Descriptions.Item label={L.venue}>
          {event.venueName} · {EVENT_VENUE_TYPE_LABEL[event.venueType]}
        </Descriptions.Item>
        <Descriptions.Item label={L.audience}>{EVENT_AUDIENCE_LABEL[event.audience]}</Descriptions.Item>
        <Descriptions.Item label={L.capacity}>{mono(L.registered(event.registeredCount, event.capacity))}</Descriptions.Item>
        <Descriptions.Item label={L.deadline}>{mono(dayjs(event.registrationDeadline).format(NGAY_GIO))}</Descriptions.Item>
      </Descriptions>
      <RegistrationStateTag event={event} />
      {event.description ? (
        <Typography.Paragraph type="secondary" style={{ marginBottom: 0, whiteSpace: 'pre-line' }}>
          {event.description}
        </Typography.Paragraph>
      ) : null}
    </Card>
  );
}
