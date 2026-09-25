/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * S-30 — Cau hinh camera & vach ao (UC-20, file 02 muc 3.2). Phong nao chua co
 * cau hinh thi chua mo duoc buoi co theo doi ra/vao o phong do (Phu luc A.11), nen
 * man hinh nay di TRUOC S-27 Timeline.
 *
 * Trang thai: chua chon phong · dang tai · loi + thu lai · RONG (404 = phong chua
 * co cau hinh -> form mac dinh de tao moi) · co du lieu.
 */
import { Alert, Flex, Form, Select, Skeleton, Typography } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { FONT_SIZE, PALETTE, RADIUS, SPACE, STROKE } from '@/shared/theme/tokens';
import { CameraConfigForm } from '../components/cameraConfig/CameraConfigForm';
import { CAMERA_CONFIG_LABEL as L } from '../constants/labels';
import { useCameraConfig } from '../hooks/useCameraConfig';
import { useRooms } from '../hooks/useRooms';

/** Khung cho mang dung hinh dang form that: khung ve 16:9 ben trai, cot truong ben phai. */
function KhungCho() {
  return (
    <Flex gap={SPACE.lg} wrap>
      {/*
        Khung 16:9 tinh, KHONG dung Skeleton.Node: phan tu do tu dat kich thuoc co
        dinh, cho `height: auto` thi no co ve 0 va trang thai dang tai hien ra trong.
      */}
      <div
        aria-hidden
        style={{
          flex: '2 1 480px',
          minWidth: 0,
          aspectRatio: '16 / 9',
          background: PALETTE.bgMuted,
          border: `${STROKE.hairline}px solid ${PALETTE.border}`,
          borderRadius: RADIUS.base,
        }}
      />
      <div style={{ flex: '1 1 280px', minWidth: 0 }}>
        <Skeleton active paragraph={{ rows: 8 }} />
      </div>
    </Flex>
  );
}

/** Du rong cho "C201 — chua cau hinh" tren mot dong. */
const ROOM_SELECT_WIDTH = 280;

export function CameraConfigPage() {
  const [params, setParams] = useSearchParams();
  const roomId = params.get('roomId')?.trim() || null;
  const phong = useRooms();
  const cauHinh = useCameraConfig(roomId);

  let than;
  if (phong.isError) {
    than = <ErrorState title={L.roomsError} description={L.errorDescription} onRetry={() => void phong.refetch()} />;
  } else if (roomId === null) {
    than = (
      <Flex vertical align="center" gap={SPACE.sm} style={{ paddingBlock: SPACE.xxl }}>
        <EmptyState description={L.pickTitle} />
        <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm, textAlign: 'center' }}>
          {L.pickHint}
        </Typography.Text>
      </Flex>
    );
  } else if (cauHinh.isError) {
    than = <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void cauHinh.refetch()} />;
  } else if (cauHinh.isPending) {
    than = <KhungCho />;
  } else {
    than = (
      <Flex vertical gap={SPACE.base}>
        {cauHinh.data === null ? (
          <Alert type="info" showIcon message={L.newTitle(roomId)} description={L.newDesc} />
        ) : null}
        <CameraConfigForm key={roomId} roomId={roomId} initial={cauHinh.data} />
      </Flex>
    );
  }

  return (
    <>
      <PageHeader title={L.pageTitle} description={L.pageDescription} />
      {/* O CHON phong (Phu luc A.15). Ma phong nam tren duong dan: F5 van giu. */}
      <Form layout="inline" component="div" style={{ marginBottom: SPACE.lg }}>
        <Form.Item label={L.roomId}>
          <Select
            value={roomId ?? undefined}
            onChange={(v: string) => setParams({ roomId: v })}
            placeholder={L.roomIdPlaceholder}
            loading={phong.isPending}
            style={{ minWidth: ROOM_SELECT_WIDTH }}
            options={(phong.data ?? []).map((r) => ({
              value: r.roomId,
              label: r.hasCameraConfig ? r.name : `${r.name} — ${L.notConfigured}`,
            }))}
          />
        </Form.Item>
      </Form>
      {than}
    </>
  );
}
