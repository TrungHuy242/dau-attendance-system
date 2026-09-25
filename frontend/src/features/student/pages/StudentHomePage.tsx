/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * S-40 — Trang chinh Sinh vien (UC-16). Ba khoi, moi khoi tu chiu 4 trang thai:
 * trang thai ho so khuon mat (CHI trang thai, BR-13/RBAC 4.2), chuyen can theo lop
 * (may chu tinh, BR-09 chi canh bao), va 5 buoi gan nhat dan sang S-42.
 */
import { Button, Card, Flex, List, Skeleton, Typography } from 'antd';
import { RightOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { AbsenceLevelTag } from '@/shared/components/AbsenceLevelTag';
import { AttendanceStatusTag } from '@/shared/components/AttendanceStatusTag';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { FaceProfileStatusTag } from '@/shared/components/FaceProfileStatusTag';
import { PageHeader } from '@/shared/components/PageHeader';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import type { MyClassSummary } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { FONT, FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { HOME_LABEL as L } from '../constants/labels';
import { useMyAttendance, useMyClassSections, useMyFaceProfile } from '../hooks/useMe';

const mono = (v: string | number) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
/** Du rong cho the ho so ben canh bang lop. */
const CARD_WIDTH = 320;
const SO_BUOI_GAN = 5;

function TheHoSo() {
  const q = useMyFaceProfile();
  return (
    <Card title={L.faceTitle} style={{ flex: `0 1 ${CARD_WIDTH}px`, minWidth: 0 }}>
      {q.isError ? (
        <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void q.refetch()} />
      ) : q.isPending ? (
        <Skeleton active paragraph={{ rows: 2 }} />
      ) : (
        <Flex vertical gap={SPACE.sm} align="flex-start">
          {/* 404 = chua co ho so -> coi nhu Chua dang ky, khong phai loi. */}
          <FaceProfileStatusTag status={q.data?.status ?? FACE_PROFILE_STATUS.NOT_ENROLLED} />
          {q.data?.updatedAt ? (
            <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
              {L.faceUpdatedAt} {mono(dayjs(q.data.updatedAt).format('DD/MM/YYYY'))}
            </Typography.Text>
          ) : null}
          {q.data?.status !== FACE_PROFILE_STATUS.ACTIVE ? (
            <Typography.Text style={{ fontSize: FONT_SIZE.sm }}>{L.faceNotActive}</Typography.Text>
          ) : null}
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
            {L.faceHint}
          </Typography.Text>
        </Flex>
      )}
    </Card>
  );
}

function BangLop() {
  const q = useMyClassSections();
  const columns: ColumnsType<MyClassSummary> = [
    { title: L.code, dataIndex: 'code', key: 'code', render: (v: string) => mono(v) },
    { title: L.name, dataIndex: 'name', key: 'name' },
    { title: L.sessions, dataIndex: 'sessionsConfirmed', key: 'sessions', align: 'right', render: (v: number) => mono(v) },
    {
      title: L.absent,
      key: 'absent',
      align: 'right',
      render: (_, r) => (
        <Flex vertical align="flex-end">
          {mono(`${r.absentPeriods}/${r.totalPeriods}`)}
          {r.excusedPeriods > 0 ? (
            <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
              {L.excused(r.excusedPeriods)}
            </Typography.Text>
          ) : null}
        </Flex>
      ),
    },
    {
      title: L.percent,
      key: 'percent',
      align: 'right',
      render: (_, r) => (
        <Flex vertical align="flex-end">
          {mono(`${r.absencePercent}%`)}
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
            {L.threshold(r.absenceThresholdPercent)}
          </Typography.Text>
        </Flex>
      ),
    },
    { title: L.level, key: 'level', render: (_, r) => <AbsenceLevelTag level={r.absenceLevel} /> },
  ];

  return (
    <Card title={L.classesTitle} style={{ flex: '1 1 560px', minWidth: 0 }}>
      <DataTable<MyClassSummary>
        rowKey="classSectionId"
        columns={columns}
        dataSource={q.data}
        isLoading={q.isPending}
        isError={q.isError}
        onRetry={() => void q.refetch()}
        emptyDescription={L.classesEmpty}
        pageSize={false}
        skeletonRows={2}
      />
      <Typography.Paragraph type="secondary" style={{ marginTop: SPACE.md, marginBottom: 0, fontSize: FONT_SIZE.xs }}>
        {L.classesHint}
      </Typography.Paragraph>
    </Card>
  );
}

function BuoiGanDay() {
  const navigate = useNavigate();
  const q = useMyAttendance();
  return (
    <Card
      title={L.recentTitle}
      extra={
        <Button type="link" onClick={() => navigate('/student/history')}>
          {L.viewAll} <RightOutlined />
        </Button>
      }
    >
      {q.isError ? (
        <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void q.refetch()} />
      ) : q.isPending ? (
        <Skeleton active paragraph={{ rows: 4 }} />
      ) : q.data.length === 0 ? (
        <EmptyState description={L.recentEmpty} />
      ) : (
        <List
          dataSource={q.data.slice(0, SO_BUOI_GAN)}
          renderItem={(r) => (
            <List.Item
              key={r.session.id}
              actions={[
                <Button key="xem" type="link" size="small" onClick={() => navigate(`/student/sessions/${r.session.id}`)}>
                  <RightOutlined />
                </Button>,
              ]}
            >
              <Flex gap={SPACE.lg} align="center" wrap style={{ minWidth: 0 }}>
                {mono(dayjs(r.session.openedAt).format('DD/MM HH:mm'))}
                <span>
                  {mono(r.session.classSectionCode)} · {r.session.classSectionName}
                </span>
                <AttendanceStatusTag status={r.record.status} />
              </Flex>
            </List.Item>
          )}
        />
      )}
    </Card>
  );
}

export function StudentHomePage() {
  const ten = useAuthStore((s) => s.user?.fullName ?? '');
  return (
    <>
      <PageHeader title={L.greeting(ten)} description={L.description} />
      <Flex vertical gap={SPACE.lg}>
        <Flex gap={SPACE.lg} wrap align="flex-start">
          <TheHoSo />
          <BangLop />
        </Flex>
        <BuoiGanDay />
      </Flex>
    </>
  );
}
