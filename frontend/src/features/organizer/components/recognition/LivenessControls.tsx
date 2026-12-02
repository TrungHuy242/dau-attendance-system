import { App, Flex, Select, Tag, Tooltip, Typography } from 'antd';
import { SafetyCertificateOutlined, WarningOutlined } from '@ant-design/icons';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import {
  LIVENESS_MODE,
  LIVENESS_MODE_LABEL,
  MOVEMENT_DIRECTION,
  type LivenessMode,
  type MovementDirection,
} from '@/shared/constants/attendance';
import { SPACE } from '@/shared/theme/tokens';
import { RECOGNITION_LABEL as L } from '../../constants/labels';
import { useSetLiveness } from '../../hooks/useRecognitionSession';

/** Rong o chon che do — vua "Có động tác". */
const O_CHON = 140;

interface Props {
  sessionId: string;
  modeIn: LivenessMode;
  modeOut: LivenessMode;
  /** Chi Truong ban (BR-74). Nguoi khac chi thay trang thai — may chu cung chan. */
  canEdit: boolean;
  /** Phien chi check-in (BR-79): khong co cua RA nen khong hien chon che do cua RA. */
  showOut?: boolean;
}

/** Nhan che do: OFF dung mau canh bao (mau am chi danh cho canh bao, design.md), luon kem CHU + bieu tuong. */
export function LivenessModeTag({ mode }: { mode: LivenessMode }) {
  if (mode === LIVENESS_MODE.OFF) {
    return (
      <Tag color="warning" icon={<WarningOutlined />}>
        {L.livenessOff}
      </Tag>
    );
  }
  return <Tag icon={<SafetyCertificateOutlined />}>{LIVENESS_MODE_LABEL[mode]}</Tag>;
}

/**
 * Che do chong gia mao theo TUNG CUA (docs/09 muc 3.4-3.5, BR-74, BR-77): Thu dong (di qua la nhan, van chan anh in /
 * man hinh) · Co dong tac · Tat. Doi la ghi nhat ky.
 */
export function LivenessControls({ sessionId, modeIn, modeOut, canEdit, showOut = true }: Props) {
  const { message } = App.useApp();
  const doi = useSetLiveness(sessionId);

  const cua = (direction: MovementDirection, mode: LivenessMode) => {
    const ten = direction === MOVEMENT_DIRECTION.OUT ? L.livenessOut : L.livenessIn;
    return (
      <Flex key={direction} align="center" gap={SPACE.xs}>
        <Typography.Text>{ten}</Typography.Text>
        {canEdit ? (
          <Select<LivenessMode>
            size="small"
            value={mode}
            style={{ width: O_CHON }}
            aria-label={`${L.livenessTitle} ${ten}`}
            loading={doi.isPending && doi.variables?.direction === direction}
            onChange={(m) => doi.mutate({ direction, mode: m }, { onError: (e) => message.error(apiErrorMessage(e) || L.livenessFailed) })}
            options={(Object.keys(LIVENESS_MODE_LABEL) as LivenessMode[]).map((m) => ({ value: m, label: LIVENESS_MODE_LABEL[m] }))}
          />
        ) : null}
        {canEdit && mode !== LIVENESS_MODE.OFF ? null : <LivenessModeTag mode={mode} />}
      </Flex>
    );
  };

  return (
    <Flex align="center" gap={SPACE.base} wrap>
      <Tooltip title={L.livenessHint}>
        <Typography.Text type="secondary">
          <SafetyCertificateOutlined /> {L.livenessTitle}
        </Typography.Text>
      </Tooltip>
      {cua(MOVEMENT_DIRECTION.IN, modeIn)}
      {showOut ? cua(MOVEMENT_DIRECTION.OUT, modeOut) : null}
    </Flex>
  );
}
