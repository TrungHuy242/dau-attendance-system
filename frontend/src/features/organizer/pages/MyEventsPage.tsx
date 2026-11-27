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
import { EVENT_ACCESS_LABEL, EVENT_VENUE_TYPE_LABEL } from '@/shared/constants/events';
import { useBanToChuc } from '@/shared/hooks/useBanToChuc';
import type { Event } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { RegistrationStateTag } from '@/shared/components/RegistrationStateTag';
import { MY_EVENTS_LABEL as L } from '../constants/labels';
import { useMyEvents } from '../hooks/useEvents';

const mono = (v: string) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
const phu = (v: string) => <span style={{ fontSize: FONT_SIZE.sm, color: PALETTE.textSecondary }}>{v}</span>;
/** Chu phu dang so / ma / moc gio — JetBrains Mono (design.md muc 3). */
const MONO_PHU = { fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' } as const;

/** "08:00 12/10 – 11:00" — cung ngay thi khong lap ngay o moc ket thuc. */
/**
 * Gio bat dau o dong tren, gio ket thuc o dong duoi: mot dong ca hai moc lam cot qua rong, day cot "Chi tiet" ra khoi
 * khung o man 1440 (ra soat 24/11/2026).
 */
function khoangGio(e: Event) {
  const bd = dayjs(e.startsAt);
  const kt = dayjs(e.endsAt);
  return (
    <Flex vertical>
      {mono(bd.format('HH:mm DD/MM/YYYY'))}
      <span style={{ ...MONO_PHU, fontSize: FONT_SIZE.sm, color: PALETTE.textSecondary }}>
        – {kt.isSame(bd, 'day') ? kt.format('HH:mm') : kt.format('HH:mm DD/MM/YYYY')}
      </span>
    </Flex>
  );
}

export function MyEventsPage() {
  const navigate = useNavigate();
  const { data, isPending, isError, refetch } = useMyEvents();
  const { laQuanLy } = useBanToChuc();
  const moChiTiet = (e: Event) => navigate(`/organizer/events/${e.id}`);

  const columns: ColumnsType<Event> = [
    {
      title: L.name,
      key: 'name',
      // Tu cach (docs/08 MH-20: kem nhan Truong ban / Nhom Check-in / Nhom Moi khach) la dong phu duoi ten, khong con
      // la cot rieng: cot rieng day cot "Phien check-in" ra khoi khung o man 1440 (ra soat 24/11/2026).
      render: (_, e) => (
        <Flex vertical>
          <span>{e.name}</span>
          {/* Ma su kien vao dong phu thay cho cot rieng: bang vua man 1280 ma khong cat cot "Chi tiet" (ra soat 24/11/2026). */}
          <span style={{ fontSize: FONT_SIZE.sm, color: PALETTE.textSecondary }}>
            <span style={MONO_PHU}>{e.code}</span>
            {` · ${e.venueName} · ${EVENT_VENUE_TYPE_LABEL[e.venueType]}`}
          </span>
          {e.myAccess ? phu(EVENT_ACCESS_LABEL[e.myAccess]) : null}
        </Flex>
      ),
    },
    { title: L.time, key: 'time', render: (_, e) => khoangGio(e) },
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
      extra={
        // Sinh vien trong ban to chuc khong tao su kien (docs/09 muc 6) — may chu cung chan.
        laQuanLy ? (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/organizer/events/new')}>
            {L.create}
          </Button>
        ) : null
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
          {laQuanLy ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/organizer/events/new')}>
              {L.create}
            </Button>
          ) : null}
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
