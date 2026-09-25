/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * S-42 — Chi tiet mot buoi cua Sinh vien. RBAC 4.3: chi buoi co ban ghi cua chinh
 * minh; buoi khac -> 404 (khong lo buoi co ton tai). BR-29: thoi luong la UOC TINH,
 * kem so su kien GV da hieu chinh. Khong hien diem tuong dong hay ghi chu cua GV.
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
import { MANUAL_REASON_LABEL, SESSION_STATUS } from '@/shared/constants/attendance';
import { FONT, FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { SESSION_DETAIL_LABEL as L } from '../constants/labels';
import { useMySession } from '../hooks/useMe';

const mono = (v: string | number) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
const secondary = (v: ReactNode) => <Typography.Text type="secondary">{v}</Typography.Text>;

export function SessionDetailPage() {
  const { sessionId = '' } = useParams();
  const navigate = useNavigate();
  const q = useMySession(sessionId);

  const quayLai = (
    <Button type="link" size="small" style={{ paddingInline: 0 }} onClick={() => navigate('/student/history')}>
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

  const { session, record, presenceMinutes, correctedEventCount } = q.data;
  const daXacNhan = session.status === SESSION_STATUS.CONFIRMED;

  return (
    <>
      {quayLai}
      <PageHeader
        title={L.title(session.classSectionCode)}
        description={
          <Flex gap={SPACE.lg} wrap align="center">
            <span>{session.classSectionName}</span>
            <SessionStatusTag status={session.status} />
            <span>
              {L.openedAt} {mono(dayjs(session.openedAt).format('HH:mm DD/MM/YYYY'))}
            </span>
            <span>
              {L.periods} {mono(session.periods)}
            </span>
          </Flex>
        }
      />
      <Flex gap={SPACE.lg} wrap align="flex-start">
        <Card title={L.resultTitle} style={{ flex: '1 1 420px', minWidth: 0 }}>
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
              <Descriptions.Item label={L.absentPeriods}>
                {daXacNhan ? mono(`${record.absentPeriods}/${session.periods}`) : secondary(L.pending)}
              </Descriptions.Item>
              {daXacNhan && record.absentPeriods > 0 ? (
                <Descriptions.Item label={L.excused}>{record.excused ? L.excusedYes : L.excusedNo}</Descriptions.Item>
              ) : null}
            </Descriptions>
          </Flex>
        </Card>

        <Card title={L.presenceTitle} style={{ flex: '1 1 320px', minWidth: 0 }}>
          {!session.presenceTrackingEnabled ? (
            secondary(L.noTracking)
          ) : presenceMinutes === null ? (
            secondary(L.presenceNone)
          ) : (
            <Flex vertical gap={SPACE.xs}>
              <span style={{ fontFamily: FONT.mono, fontSize: FONT_SIZE.xl }}>{L.presenceValue(presenceMinutes)}</span>
              <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
                {L.presenceCorrected(correctedEventCount)}
              </Typography.Text>
            </Flex>
          )}
          {session.presenceTrackingEnabled ? (
            <Typography.Paragraph type="secondary" style={{ marginTop: SPACE.md, marginBottom: 0, fontSize: FONT_SIZE.xs }}>
              {L.presenceHint}
            </Typography.Paragraph>
          ) : null}
        </Card>
      </Flex>
    </>
  );
}
