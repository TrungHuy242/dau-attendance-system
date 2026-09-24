/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * S-21 — Chi tiet lop hoc phan (goc nhin GIANG VIEN).
 * Hai tab tach bach: danh sach nguoi (kem trang thai ho so khuon mat, UC-19) va
 * lich su buoi diem danh. Moi tab tu chiu 4 trang thai cua rieng no.
 */
import { Alert, Button, Flex, Tabs, Tag, Typography } from 'antd';
import { LeftOutlined, PlayCircleOutlined, PlusOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { useNavigate, useParams } from 'react-router-dom';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { FaceProfileStatusTag } from '@/shared/components/FaceProfileStatusTag';
import { PageHeader } from '@/shared/components/PageHeader';
import { SessionStatusTag } from '@/shared/components/SessionStatusTag';
import { FACE_PROFILE_STATUS, SESSION_STATUS } from '@/shared/constants/attendance';
import type { FaceProfile, Session, Student } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { CLASS_DETAIL_LABEL as L } from '../constants/labels';
import { useClassFaceProfiles, useClassSessions, useClassStudents } from '../hooks/useClassDetail';
import { useMyClassSections } from '../hooks/useMyClassSections';

const mono = (value: string | number) => (
  <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
);

const gio = (iso: string) => dayjs(iso).format('DD/MM/YYYY HH:mm');

const gachNgang = <Typography.Text type="secondary">—</Typography.Text>;

/** Mot dong trong tab sinh vien: thong tin nguoi + trang thai ho so cua nguoi do. */
interface DongSinhVien extends Student {
  faceProfile: FaceProfile | null;
}

function TabSinhVien({ classSectionId }: { classSectionId: string }) {
  const sv = useClassStudents(classSectionId);
  const hs = useClassFaceProfiles(classSectionId);

  const columns: ColumnsType<DongSinhVien> = [
    {
      title: L.studentCode,
      dataIndex: 'studentCode',
      key: 'studentCode',
      sorter: (a, b) => a.studentCode.localeCompare(b.studentCode),
      defaultSortOrder: 'ascend',
      render: (code: string) => mono(code),
    },
    {
      title: L.fullName,
      dataIndex: 'fullName',
      key: 'fullName',
      sorter: (a, b) => a.fullName.localeCompare(b.fullName, 'vi'),
    },
    { title: L.email, dataIndex: 'email', key: 'email' },
    {
      title: L.faceStatus,
      key: 'faceStatus',
      /**
       * Chua co ban ghi ho so KHONG phai la loi du lieu: sinh vien moi vao lop thi
       * chua dang ky. Coi nhu NOT_ENROLLED de cot nay khong bao gio trong — o
       * trong khien nguoi doc phai doan xem la "chua dang ky" hay "chua tai xong".
       */
      render: (_, row) => (
        <FaceProfileStatusTag status={row.faceProfile?.status ?? FACE_PROFILE_STATUS.NOT_ENROLLED} />
      ),
    },
    {
      title: L.faceUpdatedAt,
      key: 'faceUpdatedAt',
      render: (_, row) => (row.faceProfile?.updatedAt ? mono(gio(row.faceProfile.updatedAt)) : gachNgang),
    },
    {
      title: L.verifiedBy,
      key: 'verifiedBy',
      render: (_, row) => row.faceProfile?.verifiedByName ?? gachNgang,
    },
  ];

  // 1/4 — LOI. Mot trong hai nguon hong thi ca tab bao loi: bang sinh vien thieu
  // cot trang thai ho so la nua su that, de hieu nham la "ca lop chua dang ky".
  if (sv.isError || hs.isError) {
    return (
      <ErrorState
        title={L.studentsError}
        description={L.errorDescription}
        onRetry={() => {
          void sv.refetch();
          void hs.refetch();
        }}
      />
    );
  }

  // 2/4 — RONG.
  if (sv.data && sv.data.length === 0) {
    return (
      <Flex vertical align="center" gap={SPACE.sm} style={{ paddingBlock: SPACE.xxl }}>
        <EmptyState description={L.studentsEmpty} />
        <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
          {L.studentsEmptyHint}
        </Typography.Text>
      </Flex>
    );
  }

  const theoStudentId = new Map((hs.data ?? []).map((p) => [p.studentId, p]));
  const rows: DongSinhVien[] = (sv.data ?? []).map((s) => ({
    ...s,
    faceProfile: theoStudentId.get(s.id) ?? null,
  }));

  return (
    <>
      {/* 3/4 — DANG TAI (DataTable tu ve Skeleton). 4/4 — CO DU LIEU. */}
      <DataTable<DongSinhVien>
        rowKey="id"
        columns={columns}
        dataSource={sv.data ? rows : undefined}
        isLoading={sv.isPending || hs.isPending}
        pageSize={20}
      />
      <Typography.Paragraph
        type="secondary"
        style={{ marginTop: SPACE.md, marginBottom: 0, fontSize: FONT_SIZE.xs }}
      >
        {L.faceHint}
      </Typography.Paragraph>
    </>
  );
}

function TabBuoiDiemDanh({ classSectionId }: { classSectionId: string }) {
  const navigate = useNavigate();
  const { data, isPending, isError, refetch } = useClassSessions(classSectionId);

  const columns: ColumnsType<Session> = [
    {
      title: L.openedAt,
      dataIndex: 'openedAt',
      key: 'openedAt',
      sorter: (a, b) => a.openedAt.localeCompare(b.openedAt),
      defaultSortOrder: 'descend',
      render: (iso: string) => mono(gio(iso)),
    },
    {
      title: L.periods,
      dataIndex: 'periods',
      key: 'periods',
      align: 'right',
      render: (p: number) => mono(p),
    },
    {
      title: L.status,
      dataIndex: 'status',
      key: 'status',
      render: (_, row) => <SessionStatusTag status={row.status} />,
    },
    {
      title: L.present,
      key: 'present',
      align: 'right',
      render: (_, row) => mono(`${row.stats.present}/${row.stats.total}`),
    },
    { title: L.byFace, key: 'byFace', align: 'right', render: (_, row) => mono(row.stats.byFace) },
    {
      title: L.byManual,
      key: 'byManual',
      align: 'right',
      render: (_, row) => mono(row.stats.byManual),
    },
    {
      title: L.presenceTracking,
      key: 'presenceTracking',
      render: (_, row) => (
        <Typography.Text type={row.presenceTrackingEnabled ? undefined : 'secondary'}>
          {row.presenceTrackingEnabled ? L.presenceOn : L.presenceOff}
        </Typography.Text>
      ),
    },
    { title: L.lecturerName, dataIndex: 'lecturerName', key: 'lecturerName' },
    {
      title: '',
      key: 'actions',
      // Loi vao S-25. Buoi dang mo thi di tu dai bang tren dau trang, khong lap lai o day.
      render: (_, row) =>
        row.status === SESSION_STATUS.OPEN ? null : (
          <Button
            type="link"
            size="small"
            style={{ paddingInline: 0 }}
            onClick={() => navigate(`/lecturer/session/${row.id}/review`)}
          >
            {row.status === SESSION_STATUS.CLOSED ? L.reviewSession : L.viewSession}
          </Button>
        ),
    },
  ];

  if (isError) {
    return (
      <ErrorState
        title={L.sessionsError}
        description={L.errorDescription}
        onRetry={() => void refetch()}
      />
    );
  }

  if (data && data.length === 0) {
    return (
      <Flex vertical align="center" gap={SPACE.sm} style={{ paddingBlock: SPACE.xxl }}>
        <EmptyState description={L.sessionsEmpty} />
        <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
          {L.sessionsEmptyHint}
        </Typography.Text>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => navigate(`/lecturer/session?classId=${classSectionId}`)}
        >
          {L.openSession}
        </Button>
      </Flex>
    );
  }

  return (
    <>
      <DataTable<Session>
        rowKey="id"
        columns={columns}
        dataSource={data}
        isLoading={isPending}
        pageSize={20}
      />
      <Typography.Paragraph
        type="secondary"
        style={{ marginTop: SPACE.md, marginBottom: 0, fontSize: FONT_SIZE.xs }}
      >
        {L.lecturerSnapshotHint}
      </Typography.Paragraph>
    </>
  );
}

