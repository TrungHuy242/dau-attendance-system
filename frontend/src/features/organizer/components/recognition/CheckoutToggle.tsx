import { App, Flex, Switch, Tooltip, Typography } from 'antd';
import { LogoutOutlined } from '@ant-design/icons';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { SPACE } from '@/shared/theme/tokens';
import { RECOGNITION_LABEL as L } from '../../constants/labels';
import { useSetCheckout } from '../../hooks/useRecognitionSession';

interface Props {
  sessionId: string;
  enabled: boolean;
  /** Chi Truong ban (BR-79, nhu BR-74). Nguoi khac chi thay chu — may chu cung chan. */
  canEdit: boolean;
}

/**
 * Cong tac "Co check-out" cua MH-23 (docs/09 muc 3.7, BR-79). Mac dinh tat: phien chi check-in, mot nguoi quan ly mot
 * camera la du. Bat thi co cua RA, check-out thu cong, nhan ve som. Trang thai luon bang CHU, khong chi vi tri cong tac.
 * Da co luot ra ma tat -> may chu 409 kem ly do, hien nguyen cau do.
 */
export function CheckoutToggle({ sessionId, enabled, canEdit }: Props) {
  const { message } = App.useApp();
  const doi = useSetCheckout(sessionId);
  return (
    <Flex align="center" gap={SPACE.xs}>
      <Tooltip title={L.checkoutHint}>
        <Typography.Text type="secondary">
          <LogoutOutlined /> {L.checkoutTitle}
        </Typography.Text>
      </Tooltip>
      {canEdit ? (
        <Switch
          size="small"
          checked={enabled}
          loading={doi.isPending}
          aria-label={L.checkoutOn}
          onChange={(v) => doi.mutate(v, { onError: (e) => message.error(apiErrorMessage(e) || L.checkoutFailed) })}
        />
      ) : null}
      <Typography.Text>{enabled ? L.checkoutOn : L.checkoutOff}</Typography.Text>
    </Flex>
  );
}
