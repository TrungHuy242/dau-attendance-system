import { Button, Flex, Typography } from 'antd';
import {
  CaretRightOutlined,
  EditOutlined,
  PauseOutlined,
  PoweroffOutlined,
  SoundOutlined,
} from '@ant-design/icons';
import { FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { RECOGNITION_LABEL as L } from '../../constants/labels';

interface Props {
  paused: boolean;
  /** LOCKED: moi nut tru "Ket thuc" / "Sang xac nhan" deu vo nghia. */
  locked: boolean;
  /** Phien da dong (tram RA dang trong gio gia han, docs/09): khong con "Ket thuc phien". */
  endDisabled?: boolean;
  /** Nut thu cong doi theo huong tram: "Check-in thu cong" / "Check-out thu cong". */
  manualLabel?: string;
  soundOn: boolean;
  ending: boolean;
  onTogglePause: () => void;
  onManual: () => void;
  onToggleSound: () => void;
  onEnd: () => void;
}

/**
 * Thanh dieu khien cua nguoi quan ly — duoi cung.
 * Am thanh bat/tat hien bang CHU, khong chi bang bieu tuong gach cheo.
 */
export function ControlBar({
  paused,
  locked,
  endDisabled = false,
  manualLabel = L.manual,
  soundOn,
  ending,
  onTogglePause,
  onManual,
  onToggleSound,
  onEnd,
}: Props) {
  return (
    <Flex
      align="center"
      justify="space-between"
      gap={SPACE.sm}
      wrap
      style={{ borderTop: `1px solid ${PALETTE.border}`, paddingTop: SPACE.md }}
    >
      <Flex align="center" gap={SPACE.sm} wrap>
        <Button
          type={paused ? 'primary' : 'default'}
          icon={paused ? <CaretRightOutlined /> : <PauseOutlined />}
          disabled={locked}
          onClick={onTogglePause}
        >
          {paused ? L.resume : L.pause}
        </Button>
        <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
          {L.spaceHint}
        </Typography.Text>
        <Button icon={<EditOutlined />} disabled={locked} onClick={onManual}>
          {manualLabel}
        </Button>
        <Button icon={<SoundOutlined />} aria-pressed={soundOn} onClick={onToggleSound}>
          {soundOn ? L.soundOn : L.soundOff}
        </Button>
      </Flex>
      {/*
        KHONG `danger`: nut nay luon hien tren thanh dieu khien, ma dai mau am danh
        rieng cho ngu nghia trang thai (CLAUDE.md muc 11). Lop chan la ConfirmDialog.
      */}
      <Button icon={<PoweroffOutlined />} loading={ending} disabled={locked || endDisabled} onClick={onEnd}>
        {L.end}
      </Button>
    </Flex>
  );
}
