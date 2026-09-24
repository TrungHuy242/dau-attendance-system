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
import { useState } from 'react';
import { Alert, Button, Flex, Form, Input, Skeleton, Typography } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { FONT_SIZE, PALETTE, RADIUS, SPACE, STROKE } from '@/shared/theme/tokens';
import { CameraConfigForm } from '../components/cameraConfig/CameraConfigForm';
import { CAMERA_CONFIG_LABEL as L } from '../constants/labels';
import { useCameraConfig } from '../hooks/useCameraConfig';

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

export function CameraConfigPage() {
  const [params, setParams] = useSearchParams();
  const roomId = params.get('roomId')?.trim() || null;
  const [nhap, setNhap] = useState(roomId ?? '');
  const cauHinh = useCameraConfig(roomId);

  const mo = () => {
    const ma = nhap.trim();
    if (ma) setParams({ roomId: ma });
  };

  let than;
  if (roomId === null) {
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
      <Form layout="inline" onFinish={mo} style={{ marginBottom: SPACE.lg, rowGap: SPACE.sm }}>
        <Form.Item label={L.roomId}>
          <Input
            value={nhap}
            onChange={(e) => setNhap(e.target.value)}
            placeholder={L.roomIdPlaceholder}
            allowClear
            autoComplete="off"
          />
        </Form.Item>
        <Form.Item>
          <Button htmlType="submit" icon={<SearchOutlined />} disabled={!nhap.trim()}>
            {L.open}
          </Button>
        </Form.Item>
      </Form>
      {than}
    </>
  );
}
