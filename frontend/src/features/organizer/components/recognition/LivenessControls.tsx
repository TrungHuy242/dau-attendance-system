import { App, Flex, Switch, Tag, Tooltip, Typography } from 'antd';
import { SafetyCertificateOutlined, WarningOutlined } from '@ant-design/icons';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { MOVEMENT_DIRECTION, type MovementDirection } from '@/shared/constants/attendance';
import { SPACE } from '@/shared/theme/tokens';
import { RECOGNITION_LABEL as L } from '../../constants/labels';
import { useSetLiveness } from '../../hooks/useRecognitionSession';

interface Props {
  sessionId: string;
  livenessIn: boolean;
  livenessOut: boolean;
  /** Chi Truong ban (BR-74). Nguoi khac chi thay trang thai — may chu cung chan. */
  canEdit: boolean;
  disabled: boolean;
}

/**
 * Chong gia mao theo TUNG CUA (docs/09 muc 3.4, BR-74). Cua dang tat hien nhan canh bao bang CHU + bieu tuong
 * (mau am chi danh cho canh bao, design.md) de ai nhin man cung biet cua do khong doi lam dong tac.
 */
export function LivenessControls({ sessionId, livenessIn, livenessOut, canEdit, disabled }: Props) {
  const { message } = App.useApp();
  const doi = useSetLiveness(sessionId);

  const cua = (direction: MovementDirection, bat: boolean) => (
    <Flex key={direction} align="center" gap={SPACE.xs}>
      <Typography.Text>{direction === MOVEMENT_DIRECTION.OUT ? L.livenessOut : L.livenessIn}</Typography.Text>
      {canEdit ? (
        <Switch
          size="small"
          checked={bat}
          disabled={disabled}
          loading={doi.isPending && doi.variables?.direction === direction}
          aria-label={`${L.livenessTitle} ${direction === MOVEMENT_DIRECTION.OUT ? L.livenessOut : L.livenessIn}`}
          onChange={(enabled) =>
            doi.mutate({ direction, enabled }, { onError: (e) => message.error(apiErrorMessage(e) || L.livenessFailed) })
          }
        />
      ) : null}
      {bat ? (
        canEdit ? null : <Tag icon={<SafetyCertificateOutlined />}>{L.livenessOn}</Tag>
      ) : (
        <Tag color="warning" icon={<WarningOutlined />}>
          {L.livenessOff}
        </Tag>
      )}
    </Flex>
  );

  return (
    <Flex align="center" gap={SPACE.base} wrap>
      <Tooltip title={L.livenessHint}>
        <Typography.Text type="secondary">
          <SafetyCertificateOutlined /> {L.livenessTitle}
        </Typography.Text>
      </Tooltip>
      {cua(MOVEMENT_DIRECTION.IN, livenessIn)}
      {cua(MOVEMENT_DIRECTION.OUT, livenessOut)}
    </Flex>
  );
}
