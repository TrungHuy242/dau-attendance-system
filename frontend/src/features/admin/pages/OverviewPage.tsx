/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-10 — Tong quan. KHONG ve bieu do o man hinh nay. Sau con so, moi con so dan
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

/** Con so chinh cua the — lon hon bac chu cao nhat (24) de doc luot ca hang the. */
const SO_LIEU_SIZE = 32;
const THE_WIDTH = 260;

/** Ty le hien so nguyen: "18.07%" thua so le (ra soat 24/11/2026). Mau canh bao van so tren gia tri goc. */
const phanTram = (v: number) => `${Math.round(v)}%`;

interface TheProps {
  nhan: string;
  gia_tri: string;
  /** Dong phu chi khi mang thong tin — "Xem chi tiet" thi mui ten tren the da noi roi. */
  phu?: string;
  mau?: string;
  den: string;
}

function The({ nhan, gia_tri, phu, mau, den }: TheProps) {
  const navigate = useNavigate();

  return (
    <Card
      hoverable
      style={{ minWidth: THE_WIDTH, flex: `1 1 ${THE_WIDTH}px` }}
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
          fontSize: SO_LIEU_SIZE,
          lineHeight: 1.2,
          marginTop: SPACE.xs,
          color: mau ?? PALETTE.textPrimary,
        }}
      >
        {gia_tri}
      </div>

      {phu ? (
        <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
          {phu}
        </Typography.Text>
      ) : null}
    </Card>
  );
}

export function OverviewPage() {
  const { data, isPending, isError, refetch } = useOverview();

  const header = <PageHeader title={L.pageTitle} />;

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
            <Card key={i} style={{ minWidth: THE_WIDTH, flex: `1 1 ${THE_WIDTH}px` }}>
              <Skeleton active paragraph={{ rows: 2 }} />
            </Card>
          ))}
        </Flex>
      </>
    );
  }

  // NFR-01: 20% la tin hieu can phan tich. Chi to mau canh bao khi vuot.
  const mauTyLe = data.manualRatePercent > 20 ? PALETTE.warning : PALETTE.textPrimary;
  // BR-26: con ho so trung cho duyet la viec Admin phai lam — to mau canh bao kem chu o dong phu.
  const mauChoDuyet = data.faceProfilePendingVerificationCount > 0 ? PALETTE.warning : PALETTE.textPrimary;

  return (
    <>
      {header}

      <Flex gap={SPACE.base} wrap>
        <The nhan={L.events} gia_tri={String(data.eventCount)} phu={L.eventSub(data.upcomingEventCount)} den="/admin/events" />
        <The nhan={L.participants} gia_tri={String(data.participantCount)} den="/admin/accounts" />
        <The
          nhan={L.faceProfiles}
          gia_tri={phanTram(data.faceProfileActivePercent)}
          phu={L.faceProfileSub(data.faceProfileActiveCount, data.participantCount)}
          den="/admin/face-profiles"
        />
        <The
          nhan={L.pendingReview}
          gia_tri={String(data.faceProfilePendingVerificationCount)}
          phu={data.faceProfilePendingVerificationCount > 0 ? L.pendingReviewSub : L.pendingReviewNone}
          mau={mauChoDuyet}
          den="/admin/face-profiles?tab=review"
        />
        <The nhan={L.openSessions} gia_tri={String(data.openSessionCount)} phu={L.openSessionSub} den="/admin/events" />
        <The
          nhan={L.manualRate}
          gia_tri={phanTram(data.manualRatePercent)}
          phu={L.manualRateSub(data.manualParticipations, data.totalParticipations)}
          mau={mauTyLe}
          den="/admin/audit-log"
        />
      </Flex>

      <Typography.Paragraph
        type="secondary"
        style={{ marginTop: SPACE.xs, marginBottom: 0, fontSize: FONT_SIZE.xs }}
      >
        {L.generatedAt} {dayjs(data.generatedAt).format('DD/MM/YYYY HH:mm:ss')}
      </Typography.Paragraph>
    </>
  );
}
