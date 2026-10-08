import { useState } from 'react';
import { Alert, App, Button, Card, Descriptions, Flex, List, Modal, Skeleton, Typography } from 'antd';
import { CheckOutlined, CloseOutlined, IdcardOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { ReasonModal } from '@/shared/components/ReasonModal';
import type { IdentityVerification } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { VERIFY_LABEL as L } from '../../constants/labels';
import { useMatchVerification, useMismatchVerification, useVerifications } from '../../hooks/useVerifications';

const mono = (v: string) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;

/**
 * Khung "Cho xac minh" cua MH-23 (UC-25, BR-36). Nguoi co ho so PENDING_VERIFICATION qua thu thach
 * thi vao day — CHUA co ban ghi. Nguoi quan ly bam vao ten, doi chieu giay to that roi chon
 * "Giay to khop" hoac "Khong khop" (bat buoc ly do).
 *
 * KHONG tam dung vong nhan dien khi mo hop: nguoi ke tiep van check-in trong luc doi chieu.
 * Man hinh quay ve dam dong (SEC-02): chi ho ten + don vi, khong email / MSSV.
 */
export function VerificationPanel({ sessionId, disabled }: { sessionId: string; disabled: boolean }) {
  const { message } = App.useApp();
  const q = useVerifications(sessionId);
  const khop = useMatchVerification(sessionId);
  const khongKhop = useMismatchVerification(sessionId);
  const [dangXem, setDangXem] = useState<IdentityVerification | null>(null);
  const [hoiLyDo, setHoiLyDo] = useState(false);

  const n = q.data?.length ?? 0;
  const noiDung = q.isError ? (
    <Alert
      type="error"
      showIcon
      message={L.errorTitle}
      action={<Button size="small" onClick={() => void q.refetch()}>{L.retry}</Button>}
    />
  ) : q.isPending ? (
    <Skeleton active paragraph={{ rows: 1 }} title={false} />
  ) : n === 0 ? (
    <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
      {L.empty}
    </Typography.Text>
  ) : (
    <List
      size="small"
      dataSource={q.data}
      renderItem={(v) => (
        // Ca dong la vung bam; nut nam DUOI ten, khong chiem cot ben phai cua khung 320px.
        <List.Item
          style={{ cursor: disabled ? 'default' : 'pointer', paddingInline: 0, display: 'block' }}
          onClick={disabled ? undefined : () => setDangXem(v)}
        >
          <Flex gap={SPACE.sm} align="flex-start">
            <IdcardOutlined style={{ color: PALETTE.warning, fontSize: FONT_SIZE.lg, marginTop: SPACE.xs }} />
            <Flex vertical style={{ minWidth: 0 }}>
              <Typography.Text strong className="ten-cho-xac-minh">
                {v.fullName}
              </Typography.Text>
              <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
                {v.organization}
              </Typography.Text>
              <Flex align="center" gap={SPACE.sm} wrap>
                <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
                  {L.waitingSince} {mono(dayjs(v.createdAt).format('HH:mm'))}
                </Typography.Text>
                <Button size="small" type="link" disabled={disabled} style={{ paddingInline: 0 }}>
                  {L.modalTitle}
                </Button>
              </Flex>
            </Flex>
          </Flex>
        </List.Item>
      )}
    />
  );

  return (
    <Card size="small" title={L.title(n)} data-testid="khung-cho-xac-minh">
      <Flex vertical gap={SPACE.xs}>
        {n > 0 ? (
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
            {L.hint}
          </Typography.Text>
        ) : null}
        {noiDung}
      </Flex>

      <Modal
        open={dangXem !== null && !hoiLyDo}
        title={L.modalTitle}
        onCancel={() => setDangXem(null)}
        footer={
          <Flex gap={SPACE.xs} justify="flex-end" wrap>
            <Button onClick={() => setDangXem(null)}>{L.close}</Button>
            <Button danger icon={<CloseOutlined />} onClick={() => setHoiLyDo(true)}>
              {L.mismatch}
            </Button>
            <Button
              type="primary"
              icon={<CheckOutlined />}
              loading={khop.isPending}
              onClick={() =>
                dangXem &&
                khop.mutate(dangXem.id, {
                  onSuccess: () => {
                    message.success(L.matched);
                    setDangXem(null);
                  },
                  onError: (e) => message.error(apiErrorMessage(e)),
                })
              }
            >
              {L.match}
            </Button>
          </Flex>
        }
      >
        {dangXem ? (
          <Flex vertical gap={SPACE.sm}>
            <Typography.Text>{L.modalGuide}</Typography.Text>
            <Descriptions column={1} size="small" bordered>
              <Descriptions.Item label={L.fullName}>
                <strong>{dangXem.fullName}</strong>
              </Descriptions.Item>
              <Descriptions.Item label={L.organization}>{dangXem.organization}</Descriptions.Item>
            </Descriptions>
            <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
              {L.modalNote}
            </Typography.Text>
          </Flex>
        ) : null}
      </Modal>

      <ReasonModal
        open={hoiLyDo}
        title={L.mismatchTitle}
        hint={L.mismatchHint}
        okText={L.mismatch}
        danger
        confirmLoading={khongKhop.isPending}
        onCancel={() => setHoiLyDo(false)}
        onSubmit={({ reason }) => {
          if (!dangXem) return;
          khongKhop.mutate(
            { id: dangXem.id, reason },
            {
              onSuccess: () => {
                message.success(L.mismatched);
                setHoiLyDo(false);
                setDangXem(null);
              },
              onError: (e) => message.error(apiErrorMessage(e)),
            },
          );
        }}
      />
    </Card>
  );
}
