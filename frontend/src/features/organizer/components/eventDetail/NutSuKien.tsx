/*
 * Nut thao tac tren su kien: Sua, Cong bo, Xoa ban nhap.
 * An/hien theo quyen duoc tinh tu eventAccess.
 */
import { useState } from 'react';
import { App, Button, Flex, Typography } from 'antd';
import { HistoryOutlined, DeleteOutlined, EditOutlined, LockOutlined, SendOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { EVENT_STATUS } from '@/shared/constants/events';
import { useNow } from '@/shared/hooks/useNow';
import type { Event } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { coTheCongBo } from '@/shared/utils/events';
import type { EventPermissions } from '@/shared/utils/eventAccess';
import { MOVEMENT_LOG_LABEL, EVENT_DETAIL_LABEL as L } from '../../constants/labels';
import { useDeleteEvent, usePublishEvent } from '../../hooks/useEvents';

export function NutSuKien({
  event,
  permissions,
}: {
  event: Event;
  permissions: EventPermissions;
}) {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const congBo = usePublishEvent(event.id);
  const xoa = useDeleteEvent(event.id);
  const [hoi, setHoi] = useState(false);
  const [hoiXoa, setHoiXoa] = useState(false);
  const now = useNow();
  const laNhap = event.status === EVENT_STATUS.DRAFT;
  const quaGio = laNhap && !coTheCongBo(event, now);

  // Nhat ky ra/vao (docs/09 muc 5b): moi nguoi trong ban to chuc xem duoc, khi su kien da cong bo.
  const coNhatKy = !laNhap;
  const coNut =
    coNhatKy ||
    (permissions.canEditEvent && event.status !== EVENT_STATUS.ENDED) ||
    (permissions.canDeleteDraft && laNhap) ||
    (permissions.canPublishEvent && laNhap);

  if (!coNut) return null;

  return (
    <Flex vertical gap={SPACE.xs} align="flex-end">
      <Flex gap={SPACE.sm} wrap justify="flex-end">
        {coNhatKy ? (
          <Button icon={<HistoryOutlined />} onClick={() => navigate(`/organizer/events/${event.id}/movements`)}>
            {MOVEMENT_LOG_LABEL.openButton}
          </Button>
        ) : null}
        {permissions.canEditEvent && event.status !== EVENT_STATUS.ENDED ? (
          <Button icon={<EditOutlined />} onClick={() => navigate(`/organizer/events/${event.id}/edit`)}>
            {L.edit}
          </Button>
        ) : null}
        {permissions.canDeleteDraft && laNhap ? (
          <Button danger icon={<DeleteOutlined />} onClick={() => setHoiXoa(true)}>
            {L.deleteDraft}
          </Button>
        ) : null}
        {permissions.canPublishEvent && laNhap ? (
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
      {quaGio && permissions.canPublishEvent ? (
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

