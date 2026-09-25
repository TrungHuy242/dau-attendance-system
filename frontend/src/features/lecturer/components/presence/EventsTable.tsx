import { useState } from 'react';
import { App, Button, Drawer, Flex, Skeleton, Tag, Timeline, Typography } from 'antd';
import { EditOutlined, HistoryOutlined, LoginOutlined, LogoutOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import {
  PRESENCE_EVENT_ORIGIN_LABEL,
  PRESENCE_EVENT_TYPE,
  PRESENCE_EVENT_TYPE_LABEL,
} from '@/shared/constants/presence';
import type { PresenceEvent } from '@/shared/schemas';
import { FONT, FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { PRESENCE_LABEL as L } from '../../constants/labels';
import { usePatchPresenceEvent, usePresenceEventChanges } from '../../hooks/usePresence';
import { EditEventModal } from './EditEventModal';

const mono = (v: string | number) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
const hienGio = (v: string, field: string) => (field === 'occurredAt' ? dayjs(v).format('HH:mm:ss') : v);

function LichSu({ ev, onClose }: { ev: PresenceEvent | null; onClose: () => void }) {
  const q = usePresenceEventChanges(ev?.id ?? null);
  return (
    <Drawer open={ev !== null} title={L.historyTitle} onClose={onClose} destroyOnHidden>
      {q.isError ? (
        <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void q.refetch()} />
      ) : q.isPending ? (
        <Skeleton active />
      ) : q.data.length === 0 ? (
        <EmptyState description={L.historyEmpty} />
      ) : (
        <Timeline
          items={[...q.data].reverse().map((c) => ({
            key: c.id,
            children: (
              <Flex vertical gap={SPACE.xs}>
                <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
                  {mono(dayjs(c.changedAt).format('DD/MM HH:mm'))} · {c.changedByName}
                </Typography.Text>
                <span>
                  <Typography.Text strong>{L.fieldLabel[c.field] ?? c.field}:</Typography.Text>{' '}
                  <Typography.Text delete type="secondary">
                    {c.oldValue ? hienGio(c.oldValue, c.field) : '—'}
                  </Typography.Text>{' '}
                  → {c.newValue ? hienGio(c.newValue, c.field) : '—'}
                </span>
                <Typography.Text type="secondary">“{c.reason}”</Typography.Text>
              </Flex>
            ),
          }))}
        />
      )}
    </Drawer>
  );
}

/** Bang su kien — noi DUY NHAT sua su kien o ban toi gian (UC-23, BR-28). */
export function EventsTable({ sessionId, events }: { sessionId: string; events: PresenceEvent[] }) {
  const { message } = App.useApp();
  const [dangSua, setDangSua] = useState<PresenceEvent | null>(null);
  const [xemLichSu, setXemLichSu] = useState<PresenceEvent | null>(null);
  const sua = usePatchPresenceEvent(sessionId);

  const columns: ColumnsType<PresenceEvent> = [
    {
      title: L.time,
      dataIndex: 'occurredAt',
      key: 'time',
      sorter: (a, b) => a.occurredAt.localeCompare(b.occurredAt),
      defaultSortOrder: 'ascend',
      render: (v: string) => mono(dayjs(v).format('HH:mm:ss')),
    },
    {
      title: L.student,
      key: 'student',
      // BR-23 — khong nhan ra thi khong co danh tinh nao de hien.
      render: (_, e) =>
        e.studentId ? (
          <span>
            {mono(e.studentCode ?? '')} {e.fullName}
          </span>
        ) : (
          <Typography.Text type="secondary">{L.unknownStudent}</Typography.Text>
        ),
    },
    {
      title: L.type,
      dataIndex: 'eventType',
      key: 'type',
      // Icon khac hinh dang (vao / ra), khong chi khac mau.
      render: (_, e) => (
        <span>
          {e.eventType === PRESENCE_EVENT_TYPE.ENTER ? <LoginOutlined /> : <LogoutOutlined />}{' '}
          {PRESENCE_EVENT_TYPE_LABEL[e.eventType]}
        </span>
      ),
    },
    { title: L.origin, key: 'origin', render: (_, e) => PRESENCE_EVENT_ORIGIN_LABEL[e.origin] },
    {
      title: L.confidence,
      dataIndex: 'confidence',
      key: 'confidence',
      align: 'right',
      render: (v: number | null) => (v === null ? '—' : mono(v.toFixed(2))),
    },
    { title: '', key: 'corrected', render: (_, e) => (e.corrected ? <Tag>{L.correctedTag}</Tag> : null) },
    {
      title: '',
      key: 'actions',
      render: (_, e) => (
        <Flex gap={SPACE.xs}>
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => setDangSua(e)}>
            {L.edit}
          </Button>
          {e.corrected ? (
            <Button type="link" size="small" icon={<HistoryOutlined />} onClick={() => setXemLichSu(e)}>
              {L.history}
            </Button>
          ) : null}
        </Flex>
      ),
    },
  ];

  return (
    <>
      <DataTable<PresenceEvent> rowKey="id" columns={columns} dataSource={events} pageSize={20} emptyDescription={L.empty} />
      {dangSua ? (
        <EditEventModal
          key={dangSua.id}
          event={dangSua}
          submitting={sua.isPending}
          onCancel={() => setDangSua(null)}
          onSubmit={(body) =>
            sua.mutate(
              { eventId: dangSua.id, body },
              {
                onSuccess: () => {
                  setDangSua(null);
                  message.success(L.editDone);
                },
                onError: (err) => message.error(apiErrorMessage(err, L.editFailed)),
              },
            )
          }
        />
      ) : null}
      <LichSu ev={xemLichSu} onClose={() => setXemLichSu(null)} />
    </>
  );
}
