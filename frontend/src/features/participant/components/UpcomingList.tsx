import { useState } from 'react';
import { App, Button, Card, Flex, List, Skeleton, Tag, Typography } from 'antd';
import { ClockCircleOutlined, LockOutlined, RightOutlined, SearchOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { Link, useNavigate } from 'react-router-dom';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { AddToCalendarButton } from '@/shared/components/AddToCalendarButton';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { EVENT_VENUE_TYPE_LABEL } from '@/shared/constants/events';
import { useNow } from '@/shared/hooks/useNow';
import type { MyRegistration } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { MY_EVENTS_LABEL as L } from '../constants/labels';
import { useCancelMyRegistration, useMyRegistrations } from '../hooks/useMe';
import { conHuyDuoc, demNguoc, sapToiCuaToi } from '../utils/upcoming';

const mono = { fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' } as const;
const NGAY_GIO = 'HH:mm DD/MM/YYYY';
/** Nhan dem nguoc: tong trung tinh — khong phai trang thai loi / canh bao nen khong dung dai mau am. */
const TAG_TRUNG_TINH = { color: PALETTE.slate, background: PALETTE.slateBg, borderColor: PALETTE.slateBorder, marginInlineEnd: 0 };

/**
 * MH-32 tab "Sap toi" — su kien da dang ky chua ket thuc: dem nguoc, han huy, Xem chi tiet / Them vao lich /
 * Huy dang ky ngay tren dong (phan hoi test tay 11/11/2026: truoc day khong tim ra cho huy).
 * Goi GET /me/registrations, DELETE /events/:id/registrations/me.
 */
export function UpcomingList() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const now = useNow();
  const q = useMyRegistrations();
  const huy = useCancelMyRegistration();
  const [dangHuy, setDangHuy] = useState<MyRegistration | null>(null);

  if (q.isError) {
    return <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void q.refetch()} />;
  }
  if (q.isPending) {
    return (
      <Card size="small">
        <Skeleton active paragraph={{ rows: 4 }} />
      </Card>
    );
  }
  const rows = sapToiCuaToi(q.data);
  if (rows.length === 0) {
    return (
      <Card size="small">
        <EmptyState description={L.upcomingEmpty} />
        <Flex justify="center">
          <Button icon={<SearchOutlined />} onClick={() => navigate('/events?upcoming=true')}>
            {L.findEvents}
          </Button>
        </Flex>
      </Card>
    );
  }

  return (
    <Card size="small" styles={{ body: { paddingBlock: 0 } }}>
      <List
        dataSource={rows}
        renderItem={(r) => {
          const e = r.event;
          const huyDuoc = conHuyDuoc(e, now);
          return (
            <List.Item key={r.registrationId} data-dong-sap-toi={e.code}>
              <Flex vertical gap={SPACE.xs} style={{ width: '100%', minWidth: 0 }}>
                <Flex gap={SPACE.sm} align="center" wrap>
                  <Tag icon={<ClockCircleOutlined />} style={TAG_TRUNG_TINH}>
                    {demNguoc(e, now)}
                  </Tag>
                  <Link to={`/events/${e.id}`} style={{ overflowWrap: 'anywhere' }}>
                    {e.name}
                  </Link>
                </Flex>
                <Typography.Text style={mono}>
                  {dayjs(e.startsAt).format(NGAY_GIO)} – {dayjs(e.endsAt).format('HH:mm')}
                </Typography.Text>
                <Typography.Text type="secondary">
                  {e.venueName} · {EVENT_VENUE_TYPE_LABEL[e.venueType]}
                </Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
                  {huyDuoc ? (
                    <>
                      {L.cancelUntil}{' '}
                      <span style={mono}>{dayjs(e.registrationDeadline).format(NGAY_GIO)}</span>
                    </>
                  ) : (
                    <>
                      <LockOutlined /> {L.cancelLocked}
                    </>
                  )}
                </Typography.Text>
                <Flex gap={SPACE.sm} wrap style={{ marginTop: SPACE.xs }}>
                  <Button size="small" onClick={() => navigate(`/events/${e.id}`)}>
                    {L.detail} <RightOutlined />
                  </Button>
                  <AddToCalendarButton event={e} size="small" />
                  {huyDuoc ? (
                    <Button size="small" danger onClick={() => setDangHuy(r)}>
                      {L.cancel}
                    </Button>
                  ) : null}
                </Flex>
              </Flex>
            </List.Item>
          );
        }}
      />
      <ConfirmDialog
        open={dangHuy !== null}
        title={L.cancelTitle}
        content={dangHuy ? L.cancelContent(dangHuy.event.name) : ''}
        okText={L.cancel}
        danger
        confirmLoading={huy.isPending}
        onCancel={() => setDangHuy(null)}
        onConfirm={() => {
          if (!dangHuy) return;
          huy.mutate(dangHuy.event.id, {
            onSuccess: () => {
              setDangHuy(null);
              message.success(L.cancelled);
            },
            onError: (err) => {
              setDangHuy(null);
              message.error(apiErrorMessage(err));
            },
          });
        }}
      />
    </Card>
  );
}
