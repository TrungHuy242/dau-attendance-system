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
  soundOn: boolean;
  ending: boolean;
  onTogglePause: () => void;
  onManual: () => void;
  onToggleSound: () => void;
  onEnd: () => void;
}

/**
 * Thanh dieu khien cua GV — duoi cung (dac ta muc 3, muc 10).
 * Am thanh bat/tat hien bang CHU, khong chi bang bieu tuong gach cheo.
 */
export function ControlBar({ paused, locked, soundOn, ending, onTogglePause, onManual, onToggleSound, onEnd }: Props) {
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
          {L.manual}
        </Button>
        <Button icon={<SoundOutlined />} aria-pressed={soundOn} onClick={onToggleSound}>
          {soundOn ? L.soundOn : L.soundOff}
        </Button>
      </Flex>
      {/*
        KHONG `danger`: nut nay luon hien tren thanh dieu khien, ma dai mau am danh
        rieng cho ngu nghia trang thai (CLAUDE.md muc 11). Lop chan la ConfirmDialog.
      */}
      <Button icon={<PoweroffOutlined />} loading={ending} disabled={locked} onClick={onEnd}>
        {L.end}
      </Button>
    </Flex>
  );
}
