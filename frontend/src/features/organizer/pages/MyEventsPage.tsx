/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-20 — Su kien toi quan ly. Bang su kien cua minh (ca ban nhap), loi vao chi tiet,
 * nut tao su kien. Goi GET /organizer/events.
 */
import { Button, Flex, Typography } from 'antd';
import { PlusOutlined, RightOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { EventStatusTag } from '@/shared/components/EventStatusTag';
import { PageHeader } from '@/shared/components/PageHeader';
import { SessionStatusTag } from '@/shared/components/SessionStatusTag';
import { EVENT_VENUE_TYPE_LABEL } from '@/shared/constants/events';
import type { Event } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { RegistrationStateTag } from '@/shared/components/RegistrationStateTag';
import { MY_EVENTS_LABEL as L } from '../constants/labels';
import { useMyEvents } from '../hooks/useEvents';

const mono = (v: string) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
/** Do rong dong goi y o trang thai rong — du cho hai dong chu, khong keo dai het trang. */
const GOI_Y_WIDTH = 480;
const phu = (v: string) => <span style={{ fontSize: FONT_SIZE.sm, color: PALETTE.textSecondary }}>{v}</span>;

/** "08:00 12/10 – 11:00" — cung ngay thi khong lap ngay o moc ket thuc. */
function khoangGio(e: Event) {
  const bd = dayjs(e.startsAt);
  const kt = dayjs(e.endsAt);
  return `${bd.format('HH:mm DD/MM/YYYY')} – ${kt.isSame(bd, 'day') ? kt.format('HH:mm') : kt.format('HH:mm DD/MM/YYYY')}`;
}

export function MyEventsPage() {
  const navigate = useNavigate();
  const { data, isPending, isError, refetch } = useMyEvents();
  const moChiTiet = (e: Event) => navigate(`/organizer/events/${e.id}`);

  const columns: ColumnsType<Event> = [
    { title: L.code, dataIndex: 'code', key: 'code', render: (v: string) => mono(v) },
    {
      title: L.name,
      key: 'name',
      render: (_, e) => (
        <Flex vertical>
          <span>{e.name}</span>
          {phu(`${e.venueName} · ${EVENT_VENUE_TYPE_LABEL[e.venueType]}`)}
        </Flex>
      ),
    },
    { title: L.time, key: 'time', render: (_, e) => mono(khoangGio(e)) },
    {
      title: L.status,
      key: 'status',
      render: (_, e) => (
        <Flex vertical gap={SPACE.xs} align="flex-start">
          <EventStatusTag status={e.status} />
          <RegistrationStateTag event={e} />
        </Flex>
      ),
    },
    {
      title: L.registered,
      key: 'registered',
      align: 'right',
      render: (_, e) => (
        <Flex vertical align="flex-end">
          {mono(e.capacity === null ? String(e.registeredCount) : `${e.registeredCount}/${e.capacity}`)}
          {e.capacity === null ? phu(L.unlimited) : null}
        </Flex>
      ),
    },
    {
      title: L.session,
      key: 'session',
      render: (_, e) =>
        e.checkinSession ? <SessionStatusTag status={e.checkinSession.status} /> : <Typography.Text type="secondary">{L.noSession}</Typography.Text>,
    },
    {
      title: '',
      key: 'actions',
      align: 'right',
      render: (_, e) => (
        <Button type="link" size="small" onClick={() => moChiTiet(e)}>
          {L.detail} <RightOutlined />
        </Button>
      ),
    },
  ];

  const header = (
    <PageHeader
      title={L.pageTitle}
      description={L.pageDescription}
      extra={
        <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/organizer/events/new')}>
          {L.create}
        </Button>
      }
    />
  );

  if (isError) {
    return (
      <>
        {header}
        <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void refetch()} />
      </>
    );
  }

  if (data && data.length === 0) {
    return (
      <>
        {header}
        <Flex vertical align="center" gap={SPACE.sm} style={{ paddingBlock: SPACE.xxl }}>
          <EmptyState description={L.empty} />
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm, textAlign: 'center', maxWidth: GOI_Y_WIDTH }}>
            {L.emptyHint}
          </Typography.Text>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/organizer/events/new')}>
            {L.create}
          </Button>
        </Flex>
      </>
    );
  }

  return (
    <>
      {header}
      <DataTable<Event>
        rowKey="id"
        columns={columns}
        dataSource={data}
        isLoading={isPending}
        pageSize={20}
        onRow={(e) => ({ onDoubleClick: () => moChiTiet(e) })}
      />
    </>
  );
}
