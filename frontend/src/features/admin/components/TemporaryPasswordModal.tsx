import { useState } from 'react';
import { Alert, Button, Modal, Typography } from 'antd';
import { CheckOutlined, CopyOutlined } from '@ant-design/icons';
import { FONT, FONT_SIZE, PALETTE, RADIUS, SPACE } from '@/shared/theme/tokens';
import { USER_ADMIN_LABEL as L } from '../constants/labels';

interface Props {
  /** `null` la dong. Chuoi mat khau tam vua nhan duoc tu may chu. */
  password: string | null;
  email: string | null;
  onClose: () => void;
}

/**
 * Mat khau tam — HIEN DUNG MOT LAN.
 *
 * May chu khong luu lai de xem lai, va no khong bao gio xuat hien trong
 * `GET /users`. Dong modal la mat that, khong phai an di. Vi vay:
 *   - Khong co nut X va khong dong duoc bang phim Esc hay bam ra ngoai.
 *     Chi mot loi ra duy nhat, va no nam canh cau canh bao.
 *   - Cau canh bao dat TREN mat khau, de nguoi dung doc truoc khi kip dong.
 */
export function TemporaryPasswordModal({ password, email, onClose }: Props) {
  const [daChep, setDaChep] = useState(false);

  const chep = async () => {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      setDaChep(true);
    } catch {
      // Trinh duyet tu choi quyen clipboard: nguoi dung van doc va go tay duoc,
      // nen khong bao loi — chi khong bao "da chep".
    }
  };

  const dong = () => {
    setDaChep(false);
    onClose();
  };

  return (
    <Modal
      open={password !== null}
      title={L.tempPasswordTitle}
      closable={false}
      maskClosable={false}
      keyboard={false}
      footer={
        <Button type="primary" onClick={dong}>
          {L.tempPasswordDone}
        </Button>
      }
    >
      <Alert
        type="warning"
        showIcon
        message={L.tempPasswordWarn}
        style={{ marginBottom: SPACE.base }}
      />

      {email ? (
        <Typography.Paragraph type="secondary" style={{ marginBottom: SPACE.xs }}>
          {L.tempPasswordFor}{' '}
          <span style={{ fontFamily: FONT.mono }}>{email}</span>
        </Typography.Paragraph>
      ) : null}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: SPACE.sm,
          padding: SPACE.md,
          border: `1px solid ${PALETTE.border}`,
          borderRadius: RADIUS.base,
          background: PALETTE.bgMuted,
        }}
      >
        <span
          style={{
            fontFamily: FONT.mono,
            fontSize: FONT_SIZE.lg,
            letterSpacing: 1,
            wordBreak: 'break-all',
          }}
        >
          {password}
        </span>
        <Button
          icon={daChep ? <CheckOutlined /> : <CopyOutlined />}
          onClick={() => void chep()}
        >
          {daChep ? L.copied : L.copy}
        </Button>
      </div>

      <Typography.Paragraph
        type="secondary"
        style={{ marginTop: SPACE.base, marginBottom: 0, fontSize: FONT_SIZE.xs }}
      >
        {L.tempPasswordNote}
      </Typography.Paragraph>
    </Modal>
  );
}
