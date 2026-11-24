/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-06 — Chi tiet su kien + Dang ky / Huy dang ky (UC-04, UC-05). Khong can dang nhap de
 * xem; bam Dang ky khi chua dang nhap thi mo bieu mau dang ky qua link (MH-08, docs/05).
 * Goi GET /public/events/:id, GET /me/registrations, POST/DELETE /events/:id/registrations.
 */
import { Button, Card, Col, Descriptions, Flex, Row, Skeleton, Tag, Typography } from 'antd';
import { LeftOutlined, LockOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate, useParams } from 'react-router-dom';
import { apiErrorMessage, apiErrorStatus } from '@/shared/api/axiosClient';
import { ErrorState } from '@/shared/components/ErrorState';
import { EventStatusTag } from '@/shared/components/EventStatusTag';
import { PageHeader } from '@/shared/components/PageHeader';
import { RegistrationStateTag } from '@/shared/components/RegistrationStateTag';
import {
  EVENT_AUDIENCE,
  EVENT_AUDIENCE_LABEL,
  EVENT_STATUS,
  EVENT_VENUE_TYPE_LABEL,
} from '@/shared/constants/events';
import { FONT, PALETTE, SPACE, STROKE } from '@/shared/theme/tokens';
import { RegistrationBox } from '../components/RegistrationBox';
import { PUBLIC_DETAIL_LABEL as L } from '../constants/labels';
import { useMyRegistrations, usePublicEvent } from '../hooks/usePublicEvents';

const mono = (v: string) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
const NGAY_GIO = 'HH:mm DD/MM/YYYY';
const TAG_TRUNG_TINH = { color: PALETTE.slate, background: PALETTE.slateBg, borderColor: PALETTE.slateBorder, marginInlineEnd: 0 };

export function PublicEventDetailPage() {
  const { eventId = '' } = useParams();
  const navigate = useNavigate();
  const q = usePublicEvent(eventId);
  const cuaToi = useMyRegistrations();

  const quayLai = (
    <Button type="link" size="small" style={{ paddingInline: 0 }} onClick={() => navigate('/events')}>
      <LeftOutlined /> {L.back}
    </Button>
  );

  if (q.isError) {
    const khongThay = apiErrorStatus(q.error) === 404;
    return (
      <>
        {quayLai}
        <ErrorState
          title={khongThay ? L.notFoundTitle : L.errorTitle}
          description={khongThay ? L.notFoundDesc : apiErrorMessage(q.error, L.errorDescription)}
          onRetry={khongThay ? undefined : () => void q.refetch()}
        />
      </>
    );
  }
  if (q.isPending) {
    return (
      <>
        {quayLai}
        <Card>
          <Skeleton active paragraph={{ rows: 6 }} />
        </Card>
      </>
    );
  }

  const e = q.data;
  const bd = dayjs(e.startsAt);
  const kt = dayjs(e.endsAt);
  const mine = cuaToi.data?.find((r) => r.event.id === e.id);

  return (
    <>
      {quayLai}
      <PageHeader
        title={e.name}
        description={
          <Flex gap={SPACE.sm} align="center" wrap>
            {mono(e.code)}
            {e.status === EVENT_STATUS.PUBLISHED ? null : <EventStatusTag status={e.status} />}
            <RegistrationStateTag event={e} />
            {e.audience === EVENT_AUDIENCE.INTERNAL ? (
              <Tag icon={<LockOutlined />} style={TAG_TRUNG_TINH}>
                {EVENT_AUDIENCE_LABEL.INTERNAL}
              </Tag>
            ) : null}
          </Flex>
        }
      />
      <Row gutter={[SPACE.base, SPACE.base]}>
        <Col xs={24} md={15}>
          <Card size="small">
            <Descriptions column={1} size="small">
              <Descriptions.Item label={L.time}>
                {mono(`${bd.format(NGAY_GIO)} – ${kt.isSame(bd, 'day') ? kt.format('HH:mm') : kt.format(NGAY_GIO)}`)}
              </Descriptions.Item>
              <Descriptions.Item label={L.venue}>
                {e.venueName} · {EVENT_VENUE_TYPE_LABEL[e.venueType]}
              </Descriptions.Item>
              <Descriptions.Item label={L.audience}>{EVENT_AUDIENCE_LABEL[e.audience]}</Descriptions.Item>
              <Descriptions.Item label={L.capacity}>{mono(L.seats(e.registeredCount, e.capacity))}</Descriptions.Item>
              <Descriptions.Item label={L.deadline}>{mono(dayjs(e.registrationDeadline).format(NGAY_GIO))}</Descriptions.Item>
              <Descriptions.Item label={L.organizer}>{e.organizerName}</Descriptions.Item>
            </Descriptions>
            {/* Mo ta la mot doan rieng co tieu de nho, tach khoi bang thong tin bang mot duong hairline — truoc day dinh
                sat dong "Nguoi quan ly" nhu mot dong cua bang (ra soat 24/11/2026). */}
            {e.description ? (
              <section style={{ marginTop: SPACE.base, paddingTop: SPACE.base, borderTop: `${STROKE.hairline}px solid ${PALETTE.border}` }}>
                <Typography.Title level={5} style={{ marginTop: 0 }}>
                  {L.about}
                </Typography.Title>
                <Typography.Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-line' }}>{e.description}</Typography.Paragraph>
              </section>
            ) : null}
            {e.audience === EVENT_AUDIENCE.INTERNAL ? (
              <Typography.Paragraph type="secondary" style={{ marginTop: SPACE.sm, marginBottom: 0 }}>
                {L.lockedGuest}
              </Typography.Paragraph>
            ) : null}
          </Card>
        </Col>
        <Col xs={24} md={9}>
          <RegistrationBox event={e} mine={mine} />
        </Col>
      </Row>
    </>
  );
}
