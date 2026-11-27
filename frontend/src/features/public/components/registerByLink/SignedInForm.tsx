import { useState } from 'react';
import { Alert, Button, Form, Typography } from 'antd';
import { SendOutlined } from '@ant-design/icons';
import { apiErrorMessage, apiFieldErrors } from '@/shared/api/axiosClient';
import type { FormAnswers, MyRegistration, RegistrationFormConfig } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { kiemCauTraLoi, loiBieuMau } from '@/shared/utils/registrationForm';
import { REGISTER_LINK_LABEL as L } from '../../constants/labels';
import { useRegisterEvent } from '../../hooks/usePublicEvents';
import { ExtraFields } from './ExtraFields';

interface Props {
  eventId: string;
  cfg: RegistrationFormConfig;
  fullName: string;
  /** MSSV cua tai khoan (dien san, khoa — BR-82). */
  studentCode: string | null;
  onDone: (r: MyRegistration) => void;
}

/**
 * Nguoi DA dang nhap dang ky su kien co o them (docs/09 muc 4): danh tinh van tu token (CLAUDE.md muc 6), body
 * chi mang cau tra loi. MSSV dien san tu tai khoan va khoa (BR-82); cac o khac nguoi dang ky tu dien.
 */
export function SignedInForm({ eventId, cfg, fullName, studentCode, onDone }: Props) {
  const dangKy = useRegisterEvent(eventId);
  const [traLoi, setTraLoi] = useState<FormAnswers>({ fields: studentCode ? { studentCode } : {}, answers: {} });
  const [loi, setLoi] = useState<Record<string, string>>({});

  // Loi may chu suy ra luc render; loi kiem tai trinh duyet (luc bam Dang ky) uu tien.
  const loiMayChu = dangKy.error ? loiBieuMau(apiFieldErrors(dangKy.error)) : {};
  const loiHien = Object.keys(loi).length > 0 ? loi : loiMayChu;
  const loiChung = dangKy.error && Object.keys(loiMayChu).length === 0;

  return (
    <Form
      layout="vertical"
      disabled={dangKy.isPending}
      onFinish={() => {
        const l = kiemCauTraLoi(cfg, traLoi);
        setLoi(l);
        if (Object.keys(l).length === 0) dangKy.mutate(traLoi, { onSuccess: onDone });
      }}
    >
      {loiChung ? <Alert type="error" showIcon message={apiErrorMessage(dangKy.error)} style={{ marginBottom: SPACE.base }} /> : null}
      <Typography.Paragraph>{L.signedInAs(fullName)}</Typography.Paragraph>
      <ExtraFields cfg={cfg} value={traLoi} onChange={setTraLoi} errors={loiHien} locked={{ studentCode: Boolean(studentCode) }} disabled={dangKy.isPending} />
      {Object.keys(loiHien).length > 0 ? <Alert type="error" showIcon message={L.formError} style={{ marginBottom: SPACE.base }} /> : null}
      <Button type="primary" htmlType="submit" size="large" block icon={<SendOutlined />} loading={dangKy.isPending}>
        {L.registerNow}
      </Button>
    </Form>
  );
}
