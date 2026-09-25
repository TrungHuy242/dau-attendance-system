import { useState } from 'react';
import { App, Card, Flex, Select, Switch, Typography } from 'antd';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import type { Session } from '@/shared/schemas';
import { FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { PRESENCE_LABEL as L } from '../../constants/labels';
import { useTogglePresenceTracking } from '../../hooks/usePresence';
import { useRooms } from '../../hooks/useRooms';

const PHONG_WIDTH = 220;

/**
 * UC-21 — bat/tat theo doi ra/vao GIUA buoi dang mo (Phu luc A.11). Chi hien voi buoi
 * OPEN. Tat co hop thoai xac nhan: khoang dang mo dong ngay, khong hoan tac duoc.
 * Buoi chua co phong thi bat phai chon phong da cau hinh vach ao; may chu van chan 422.
 */
export function TrackingSwitch({ session }: { session: Session }) {
  const { message } = App.useApp();
  const phong = useRooms();
  const doi = useTogglePresenceTracking(session);
  const [chonPhong, setChonPhong] = useState<string | null>(session.roomId);
  const [hoiTat, setHoiTat] = useState(false);

  const gui = (enabled: boolean) =>
    doi.mutate(enabled ? { enabled, roomId: chonPhong } : { enabled }, {
      onSuccess: () => {
        setHoiTat(false);
        message.success(enabled ? L.trackingDoneOn : L.trackingDoneOff);
      },
      onError: (e) => {
        setHoiTat(false);
        message.error(apiErrorMessage(e, L.trackingFailed));
      },
    });

  return (
    <Card size="small" title={L.trackingTitle}>
      <Flex vertical gap={SPACE.sm}>
        <Flex gap={SPACE.base} align="center" wrap>
          <Flex gap={SPACE.sm} align="center">
            <Switch
              checked={session.presenceTrackingEnabled}
              loading={doi.isPending}
              disabled={!session.presenceTrackingEnabled && !chonPhong}
              aria-label={L.trackingTitle}
              onChange={(bat) => (bat ? gui(true) : setHoiTat(true))}
            />
            <Typography.Text>{session.presenceTrackingEnabled ? L.trackingOn : L.trackingOff}</Typography.Text>
          </Flex>
          <Flex gap={SPACE.sm} align="center">
            <Typography.Text type="secondary">{L.trackingRoom}</Typography.Text>
            <Select
              value={chonPhong ?? undefined}
              placeholder={L.trackingRoomPlaceholder}
              // Dang bat thi khong doi phong giua chung: tat roi moi chon lai.
              disabled={session.presenceTrackingEnabled}
              loading={phong.isPending}
              onChange={(v: string) => setChonPhong(v)}
              style={{ minWidth: PHONG_WIDTH }}
              options={(phong.data ?? []).map((r) => ({ value: r.roomId, label: r.name, disabled: !r.hasCameraConfig }))}
            />
          </Flex>
        </Flex>
        <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
          {L.trackingHint}
        </Typography.Text>
      </Flex>
      <ConfirmDialog
        open={hoiTat}
        title={L.trackingOffTitle}
        content={L.trackingOffContent}
        okText={L.trackingOffOk}
        confirmLoading={doi.isPending}
        onCancel={() => setHoiTat(false)}
        onConfirm={() => gui(false)}
      />
    </Card>
  );
}
