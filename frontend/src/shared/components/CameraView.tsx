import { useEffect, useRef, useState } from 'react';
import { Button, Flex, Spin, Typography } from 'antd';
import { CameraOutlined, ReloadOutlined } from '@ant-design/icons';
import { CAMERA_ERROR_TEXT, CAMERA_TEXT, type CenterZone } from '@/shared/constants/camera';
import type { CameraHandle } from '@/shared/hooks/useCamera';
import { PALETTE, RADIUS, SPACE, FONT_SIZE } from '@/shared/theme/tokens';
import { guideRectOnScreen, type Rect } from '@/shared/utils/camera';

/** Khung 4:3, rong toi da bang hang so nay — cung tien le `CARD_WIDTH` cua LoginPage. */
const KHUNG_RONG = 480;
/** Net khung huong dan — hairline gap doi, du thay tren nen video ma khong la "vien day". */
const NET_KHUNG = 2;

interface Props {
  camera: CameraHandle;
  /**
   * Lat guong NHU CAMERA SELFIE — MH-23, noi nguoi tham gia nhin chinh minh.
   * Anh xem truoc (MH-31) KHONG lat: anh gui di la anh that, khong phai anh guong.
   * Chi lat PHAN HIEN THI; khung gui may chu van la khung goc (xem useCamera).
   */
  mirror?: boolean;
  /**
   * Ve khung huong dan dung bang vung trung tam may chu dung de loc (luat 2
   * luat 2). Truyen CHINH hang so `CENTER_ZONE`, khong tu dat so.
   */
  guideZone?: CenterZone;
  maxWidth?: number;
  aspectRatio?: string;
}

/**
 * Khung camera dung chung cho MH-31 va MH-23.
 *
 * The <video> LUON duoc render, ke ca khi dang xin quyen hay dang loi — chi an
 * di. `useCamera` gan stream vao `videoRef` ngay khi `getUserMedia` tra ve; neu
 * luc do the video chua ton tai thi stream mat cho gan va man hinh den mai.
 */
export function CameraView({ camera, mirror = false, guideZone, maxWidth = KHUNG_RONG, aspectRatio = '4 / 3' }: Props) {
  const { videoRef, state, retry } = camera;
  const hopRef = useRef<HTMLDivElement | null>(null);
  const [khung, setKhung] = useState<Rect | null>(null);

  /**
   * Tinh khung huong dan theo ANH THAT sau `object-fit: contain`, khong theo the
   * video: contain de lai dai trong, ve theo the la lech dung bang be rong dai do.
   * Tinh lai khi hop doi kich thuoc HOAC video doi do phan giai.
   */
  useEffect(() => {
    if (!guideZone) return;
    const hop = hopRef.current;
    const video = videoRef.current;
    if (!hop || !video) return;

    const tinh = () => {
      if (video.videoWidth === 0) return setKhung(null);
      setKhung(
        guideRectOnScreen(
          { width: hop.clientWidth, height: hop.clientHeight },
          { width: video.videoWidth, height: video.videoHeight },
          guideZone,
        ),
      );
    };
    const ro = new ResizeObserver(tinh);
    ro.observe(hop);
    video.addEventListener('loadedmetadata', tinh);
    video.addEventListener('resize', tinh);
    tinh();
    return () => {
      ro.disconnect();
      video.removeEventListener('loadedmetadata', tinh);
      video.removeEventListener('resize', tinh);
    };
  }, [guideZone, videoRef, state.kind]);

  return (
    <div
      ref={hopRef}
      style={{
        position: 'relative',
        width: '100%',
        maxWidth,
        aspectRatio,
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
           * Lo ra nho anh xem truoc cua man gui khuon mat. Thay gi thi gui dung cai do.
           */
          objectFit: 'contain',
          transform: mirror ? 'scaleX(-1)' : undefined,
          display: state.kind === 'active' ? 'block' : 'none',
        }}
      />

      {/*
        Khung huong dan. Vung trung tam DOI XUNG ngang, va dai trong cua `contain`
        cung doi xung, nen lat guong video KHONG can lat khung.
      */}
      {guideZone && khung && state.kind === 'active' ? (
        <div
          data-testid="khung-huong-dan"
          aria-hidden
          style={{
            position: 'absolute',
            left: khung.x,
            top: khung.y,
            width: khung.width,
            height: khung.height,
            border: `${NET_KHUNG}px dashed ${PALETTE.bgContainer}`,
            borderRadius: RADIUS.lg,
            pointerEvents: 'none',
          }}
        />
      ) : null}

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
