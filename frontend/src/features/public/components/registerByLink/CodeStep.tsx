import { useEffect, useState } from 'react';
import { Alert, App, Button, Flex, Form, Input, Typography } from 'antd';
import { apiErrorMessage, apiFieldErrors } from '@/shared/api/axiosClient';
import { VERIFY_CODE_LENGTH, type RegistrationRequestCreated, type RegistrationRequestResult } from '@/shared/schemas';
import { FONT, SPACE } from '@/shared/theme/tokens';
import { REGISTER_LINK_LABEL as L } from '../../constants/labels';
import { useResendRegistrationCode, useVerifyRegistrationRequest } from '../../hooks/usePublicEvents';

/** O ma 6 so: du rong cho 6 chu so mono co dan cach, khong keo het chieu ngang dien thoai. */
const O_MA_WIDTH = 220;

interface Props {
  eventId: string;
  created: RegistrationRequestCreated;
  onDone: (result: RegistrationRequestResult) => void;
  onEdit: () => void;
}

/** Buoc 2 — nhap ma 6 so gui ve email (BR-38). Dung ma moi tao tai khoan / ghi dang ky. */
export function CodeStep({ eventId, created, onDone, onEdit }: Props) {
  const { message } = App.useApp();
  const xacNhan = useVerifyRegistrationRequest(eventId);
  const guiLai = useResendRegistrationCode();
  const [ma, setMa] = useState('');
  // Dong ho dem nguoc cua nut "Gui lai ma" — chi la trang thai giao dien, may chu van tu chan 60 giay.
  const [conLai, setConLai] = useState(created.resendAfterSeconds);

  useEffect(() => {
    if (conLai <= 0) return;
    const t = window.setTimeout(() => setConLai((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [conLai]);

  const loiO = xacNhan.error ? apiFieldErrors(xacNhan.error).code : undefined;
  const loiChung = xacNhan.error && !loiO ? apiErrorMessage(xacNhan.error) : guiLai.error ? apiErrorMessage(guiLai.error) : null;
  const duSo = new RegExp(`^[0-9]{${VERIFY_CODE_LENGTH}}$`).test(ma);

  return (
    <Flex vertical gap={SPACE.base}>
      <Typography.Text>{L.codeSent(created.emailMasked)}</Typography.Text>
      {loiChung ? <Alert type="error" showIcon message={loiChung} /> : null}
      <Form
        layout="vertical"
        disabled={xacNhan.isPending}
        onFinish={() => xacNhan.mutate({ requestId: created.requestId, code: ma }, { onSuccess: onDone })}
      >
        <Form.Item htmlFor="dkl-code" label={L.code} required validateStatus={loiO ? 'error' : undefined} help={loiO}>
          <Input
            id="dkl-code"
            value={ma}
            onChange={(e) => setMa(e.target.value.replace(/\D/g, '').slice(0, VERIFY_CODE_LENGTH))}
            inputMode="numeric"
            autoComplete="one-time-code"
            size="large"
            style={{ maxWidth: O_MA_WIDTH, fontFamily: FONT.mono, letterSpacing: SPACE.xs }}
          />
        </Form.Item>
        <Button type="primary" htmlType="submit" block size="large" disabled={!duSo} loading={xacNhan.isPending}>
          {L.verify}
        </Button>
      </Form>
      <Flex gap={SPACE.sm} wrap justify="space-between">
        <Button
          type="link"
          style={{ paddingInline: 0 }}
          disabled={conLai > 0}
          loading={guiLai.isPending}
          onClick={() =>
            guiLai.mutate(created.requestId, {
              onSuccess: () => {
                setConLai(created.resendAfterSeconds);
                message.success(L.resent);
              },
            })
          }
        >
          {conLai > 0 ? L.resendIn(conLai) : L.resend}
        </Button>
        <Button type="link" style={{ paddingInline: 0 }} onClick={onEdit}>
          {L.editInfo}
        </Button>
      </Flex>
    </Flex>
  );
}
