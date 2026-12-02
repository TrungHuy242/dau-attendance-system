import { Button, ConfigProvider, Flex, Segmented, Typography } from 'antd';
import { LoginOutlined, LogoutOutlined, MobileOutlined } from '@ant-design/icons';
import { ATTENDANCE_STATUS, MOVEMENT_DIRECTION, type MovementDirection } from '@/shared/constants/attendance';
import type { AttendanceRecord } from '@/shared/schemas';
import { congTacTheme } from '@/shared/theme/antdTheme';
import { FONT, FONT_SIZE, PALETTE, SPACE, STROKE } from '@/shared/theme/tokens';
import { RECOGNITION_LABEL as L } from '../../constants/labels';
import { DoorLabel } from './DoorLabel';

interface Props {
  direction: MovementDirection;
  records: AttendanceRecord[];
  /** Phien khoa han: khong doi huong duoc nua. */
  disabled: boolean;
  /**
   * Su kien da ket thuc, phien da tu dong nhung con trong gio gia han check-out (docs/09): chi con
   * huong RA. Gia tri la gio het han "HH:mm" de ghi ly do bang chu (khoa kem ly do, nhu BR-11).
   */
  outOnlyUntil: string | null;
  onChange: (d: MovementDirection) => void;
  /** Phien co check-out khong (BR-79). Tat: khong cong tac VAO / RA, chi mot so "Da check-in". */
  checkoutEnabled: boolean;
  /** Mo hop "Tram dien thoai" (docs/09 muc 3). Khong truyen = an nut. */
  onOpenStations?: () => void;
}

/** Dem tu BANG trong cache (da chen ban ghi sau moi luot), khong doi `stats` cua phien tai lai. */
function demRaVao(records: AttendanceRecord[]) {
  const coMat = records.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT);
  const dangTrong = coMat.filter((r) => r.inside).length;
  return { vao: coMat.length, dangTrong, daRa: coMat.length - dangTrong };
}

const so = (n: number) => (
  <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums', fontSize: FONT_SIZE.xl }}>{n}</span>
);

/**
 * Thanh tram camera cua MH-23 (docs/09 muc 3): tram nay la cua VAO hay cua RA, va ba con so
 * Da vao / Dang trong hoi truong / Da ra. Phien chi check-in (BR-79): nhan CUA VAO co dinh + mot so Da check-in.
 * Huong la TRANG THAI MAY (Zustand), noi goi giu.
 * Moi huong co CHU + BIEU TUONG rieng — khong phan biet chi bang mau (CLAUDE.md muc 11).
 */
export function StationBar({ direction, records, disabled, outOnlyUntil, onChange, checkoutEnabled, onOpenStations }: Props) {
  const d = demRaVao(records);
  return (
    <Flex
      align="center"
      justify="space-between"
      gap={SPACE.base}
      wrap
      style={{ borderBottom: `${STROKE.hairline}px solid ${PALETTE.border}`, paddingBottom: SPACE.sm }}
    >
      <Flex align="center" gap={SPACE.sm} wrap>
        <Typography.Text type="secondary">{L.stationLabel}</Typography.Text>
        {/*
          design.md muc 2: "o chon / cong tac bat" dung primary + primaryBg, khong do bong. Cuc bo o day (khong doi
          theme chung): tram cong khai can thay ngay dang la cua VAO hay cua RA.
        */}
        {checkoutEnabled ? (
          <ConfigProvider theme={congTacTheme}>
            <Segmented<MovementDirection>
              size="large"
              value={direction}
              disabled={disabled}
              onChange={onChange}
              options={[
                {
                  value: MOVEMENT_DIRECTION.IN,
                  label: L.stationIn,
                  icon: <LoginOutlined />,
                  disabled: outOnlyUntil !== null,
                },
                { value: MOVEMENT_DIRECTION.OUT, label: L.stationOut, icon: <LogoutOutlined /> },
              ]}
            />
          </ConfigProvider>
        ) : (
          // BR-79: phien chi check-in — khong co gi de chon, chi ghi ro tram nay la cua VAO.
          <DoorLabel direction={MOVEMENT_DIRECTION.IN} />
        )}
        {onOpenStations ? (
          <Button icon={<MobileOutlined />} disabled={disabled} onClick={onOpenStations}>
            {L.stationsButton}
          </Button>
        ) : null}
        {outOnlyUntil ? (
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
            {L.stationOutOnly(outOnlyUntil)}
          </Typography.Text>
        ) : null}
      </Flex>
      <Flex align="baseline" gap={SPACE.base} wrap aria-live="polite">
        {checkoutEnabled ? (
          <>
            <span>
              {L.countIn} {so(d.vao)}
            </span>
            <span>
              {L.countInside} {so(d.dangTrong)}
            </span>
            <span>
              {L.countOut} {so(d.daRa)}
            </span>
          </>
        ) : (
          <span>
            {L.countCheckedIn} {so(d.vao)}
          </span>
        )}
      </Flex>
    </Flex>
  );
}
