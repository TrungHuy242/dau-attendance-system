/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * KHONG ve bieu do o man hinh nay (STEP7 cap 4). Sau con so, moi con so dan
 * toi mot man hinh chi tiet — bieu do o day chi lam dep ma khong tra loi them
 * cau hoi nao.
 */
import { Card, Flex, Skeleton, Typography } from 'antd';
import { RightOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { OVERVIEW_LABEL as L } from '../constants/labels';
import { useOverview } from '../hooks/useOverview';

interface TheProps {
  nhan: string;
  gia_tri: string;
  phu: string;
  mau?: string;
  den: string;
}

function The({ nhan, gia_tri, phu, mau, den }: TheProps) {
  const navigate = useNavigate();

  return (
    <Card
      hoverable
      style={{ minWidth: 260, flex: '1 1 260px' }}
      styles={{ body: { padding: SPACE.base } }}
      onClick={() => navigate(den)}
    >
      <Flex justify="space-between" align="flex-start" gap={SPACE.sm}>
        <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
          {nhan}
        </Typography.Text>
        <RightOutlined style={{ color: PALETTE.textTertiary, fontSize: FONT_SIZE.xs }} />
      </Flex>

      <div
        style={{
          fontFamily: FONT.mono,
          fontVariantNumeric: 'tabular-nums',
          fontSize: 32,
          lineHeight: 1.2,
          marginTop: SPACE.xs,
          color: mau ?? PALETTE.textPrimary,
        }}
      >
        {gia_tri}
      </div>

      <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
        {phu}
      </Typography.Text>
    </Card>
  );
}

export function OverviewPage() {
  const { data, isPending, isError, refetch } = useOverview();

  const header = <PageHeader title={L.pageTitle} description={L.pageDescription} />;

  if (isError) {
    return (
      <>
        {header}
        <ErrorState
          title={L.errorTitle}
          description={L.errorDescription}
          onRetry={() => void refetch()}
        />
      </>
    );
  }

  if (isPending || !data) {
    return (
      <>
        {header}
        <Flex gap={SPACE.base} wrap>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Card key={i} style={{ minWidth: 260, flex: '1 1 260px' }}>
              <Skeleton active paragraph={{ rows: 2 }} />
            </Card>
          ))}
        </Flex>
      </>
    );
  }

  // NFR-01: 20% la tin hieu can phan tich. Chi to mau canh bao khi vuot.
  const mauTyLe = data.manualRatePercent > 20 ? PALETTE.warning : PALETTE.textPrimary;
  const mauNguong = data.overThresholdCount > 0 ? PALETTE.error : PALETTE.textPrimary;

  return (
    <>
      {header}

      <Flex gap={SPACE.base} wrap>
        <The
          nhan={L.classSections}
          gia_tri={String(data.classSectionCount)}
          phu={L.goDetail}
          den="/admin/classes"
        />
        <The
          nhan={L.students}
          gia_tri={String(data.studentCount)}
          phu={L.goDetail}
          den="/admin/import"
        />
        <The
          nhan={L.faceProfiles}
          gia_tri={`${data.faceProfileActivePercent}%`}
          phu={L.faceProfileSub(data.faceProfileActiveCount, data.studentCount)}
          den="/admin/face-profiles"
        />
        <The
          nhan={L.openSessions}
          gia_tri={String(data.openSessionCount)}
          phu={L.openSessionSub}
          den="/admin/classes"
        />
        <The
          nhan={L.overThreshold}
          gia_tri={String(data.overThresholdCount)}
          phu={L.overThresholdSub}
          mau={mauNguong}
          den="/admin/classes"
        />
        <The
          nhan={L.manualRate}
          gia_tri={`${data.manualRatePercent}%`}
          phu={L.manualRateSub(data.manualStudentSessions, data.totalStudentSessions)}
          mau={mauTyLe}
          den="/admin/audit-log"
        />
      </Flex>

      <Typography.Paragraph
        type="secondary"
        style={{ marginTop: SPACE.lg, marginBottom: 0, fontSize: FONT_SIZE.xs }}
      >
        {L.manualRateNote}
      </Typography.Paragraph>

      <Typography.Paragraph
        type="secondary"
        style={{ marginTop: SPACE.xs, marginBottom: 0, fontSize: FONT_SIZE.xs }}
      >
        {L.generatedAt} {dayjs(data.generatedAt).format('DD/MM/YYYY HH:mm:ss')}
      </Typography.Paragraph>
    </>
  );
}
