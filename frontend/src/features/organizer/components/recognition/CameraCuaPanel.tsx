import { useState } from 'react';
import { Flex, Switch, Typography } from 'antd';
import { MOVEMENT_DIRECTION, type MovementDirection } from '@/shared/constants/attendance';
import { STATION_STATUS } from '@/shared/constants/station';
import type { RecognizeResponse, Session } from '@/shared/schemas';
import { FONT_SIZE, PALETTE, RADIUS, SPACE, STROKE } from '@/shared/theme/tokens';
import { RECOGNITION_LABEL as L } from '../../constants/labels';
import { useXemLuongTram } from '@/shared/api/previewSocket';
import { useStations } from '../../hooks/useStations';
import { DoorLabel } from './DoorLabel';
import { LiveRecognition } from './LiveRecognition';
import { CheckoutToggle } from './CheckoutToggle';
import { LivenessControls } from './LivenessControls';
import { RecognitionBanner } from './RecognitionBanner';
import type { BannerView } from './bannerView';
import { StationCameraTile } from './StationCameraTile';

/** Ti le moi o camera trong luoi: 16:9 de hai o + banner vua mot man 1440x900 (4:3 day banner ra ngoai). */
const TI_LE_O = '16 / 9';

/** Danh sach tram (online + ket qua moi nhat) lam moi nhanh hon hop "Tram dien thoai" khi dang o man check-in. */
const NHIP_TRAM_MS = 2000;

interface Props {
  sessionId: string;
  session: Session;
  /** Huong hien tai cua camera laptop (cong tac VAO / RA). */
  direction: MovementDirection;
  canSetLiveness: boolean;
  onResponse: (r: RecognizeResponse) => void;
  /** Bo cuc doc (dien thoai): chi camera cua chinh may, khong luoi. */
  doc: boolean;
  /** Ket qua nhan dien cua CAMERA LAPTOP. Luoi: nam trong o cua laptop, co gon (chu banner to se day ra ngoai man). */
  banner: BannerView;
}

/**
 * Khu camera cua MH-23 (docs/09 muc 3.4-3.6, N10-N11):
 * - Cong tac "Co check-out" (BR-79, mac dinh tat = chi check-in) + che do chong gia mao theo tung cua (Truong ban doi).
 * - O dien thoai: luong hinh truc tiep qua WebSocket, du phong hoi khung moi giay.
 * - "Camera laptop" bat / tat: tat thi laptop CHI GIAM SAT, chay duoc kieu 2 dien thoai lam 2 cua.
 * - Co tram dien thoai dang chay (hoac laptop chi giam sat) -> LUOI: moi camera mot o, ghi ro CUA VAO / CUA RA.
 *   Chua co tram nao -> giu nguyen bo cuc cu (mot camera lon).
 */
export function CameraCuaPanel({ sessionId, session, direction, canSetLiveness, onResponse, doc, banner }: Props) {
  const [camLaptop, setCamLaptop] = useState(true);
  const tram = useStations(sessionId, !doc, NHIP_TRAM_MS);
  const dangChay = (tram.data ?? []).filter((t) => t.status === STATION_STATUS.ACTIVE);
  const luoi = !doc && (dangChay.length > 0 || !camLaptop);
  const cheDo = (d: MovementDirection) => (d === MOVEMENT_DIRECTION.OUT ? session.livenessModeOut : session.livenessModeIn);
  // BR-78: luong hinh truc tiep (~10 hinh / giay) qua WebSocket khi co tram dang chay; o tram tu du phong hoi 1 hinh / giay.
  const anhTrucTiep = useXemLuongTram(sessionId, luoi && dangChay.length > 0);

  const camMay = <LiveRecognition sessionId={sessionId} onResponse={onResponse} aspectRatio={luoi ? TI_LE_O : doc ? '3 / 4' : '16 / 9'} />;

  return (
    <Flex vertical gap={SPACE.sm} style={{ minWidth: 0 }}>
      <Flex align="center" justify="space-between" gap={SPACE.base} wrap>
        <Flex align="center" gap={SPACE.lg} wrap>
          <CheckoutToggle sessionId={sessionId} enabled={session.checkoutEnabled} canEdit={canSetLiveness} />
          <LivenessControls
            sessionId={sessionId}
            modeIn={session.livenessModeIn}
            modeOut={session.livenessModeOut}
            canEdit={canSetLiveness}
            showOut={session.checkoutEnabled}
          />
        </Flex>
        {doc ? null : (
          <Flex align="center" gap={SPACE.xs}>
            <Switch size="small" checked={camLaptop} onChange={setCamLaptop} aria-label={L.laptopCamera} />
            <Typography.Text>{camLaptop ? L.laptopCamera : L.laptopCameraOff}</Typography.Text>
          </Flex>
        )}
      </Flex>

      {!luoi ? (
        camLaptop ? (
          <>
            {camMay}
            <RecognitionBanner view={banner} compact={doc} />
          </>
        ) : null
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: SPACE.base }}>
          {camLaptop ? (
            <Flex
              vertical
              style={{ border: `${STROKE.hairline}px solid ${PALETTE.border}`, borderRadius: RADIUS.lg, overflow: 'hidden', minWidth: 0 }}
            >
              <Flex align="center" justify="space-between" gap={SPACE.sm} style={{ padding: `${SPACE.sm}px ${SPACE.md}px` }}>
                <DoorLabel direction={direction} />
                <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
                  {L.tileLaptop}
                </Typography.Text>
              </Flex>
              {camMay}
              <div style={{ padding: SPACE.sm }}>
                <RecognitionBanner view={banner} compact />
              </div>
            </Flex>
          ) : null}
          {dangChay.map((t) => (
            <StationCameraTile key={t.id} sessionId={sessionId} station={t} livenessMode={cheDo(t.direction)} liveUrl={anhTrucTiep[t.id]} />
          ))}
          {!camLaptop && dangChay.length === 0 ? (
            <Typography.Text type="secondary" style={{ gridColumn: '1 / -1' }}>
              {L.camerasEmpty}
            </Typography.Text>
          ) : null}
        </div>
      )}
    </Flex>
  );
}
