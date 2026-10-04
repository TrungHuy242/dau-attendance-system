/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-12 — Tat ca su kien. Admin chi xem, va doi nguoi quan ly kem ly do (BR-05).
 * Goi GET /admin/events, GET /users?role=ORGANIZER, PUT /events/:id/organizer.
 */
import { useState } from 'react';
import { App, Button, Flex, Input, Tooltip, Typography } from 'antd';
import { LockOutlined, SwapOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { EventStatusTag } from '@/shared/components/EventStatusTag';
import { PageHeader } from '@/shared/components/PageHeader';
import { SessionStatusTag } from '@/shared/components/SessionStatusTag';
import { SESSION_STATUS } from '@/shared/constants/attendance';
import { EVENT_STATUS } from '@/shared/constants/events';
import type { Event } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { ChangeOrganizerModal } from '../components/ChangeOrganizerModal';
import { EVENT_ADMIN_LABEL as L } from '../constants/labels';
import { useAdminEvents } from '../hooks/useAdminEvents';

const mono = (v: string) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
const phu = (v: string) => <span style={{ fontSize: FONT_SIZE.sm, color: PALETTE.textSecondary }}>{v}</span>;
const TRANG_DAU = 1;
const CO_TRANG = 20;
const TIM_WIDTH = 420;

/** BR-09 — ly do khoa nut doi, hoac null neu doi duoc. */
function lyDoKhoa(e: Event): string | null {
  if (e.status === EVENT_STATUS.ENDED) return L.lockedEnded;
  if (e.checkinSession?.status === SESSION_STATUS.OPEN) return L.lockedOpen;
  return null;
}

export function EventAdminPage() {
  const { message } = App.useApp();
  const [page, setPage] = useState(TRANG_DAU);
  const [search, setSearch] = useState('');
  const [dangDoi, setDangDoi] = useState<Event | null>(null);
  const { data, isPending, isError, refetch } = useAdminEvents({ page, pageSize: CO_TRANG, search });

  const columns: ColumnsType<Event> = [
    { title: L.code, dataIndex: 'code', key: 'code', render: (v: string) => mono(v) },
    {
      title: L.name,
      key: 'name',
      render: (_, e) => (
        <Flex vertical>
          <span>{e.name}</span>
          {phu(e.venueName)}
        </Flex>
      ),
    },
    { title: L.time, key: 'time', render: (_, e) => mono(dayjs(e.startsAt).format('HH:mm DD/MM/YYYY')) },
    { title: L.status, key: 'status', render: (_, e) => <EventStatusTag status={e.status} /> },
    { title: L.organizer, dataIndex: 'organizerName', key: 'organizer' },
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
      render: (_, e) => {
        const khoa = lyDoKhoa(e);
        // Nhan ngan cho vua cot; ten day du nam o tooltip va aria-label.
        return khoa ? (
          <Tooltip title={khoa}>
            <Button type="link" size="small" icon={<LockOutlined />} disabled aria-label={`${L.changeOrganizer} — ${khoa}`}>
              {L.changeShort}
            </Button>
          </Tooltip>
        ) : (
          <Tooltip title={L.changeOrganizer}>
            <Button type="link" size="small" icon={<SwapOutlined />} aria-label={L.changeOrganizer} onClick={() => setDangDoi(e)}>
              {L.changeShort}
            </Button>
          </Tooltip>
        );
      },
    },
  ];

  const header = <PageHeader title={L.pageTitle} description={L.pageDescription} />;

  if (isError) {
    return (
      <>
        {header}
        <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void refetch()} />
      </>
    );
  }

  return (
    <>
      {header}
      <Input.Search
        allowClear
        placeholder={L.searchPlaceholder}
        onSearch={(v) => {
          setSearch(v.trim());
          setPage(TRANG_DAU);
        }}
        style={{ maxWidth: TIM_WIDTH, marginBottom: SPACE.base }}
      />
      {data && data.items.length === 0 ? (
        <EmptyState description={search ? L.emptySearch : L.empty} />
      ) : (
        <DataTable<Event>
          rowKey="id"
          columns={columns}
          dataSource={data?.items}
          isLoading={isPending}
          pagination={{
            current: data?.page ?? TRANG_DAU,
            pageSize: data?.pageSize ?? CO_TRANG,
            total: data?.total ?? 0,
            onChange: setPage,
            showSizeChanger: false,
            showTotal: (total, range) => `${range[0]}–${range[1]} trên ${total} sự kiện`,
          }}
        />
      )}
      <ChangeOrganizerModal
        event={dangDoi}
        onCancel={() => setDangDoi(null)}
        onDone={() => {
          setDangDoi(null);
          message.success(L.changed);
        }}
      />
    </>
  );
}
