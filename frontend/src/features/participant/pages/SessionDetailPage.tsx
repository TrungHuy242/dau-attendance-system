/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-32 (dong mo rong) — Chi tiet ket qua cua minh o mot su kien. Chi phien co ban ghi
 * cua chinh minh; phien khac -> 404 (khong lo phien co ton tai). Khong hien diem tuong
 * dong hay ghi chu cua nguoi quan ly.
 */
import type { ReactNode } from 'react';
import { Alert, Button, Card, Descriptions, Flex, Skeleton, Typography } from 'antd';
import { LeftOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate, useParams } from 'react-router-dom';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { AttendanceStatusTag } from '@/shared/components/AttendanceStatusTag';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { SessionStatusTag } from '@/shared/components/SessionStatusTag';
import { SourceTag } from '@/shared/components/SourceTag';
import { MANUAL_REASON_LABEL } from '@/shared/constants/attendance';
import { FONT, SPACE } from '@/shared/theme/tokens';
import { SESSION_DETAIL_LABEL as L } from '../constants/labels';
import { useMySession } from '../hooks/useMe';

const mono = (v: string | number) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
const secondary = (v: ReactNode) => <Typography.Text type="secondary">{v}</Typography.Text>;

export function SessionDetailPage() {
  const { sessionId = '' } = useParams();
  const navigate = useNavigate();
  const q = useMySession(sessionId);

  const quayLai = (
    <Button type="link" size="small" style={{ paddingInline: 0 }} onClick={() => navigate('/participant/history')}>
      <LeftOutlined /> {L.back}
    </Button>
  );

  if (q.isError) {
    return (
      <>
        {quayLai}
        <ErrorState title={L.errorTitle} description={apiErrorMessage(q.error)} onRetry={() => void q.refetch()} />
      </>
    );
  }
  if (q.isPending) {
    return (
      <>
        {quayLai}
        <Skeleton active title paragraph={{ rows: 8 }} />
      </>
    );
  }

  const { session, record } = q.data;

  return (
    <>
      {quayLai}
      <PageHeader
        title={session.eventName}
        description={
          <Flex gap={SPACE.lg} wrap align="center">
            <span style={{ fontFamily: FONT.mono }}>{session.eventCode}</span>
            <SessionStatusTag status={session.status} />
            <span>
              {L.openedAt} {mono(dayjs(session.openedAt).format('HH:mm DD/MM/YYYY'))}
            </span>
          </Flex>
        }
      />
      <Flex gap={SPACE.lg} wrap align="flex-start">
        <Card title={L.resultTitle} style={{ flex: '1 1 420px', minWidth: 0, maxWidth: 640 }}>
          <Flex vertical gap={SPACE.base}>
            {record.hasCorrections ? <Alert type="info" showIcon message={L.corrected} /> : null}
            <Descriptions column={1} size="small">
              <Descriptions.Item label={L.status}>
                <AttendanceStatusTag status={record.status} />
              </Descriptions.Item>
              <Descriptions.Item label={L.source}>
                {record.source ? <SourceTag source={record.source} /> : secondary(L.notRecorded)}
              </Descriptions.Item>
              {record.manualReason ? (
                <Descriptions.Item label={L.manualReason}>{MANUAL_REASON_LABEL[record.manualReason]}</Descriptions.Item>
              ) : null}
              <Descriptions.Item label={L.recordedAt}>
                {record.recordedAt ? mono(dayjs(record.recordedAt).format('HH:mm DD/MM/YYYY')) : secondary('—')}
              </Descriptions.Item>
            </Descriptions>
          </Flex>
        </Card>
      </Flex>
    </>
  );
}
