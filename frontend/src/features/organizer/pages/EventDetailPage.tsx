/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-22 — Chi tiet su kien. Thong tin, Sua / Cong bo, khoi phien check-in (BR-10, BR-11),
 * danh sach dang ky voi trang thai ho so khuon mat (BR-27).
 * Goi GET /events/:id, GET /events/:id/registrations, POST /events/:id/publish,
 * POST /events/:id/session.
 */
import { useState } from 'react';
import { App, Button, Card, Flex, Skeleton, Typography } from 'antd';
import { DeleteOutlined, EditOutlined, LeftOutlined, LockOutlined, SendOutlined } from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import { apiErrorMessage, apiErrorStatus } from '@/shared/api/axiosClient';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { ErrorState } from '@/shared/components/ErrorState';
import { EventStatusTag } from '@/shared/components/EventStatusTag';
import { PageHeader } from '@/shared/components/PageHeader';
import { EVENT_STATUS } from '@/shared/constants/events';
import { useNow } from '@/shared/hooks/useNow';
import type { Event } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { coTheCongBo } from '@/shared/utils/events';
import { CheckinActions } from '../components/eventDetail/CheckinActions';
import { EventInfoCard } from '../components/eventDetail/EventInfoCard';
import { RegistrationLinkCard } from '../components/eventDetail/RegistrationLinkCard';
import { RegistrationTable } from '../components/eventDetail/RegistrationTable';
import { EVENT_DETAIL_LABEL as L } from '../constants/labels';
import { useDeleteEvent, useEvent, usePublishEvent } from '../hooks/useEvents';

function NutSuKien({ event }: { event: Event }) {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const congBo = usePublishEvent(event.id);
  const xoa = useDeleteEvent(event.id);
  const [hoi, setHoi] = useState(false);
  const [hoiXoa, setHoiXoa] = useState(false);
  // Ban nhap qua gio bat dau thi may chu tu choi cong bo — khoa nut KEM ly do, nhu nut Mo phien.
  const now = useNow();
  const laNhap = event.status === EVENT_STATUS.DRAFT;
  const quaGio = laNhap && !coTheCongBo(event, now);

  return (
    <Flex vertical gap={SPACE.xs} align="flex-end">
      <Flex gap={SPACE.sm} wrap justify="flex-end">
        {event.status !== EVENT_STATUS.ENDED ? (
          <Button icon={<EditOutlined />} onClick={() => navigate(`/organizer/events/${event.id}/edit`)}>
            {L.edit}
          </Button>
        ) : null}
        {laNhap ? (
          <Button danger icon={<DeleteOutlined />} onClick={() => setHoiXoa(true)}>
            {L.deleteDraft}
          </Button>
        ) : null}
        {laNhap ? (
          <Button
            type="primary"
            icon={quaGio ? <LockOutlined /> : <SendOutlined />}
            disabled={quaGio}
            onClick={() => setHoi(true)}
          >
            {L.publish}
          </Button>
        ) : null}
      </Flex>
      {quaGio ? (
        <Typography.Text type="secondary" id="cong-bo-khoa">
          {L.publishPastStart}
        </Typography.Text>
      ) : null}
      <ConfirmDialog
        open={hoiXoa}
        title={L.deleteTitle}
        content={L.deleteContent}
        okText={L.deleteDraft}
        danger
        confirmLoading={xoa.isPending}
        onCancel={() => setHoiXoa(false)}
        onConfirm={() =>
          xoa.mutate(undefined, {
            onSuccess: () => {
              setHoiXoa(false);
              message.success(L.deleted);
              navigate('/organizer', { replace: true });
            },
            onError: (e) => {
              setHoiXoa(false);
              message.error(apiErrorMessage(e));
            },
          })
        }
      />
      <ConfirmDialog
        open={hoi}
        title={L.publishTitle}
        content={L.publishContent}
        okText={L.publish}
        confirmLoading={congBo.isPending}
        onCancel={() => setHoi(false)}
        onConfirm={() =>
          congBo.mutate(undefined, {
            onSuccess: () => {
              setHoi(false);
              message.success(L.published);
            },
            onError: (e) => {
              setHoi(false);
              message.error(apiErrorMessage(e));
            },
          })
        }
      />
    </Flex>
  );
}

export function EventDetailPage() {
  const { eventId = '' } = useParams();
  const navigate = useNavigate();
  const suKien = useEvent(eventId);

  const quayLai = (
    <Button type="link" size="small" style={{ paddingInline: 0 }} onClick={() => navigate('/organizer')}>
      <LeftOutlined /> {L.back}
    </Button>
  );

  if (suKien.isError) {
    const khongThay = [403, 404].includes(apiErrorStatus(suKien.error) ?? 0);
    return (
      <>
        {quayLai}
        <ErrorState
          title={khongThay ? L.notFoundTitle : L.errorTitle}
          description={khongThay ? L.notFoundDesc : apiErrorMessage(suKien.error, L.errorDescription)}
          onRetry={khongThay ? undefined : () => void suKien.refetch()}
        />
      </>
    );
  }
  if (suKien.isPending) {
    return (
      <>
        {quayLai}
        <Flex vertical gap={SPACE.base}>
          <Card size="small">
            <Skeleton active paragraph={{ rows: 3 }} />
          </Card>
          <Card size="small">
            <Skeleton active paragraph={{ rows: 6 }} />
          </Card>
        </Flex>
      </>
    );
  }

  const e = suKien.data;
  return (
    <>
      {quayLai}
      <PageHeader
        title={e.name}
        description={
          <Flex gap={SPACE.sm} align="center" wrap>
            <span>{e.code}</span>
            <EventStatusTag status={e.status} />
          </Flex>
        }
        extra={<NutSuKien event={e} />}
      />
      <Flex vertical gap={SPACE.base}>
        <EventInfoCard event={e} />
        <CheckinActions event={e} />
        <RegistrationLinkCard event={e} />
        <RegistrationTable eventId={e.id} isDraft={e.status === EVENT_STATUS.DRAFT} />
      </Flex>
    </>
  );
}
