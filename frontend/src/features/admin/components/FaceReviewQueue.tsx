import { useState } from 'react';
import { Alert, App, Button, Card, Col, Descriptions, Flex, Row, Skeleton, Typography } from 'antd';
import { CheckOutlined, CloseOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { FaceProfileStatusTag } from '@/shared/components/FaceProfileStatusTag';
import { ReasonModal } from '@/shared/components/ReasonModal';
import type { FaceReview } from '@/shared/schemas';
import { FONT, FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { FACE_REVIEW_LABEL as L } from '../constants/labels';
import { useDecideFaceReview, useFaceReviews } from '../hooks/useFaceReviews';

const mono = (v: string) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
const gach = <Typography.Text type="secondary">—</Typography.Text>;

function TaiKhoan({ tieuDe, tk }: { tieuDe: string; tk: FaceReview['submitter'] }) {
  return (
    <Card size="small" type="inner" title={tieuDe} style={{ height: '100%' }}>
      <Typography.Text strong>{tk.fullName}</Typography.Text>
      <Descriptions column={1} size="small" style={{ marginTop: SPACE.xs }}>
        <Descriptions.Item label={L.email}>{mono(tk.email)}</Descriptions.Item>
        <Descriptions.Item label={L.organization}>{tk.organization}</Descriptions.Item>
        <Descriptions.Item label={L.studentCode}>{tk.studentCode ? mono(tk.studentCode) : gach}</Descriptions.Item>
        <Descriptions.Item label={L.phone}>{tk.phone ? mono(tk.phone) : gach}</Descriptions.Item>
        <Descriptions.Item label={L.faceStatus}>
          <FaceProfileStatusTag status={tk.faceStatus} />
        </Descriptions.Item>
      </Descriptions>
    </Card>
  );
}

/**
 * Hang cho duyet ho so trung (MH-13, UC-22, BR-26). KHONG hien anh, KHONG co duong dan anh
 * (BR-27) — schema cua du lieu nay `.strict()` nen anh khong the lot vao man hinh.
 * Admin lien he hai nguoi doi chieu giay to roi ghi quyet dinh; duyet / tu choi deu bat buoc ly do.
 */
export function FaceReviewQueue() {
  const { message } = App.useApp();
  const q = useFaceReviews();
  const quyet = useDecideFaceReview();
  const [dangMo, setDangMo] = useState<{ ban: FaceReview; duyet: boolean } | null>(null);

  if (q.isError) return <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void q.refetch()} />;
  if (q.isPending) return <Skeleton active paragraph={{ rows: 6 }} />;
  if (q.data.length === 0) return <EmptyState description={L.empty} />;

  return (
    <Flex vertical gap={SPACE.base}>
      <Alert type="info" showIcon message={L.guide} description={L.guideNoImage} />
      {q.data.map((ban) => (
        <Card
          key={ban.id}
          size="small"
          title={
            <Flex gap={SPACE.lg} wrap style={{ fontWeight: 'normal', fontSize: FONT_SIZE.sm }}>
              <span>
                {L.submittedAt} {mono(dayjs(ban.submittedAt).format('HH:mm DD/MM/YYYY'))}
              </span>
              <span>
                {L.similarity} <strong>{mono(`${Math.round(ban.similarity * 100)}%`)}</strong>
              </span>
            </Flex>
          }
          extra={
            <Flex gap={SPACE.xs}>
              <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => setDangMo({ ban, duyet: true })}>
                {L.approve}
              </Button>
              <Button size="small" danger icon={<CloseOutlined />} onClick={() => setDangMo({ ban, duyet: false })}>
                {L.reject}
              </Button>
            </Flex>
          }
        >
          <Row gutter={[SPACE.base, SPACE.base]}>
            <Col xs={24} md={12}>
              <TaiKhoan tieuDe={L.submitter} tk={ban.submitter} />
            </Col>
            <Col xs={24} md={12}>
              <TaiKhoan tieuDe={L.matched} tk={ban.matched} />
            </Col>
          </Row>
        </Card>
      ))}

      <ReasonModal
        open={dangMo !== null}
        title={dangMo?.duyet ? L.modalApprove : L.modalReject}
        hint={dangMo?.duyet ? L.approveHint : L.rejectHint}
        okText={dangMo?.duyet ? L.approve : L.reject}
        danger={dangMo?.duyet === false}
        confirmLoading={quyet.isPending}
        onCancel={() => setDangMo(null)}
        onSubmit={({ reason }) => {
          if (!dangMo) return;
          quyet.mutate(
            { id: dangMo.ban.id, approve: dangMo.duyet, reason },
            {
              onSuccess: () => {
                message.success(dangMo.duyet ? L.approved : L.rejected);
                setDangMo(null);
              },
              onError: (e) => message.error(apiErrorMessage(e)),
            },
          );
        }}
      />
    </Flex>
  );
}
