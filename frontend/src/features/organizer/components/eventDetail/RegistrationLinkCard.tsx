import { useRef } from 'react';
import { App, Button, Card, Flex, Input, QRCode } from 'antd';
import { CopyOutlined, DownloadOutlined, ExportOutlined } from '@ant-design/icons';
import { EVENT_STATUS } from '@/shared/constants/events';
import { registrationLinkOf } from '@/shared/constants/registration';
import type { Event } from '@/shared/schemas';
import { FONT, PALETTE, SPACE } from '@/shared/theme/tokens';
import { REG_LINK_LABEL as L } from '../../constants/labels';

/** Canh ma QR tren man hinh; anh tai ve phong to gap 4 de in poster van net. */
const QR_SIZE = 168;
const QR_TAI_VE_SIZE = QR_SIZE * 4;
/**
 * Vien trang quanh ma khi tai ve ("quiet zone") — thieu vien, may quet tren dien thoai hay khong bat duoc
 * ma in sat mep giay / slide. 4 o module la muc toi thieu chuan QR khuyen dung; o day lay ~8% canh.
 */
const VIEN_TI_LE = 0.08;
/**
 * Be ngang nen cua cot link + nut: hep hon thi cot XUONG DUOI ma QR. Thieu muc nay cot bi bop con ~70px o man 320,
 * nut "Sao chep link" loi ra ngoai the (ra soat 25/11/2026).
 */
const COT_LINK_BASIS = 220;

/**
 * MH-22 — link + ma QR dang ky cua su kien (docs/05, BR-37). Chi hien khi su kien da cong bo va chua ket
 * thuc: ban nhap chua ai dang ky duoc, su kien da ket thuc thi link chi bao "khong nhan dang ky".
 */
export function RegistrationLinkCard({ event }: { event: Event }) {
  const { message } = App.useApp();
  const khungQr = useRef<HTMLDivElement>(null);

  if (event.status !== EVENT_STATUS.PUBLISHED && event.status !== EVENT_STATUS.ONGOING) return null;

  const link = registrationLinkOf(event.id);

  const saoChep = async () => {
    try {
      await navigator.clipboard.writeText(link);
      message.success(L.copied);
    } catch {
      // Trang mo qua HTTP thuong (khong phai localhost / HTTPS) thi trinh duyet chan clipboard.
      message.warning(L.copyFailed);
    }
  };

  const taiQr = () => {
    const goc = khungQr.current?.querySelector('canvas');
    if (!goc) return;
    const vien = Math.round(QR_TAI_VE_SIZE * VIEN_TI_LE);
    const anh = document.createElement('canvas');
    anh.width = QR_TAI_VE_SIZE + vien * 2;
    anh.height = QR_TAI_VE_SIZE + vien * 2;
    const ve = anh.getContext('2d');
    if (!ve) return;
    ve.fillStyle = PALETTE.bgContainer;
    ve.fillRect(0, 0, anh.width, anh.height);
    ve.imageSmoothingEnabled = false; // giu canh o vuong sac net khi phong to
    ve.drawImage(goc, vien, vien, QR_TAI_VE_SIZE, QR_TAI_VE_SIZE);
    const a = document.createElement('a');
    a.href = anh.toDataURL('image/png');
    a.download = `QR-dang-ky-${event.code}.png`;
    a.click();
  };

  return (
    <Card size="small" title={L.title}>
      <Flex gap={SPACE.lg} wrap align="center">
        <div ref={khungQr} aria-label={L.qrAlt(event.code)} role="img">
          <QRCode
            value={link}
            type="canvas"
            size={QR_SIZE}
            color={PALETTE.textPrimary}
            bgColor={PALETTE.bgContainer}
            errorLevel="M"
            bordered={false}
          />
        </div>
        <Flex vertical gap={SPACE.sm} style={{ flex: `1 1 ${COT_LINK_BASIS}px`, minWidth: 0 }}>
          <Input value={link} readOnly aria-label={L.title} style={{ fontFamily: FONT.mono }} onFocus={(e) => e.target.select()} />
          <Flex gap={SPACE.sm} wrap>
            <Button type="primary" icon={<CopyOutlined />} onClick={() => void saoChep()}>
              {L.copy}
            </Button>
            <Button icon={<DownloadOutlined />} onClick={taiQr}>
              {L.downloadQr}
            </Button>
            <Button type="link" icon={<ExportOutlined />} href={link} target="_blank" rel="noreferrer">
              {L.openForm}
            </Button>
          </Flex>
        </Flex>
      </Flex>
    </Card>
  );
}
