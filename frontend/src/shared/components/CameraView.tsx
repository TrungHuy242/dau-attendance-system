import { Button, Flex, Spin, Typography } from 'antd';
import { CameraOutlined, ReloadOutlined } from '@ant-design/icons';
import { CAMERA_ERROR_TEXT, CAMERA_TEXT } from '@/shared/constants/camera';
import type { CameraHandle } from '@/shared/hooks/useCamera';
import { FONT_SIZE, PALETTE, RADIUS, SPACE } from '@/shared/theme/tokens';

/** Khung 4:3, rong toi da bang hang so nay — cung tien le `CARD_WIDTH` cua LoginPage. */
const KHUNG_RONG = 480;

/**
 * Khung camera dung chung cho S-29 va S-23.
 *
 * The <video> LUON duoc render, ke ca khi dang xin quyen hay dang loi — chi an
 * di. `useCamera` gan stream vao `videoRef` ngay khi `getUserMedia` tra ve; neu
 * luc do the video chua ton tai thi stream mat cho gan va man hinh den mai.
 *
 * KHONG lat guong. GV doi chieu mat nguoi voi anh tren the sinh vien, ma anh
 * the thi khong lat — xem mot ban lat nguoc la lam kho chinh viec doi chieu.
 */
export function CameraView({ camera }: { camera: CameraHandle }) {
  const { videoRef, state, retry } = camera;

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: KHUNG_RONG,
        aspectRatio: '4 / 3',
        background: PALETTE.bgMuted,
        border: `1px solid ${PALETTE.border}`,
        borderRadius: RADIUS.lg,
        overflow: 'hidden',
      }}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        aria-label="Hình ảnh trực tiếp từ camera"
        style={{
          width: '100%',
          height: '100%',
          /**
           * `contain`, KHONG `cover`. `cover` cat hai mep cua khung 16:9 cho vua
           * hop 4:3, trong khi anh gui len may chu la NGUYEN khung — nguoi dung o
           * mep khong hien tren hinh truc tiep nhung van nam trong anh gui di.
           * Lo ra nho anh xem truoc cua S-29. Thay gi thi gui dung cai do.
           */
          objectFit: 'contain',
          display: state.kind === 'active' ? 'block' : 'none',
        }}
      />

      {state.kind === 'requesting' ? (
        <Flex vertical align="center" justify="center" gap={SPACE.sm} style={{ position: 'absolute', inset: 0 }}>
          <Spin />
          <Typography.Text type="secondary">{CAMERA_TEXT.requesting}</Typography.Text>
        </Flex>
      ) : null}

      {state.kind === 'error' ? (
        <Flex
          vertical
          align="center"
          justify="center"
          gap={SPACE.sm}
          style={{ position: 'absolute', inset: 0, padding: SPACE.lg, textAlign: 'center' }}
        >
          <CameraOutlined style={{ fontSize: FONT_SIZE.xxl, color: PALETTE.error }} />
          <Typography.Text strong>{CAMERA_ERROR_TEXT[state.error].title}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
            {CAMERA_ERROR_TEXT[state.error].hint}
          </Typography.Text>
          <Button icon={<ReloadOutlined />} onClick={retry}>
            {CAMERA_TEXT.retry}
          </Button>
        </Flex>
      ) : null}
    </div>
  );
}
