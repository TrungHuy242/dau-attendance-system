import type { ReactNode } from 'react';
import { Alert, Descriptions, Flex, Skeleton, Typography } from 'antd';
import dayjs from 'dayjs';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { AttendanceStatusTag } from '@/shared/components/AttendanceStatusTag';
import { ErrorState } from '@/shared/components/ErrorState';
import { SessionStatusTag } from '@/shared/components/SessionStatusTag';
import { SourceTag } from '@/shared/components/SourceTag';
import { MANUAL_REASON_LABEL } from '@/shared/constants/attendance';
import { FONT, SPACE } from '@/shared/theme/tokens';
import { SESSION_DETAIL_LABEL as L } from '../constants/labels';
import { useMySession } from '../hooks/useMe';

const mono = (v: string) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
const phu = (v: ReactNode) => <Typography.Text type="secondary">{v}</Typography.Text>;
/**
 * Bang lich su dung `scroll.x = max-content`: noi dung dong mo rong khong gioi han be rong se keo
 * ca bang gian ngang va day cac cot khac ra ngoai khung nhin.
 */
const CHI_TIET_WIDTH = 640;

/**
 * MH-32 — chi tiet ket qua cua minh o MOT su kien, hien trong dong mo rong cua bang lich su
 * (gop man chi tiet rieng cu vao day). Chi tai khi mo dong: GET /me/sessions/:id voi chinh id
 * phien lay tu danh sach. Khong hien diem tuong dong hay ghi chu cua nguoi quan ly.
 */
export function SessionResultDetail({ sessionId }: { sessionId: string }) {
  const q = useMySession(sessionId);
  if (q.isError) return <ErrorState title={L.errorTitle} description={apiErrorMessage(q.error)} onRetry={() => void q.refetch()} />;
  if (q.isPending) return <Skeleton active paragraph={{ rows: 3 }} />;
  const { session, record } = q.data;
  return (
    <Flex vertical gap={SPACE.sm} style={{ maxWidth: CHI_TIET_WIDTH }}>
      {record.hasCorrections ? <Alert type="info" showIcon message={L.corrected} /> : null}
      <Descriptions column={1} size="small">
        <Descriptions.Item label={L.status}>
          <AttendanceStatusTag status={record.status} />
        </Descriptions.Item>
        <Descriptions.Item label={L.source}>{record.source ? <SourceTag source={record.source} /> : phu(L.notRecorded)}</Descriptions.Item>
        {record.manualReason ? <Descriptions.Item label={L.manualReason}>{MANUAL_REASON_LABEL[record.manualReason]}</Descriptions.Item> : null}
        <Descriptions.Item label={L.recordedAt}>{record.recordedAt ? mono(dayjs(record.recordedAt).format('HH:mm DD/MM/YYYY')) : phu('—')}</Descriptions.Item>
        <Descriptions.Item label={L.openedAt}>{mono(dayjs(session.openedAt).format('HH:mm DD/MM/YYYY'))}</Descriptions.Item>
        <Descriptions.Item label={L.session}>
          <SessionStatusTag status={session.status} />
        </Descriptions.Item>
      </Descriptions>
    </Flex>
  );
}