export function ClassDetailPage() {
  const { classId = '' } = useParams();
  const navigate = useNavigate();

  /**
   * Thong tin lop lay tu chinh danh sach lop phu trach, khong tu mot endpoint
   * chi tiet rieng. Nho vay pham vi RBAC co san: lop khong nam trong danh sach
   * nghia la GV khong phu trach, va man hinh bao khong tim thay thay vi hien
   * du lieu cua lop nguoi khac. Backend van kiem doc lap o tung endpoint con.
   */
  const { data: cacLop, isPending, isError, refetch } = useMyClassSections();
  const lop = cacLop?.find((c) => c.id === classId);

  // Chi hoi khi da biet lop nay thuoc phan cong cua minh — xem chu thich o hook.
  const cacBuoi = useClassSessions(classId, Boolean(lop));
  const buoiDangMo = cacBuoi.data?.find((s) => s.status === SESSION_STATUS.OPEN);

  const quayLai = (
    <Button
      type="link"
      size="small"
      style={{ paddingInline: 0 }}
      onClick={() => navigate('/lecturer')}
    >
      <LeftOutlined /> {L.back}
    </Button>
  );

  if (isError) {
    return (
      <>
        {quayLai}
        <ErrorState
          title={L.notFoundTitle}
          description={L.errorDescription}
          onRetry={() => void refetch()}
        />
      </>
    );
  }

  if (isPending) {
    return (
      <>
        {quayLai}
        <DataTable rowKey="id" columns={[]} dataSource={undefined} isLoading />
      </>
    );
  }

  // Lop khong nam trong danh sach phu trach — hoac ma lop tren duong dan sai.
  if (!lop) {
    return (
      <>
        {quayLai}
        <ErrorState title={L.notFoundTitle} description={L.notFoundDesc} />
      </>
    );
  }

  return (
    <>
      {quayLai}

      <PageHeader
        title={`${lop.code} · ${lop.name}`}
        /*
         * Dong phu la mot hang nhan/gia tri, KHONG dung <Descriptions>:
         * component do ve ra mot <table>, ma `PageHeader` boc `description`
         * trong <Typography.Text> (tuc la mot <span>). Bang long trong span la
         * HTML sai — trinh duyet van ve ra duoc nhung do la may man, khong phai
         * hop le.
         */
        description={
          <Flex gap={SPACE.lg} wrap>
            {[
              { nhan: L.credits, gia_tri: String(lop.credits) },
              { nhan: L.studentCount, gia_tri: String(lop.studentCount) },
              { nhan: L.totalPeriods, gia_tri: String(lop.totalPeriods) },
              { nhan: L.absenceThreshold, gia_tri: `${lop.absenceThresholdPercent}%` },
            ].map(({ nhan, gia_tri }) => (
              <span key={nhan}>
                {/*
                  Nhan lui mot bac (mau chu phu + co nho hon mot bac), gia tri giu
                  mau chu chinh. Font mono MOT MINH khong tao duoc phan cap: no
                  chi doi hinh dang chu chu khong doi do noi bat, nen ca hang doc
                  ra phang li. Cung loi da sua o dong phu cua PageHeader.
                */}
                <span style={{ fontSize: FONT_SIZE.sm, color: PALETTE.textSecondary }}>{nhan}</span>{' '}
                <span style={{ color: PALETTE.textPrimary }}>{mono(gia_tri)}</span>
              </span>
            ))}
          </Flex>
        }
        extra={
          buoiDangMo ? (
            <Button
              type="primary"
              icon={<PlayCircleOutlined />}
              onClick={() => navigate(`/lecturer/session/${buoiDangMo.id}/recognition`)}
            >
              {L.goRecognition}
            </Button>
          ) : (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => navigate(`/lecturer/session?classId=${lop.id}`)}
            >
              {L.openSession}
            </Button>
          )
        }
      />

      {/*
        BR-02 — mot lop toi da mot buoi OPEN. Noi ro ra thay vi chi doi nut:
        nut doi nghia ma khong giai thich thi nguoi dung tu doan, va thuong
        doan sai.
      */}
      {buoiDangMo ? (
        <Alert
          type="info"
          showIcon
          message={L.openBannerTitle}
          description={L.openBannerDesc(gio(buoiDangMo.openedAt), buoiDangMo.periods)}
          style={{ marginBottom: SPACE.base }}
        />
      ) : null}

      <Tabs
        items={[
          {
            key: 'students',
            label: (
              <>
                {L.tabStudents}{' '}
                <Tag
                  style={{
                    marginInlineEnd: 0,
                    fontFamily: FONT.mono,
                    color: PALETTE.textSecondary,
                    background: PALETTE.bgMuted,
                    borderColor: PALETTE.border,
                  }}
                >
                  {lop.studentCount}
                </Tag>
              </>
            ),
            children: <TabSinhVien classSectionId={lop.id} />,
          },
          {
            key: 'sessions',
            label: L.tabSessions,
            children: <TabBuoiDiemDanh classSectionId={lop.id} />,
          },
        ]}
      />
    </>
  );
}
