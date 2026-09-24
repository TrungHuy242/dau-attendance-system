/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * S-29 — Dang ky khuon mat co GV giam sat (UC-14, UC-18, BR-14).
 * Trai: danh sach SV cua lop. Phai: mot luot dang ky cho SV dang chon.
 * KHONG co nut tai anh len o bat ky dau (BR-18, CLAUDE.md muc 8).
 */
import { useState } from 'react';
import { Button, Card, Flex, Select, Tag, Typography } from 'antd';
import { CheckCircleOutlined, MinusCircleOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { useSearchParams } from 'react-router-dom';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { FaceProfileStatusTag } from '@/shared/components/FaceProfileStatusTag';
import { PageHeader } from '@/shared/components/PageHeader';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import type { FaceProfile } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { EnrollmentPanel } from '../components/EnrollmentPanel';
import { ENROLLMENT_LABEL as L } from '../constants/labels';
import { useClassFaceProfiles } from '../hooks/useClassDetail';
import { useMyClassSections } from '../hooks/useMyClassSections';

const mono = (v: string) => <span style={{ fontFamily: FONT.mono }}>{v}</span>;

/** Do rong o chon lop — hang so co ten, cung tien le `CARD_WIDTH`. */
const O_CHON_LOP = 320;
/**
 * Be rong "mong muon" cua hai cot. Duoi tong hai so nay, cot phai tu xuong dong
 * (flex-wrap) — khong can media query rieng.
 */
const COT_BANG = 480;
const COT_DANG_KY = 400;

/** Ly do KHONG dang ky duoc, hoac `null` neu duoc. Thu tu kiem trung thu tu cua may chu. */
function lyDoChan(p: FaceProfile): string | null {
  if (!p.hasConsent) return L.blockedNoConsent;
  if (p.status === FACE_PROFILE_STATUS.DISABLED) return L.blockedDisabled;
  return null;
}

/**
 * Thu tu "can lam truoc" cho cot trang thai — thu tu MAC DINH cua bang.
 *
 * Truoc day bang sap theo MSSV, ma SV chua dang ky lai don o cuoi pool: lop 88
 * nguoi thi GV phai lat toi trang 9 moi thay dung nhung nguoi man hinh nay ton
 * tai de phuc vu. Nguoi can dang ky len dau; nguoi khong dang ky duoc xuong cuoi.
 */
function thuTuCanLam(p: FaceProfile): number {
  if (lyDoChan(p)) return 4;
  switch (p.status) {
    case FACE_PROFILE_STATUS.NOT_ENROLLED:
      return 0;
    case FACE_PROFILE_STATUS.PENDING:
      return 1;
    case FACE_PROFILE_STATUS.REPLACED:
      return 2;
    default:
      return 3;
  }
}

/** Nhan dong y: khac nhau ca HINH icon lan chu, doc duoc khi in den trang. */
function NhanDongY({ co }: { co: boolean }) {
  return co ? (
    <Typography.Text type="secondary">
      <CheckCircleOutlined /> {L.consentYes}
    </Typography.Text>
  ) : (
    <Typography.Text style={{ color: PALETTE.warning }}>
      <MinusCircleOutlined /> {L.consentNo}
    </Typography.Text>
  );
}

export function EnrollmentPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const cacLop = useMyClassSections();
  const lopDauTien = cacLop.data?.[0]?.id ?? '';
  const classId = searchParams.get('classId') ?? lopDauTien;
  const lopHopLe = cacLop.data?.some((c) => c.id === classId) ?? false;

  const hoSo = useClassFaceProfiles(classId, lopHopLe);
  const [dangChon, setDangChon] = useState<string | null>(null);
  const svDangChon = hoSo.data?.find((p) => p.studentId === dangChon) ?? null;

  const header = <PageHeader title={L.pageTitle} description={L.pageDescription} />;

  if (cacLop.isError) {
    return (
      <>
        {header}
        <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void cacLop.refetch()} />
      </>
    );
  }
  if (cacLop.isPending) {
    return (
      <>
        {header}
        <DataTable rowKey="id" columns={[]} dataSource={undefined} isLoading />
      </>
    );
  }
  if (cacLop.data.length === 0) {
    return (
      <>
        {header}
        <Flex vertical align="center" gap={SPACE.sm} style={{ paddingBlock: SPACE.xxl }}>
          <EmptyState description={L.noClassTitle} />
          <Typography.Text type="secondary">{L.noClassDesc}</Typography.Text>
        </Flex>
      </>
    );
  }

  const columns: ColumnsType<FaceProfile> = [
    {
      title: L.studentCode,
      dataIndex: 'studentCode',
      key: 'studentCode',
      sorter: (a, b) => a.studentCode.localeCompare(b.studentCode),
      render: mono,
    },
    { title: L.fullName, dataIndex: 'fullName', key: 'fullName' },
    {
      title: L.faceStatus,
      key: 'status',
      // Hoa thi giu thu tu MSSV cua may chu (sap xep on dinh).
      sorter: (a, b) => thuTuCanLam(a) - thuTuCanLam(b),
      defaultSortOrder: 'ascend',
      render: (_, p) => <FaceProfileStatusTag status={p.status} />,
    },
    { title: L.consent, key: 'consent', render: (_, p) => <NhanDongY co={p.hasConsent} /> },
    {
      title: '',
      key: 'action',
      align: 'right',
      render: (_, p) => {
        const chan = lyDoChan(p);
        if (chan) return <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>{chan}</Typography.Text>;
        if (p.studentId === dangChon) return <Tag style={{ marginInlineEnd: 0 }}>{L.selected}</Tag>;
        return (
          <Button size="small" onClick={() => setDangChon(p.studentId)}>
            {p.status === FACE_PROFILE_STATUS.ACTIVE ? L.reEnroll : L.enroll}
          </Button>
        );
      },
    },
  ];

  return (
    <>
      {header}

      {/*
        `wrap` + `maxWidth: 100%`: o 320px, nhan + o chon rong co dinh 320px tran
        ngang 33px (do bang Playwright). Cho o chon co lai theo man hinh.
      */}
      <Flex align="center" gap={SPACE.sm} wrap style={{ marginBottom: SPACE.base }}>
        <Typography.Text type="secondary">{L.classSection}</Typography.Text>
        <Select
          style={{ width: O_CHON_LOP, maxWidth: '100%' }}
          value={lopHopLe ? classId : undefined}
          placeholder={L.classSectionPlaceholder}
          options={cacLop.data.map((c) => ({ value: c.id, label: `${c.code} · ${c.name}` }))}
          onChange={(id: string) => {
            setDangChon(null);
            setSearchParams({ classId: id });
          }}
        />
      </Flex>

      <Flex gap={SPACE.lg} wrap align="flex-start">
        <div style={{ flex: `1 1 ${COT_BANG}px`, minWidth: 0 }}>
          {hoSo.isError ? (
            <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void hoSo.refetch()} />
          ) : hoSo.data && hoSo.data.length === 0 ? (
            <EmptyState description={L.studentsEmpty} />
          ) : (
            <DataTable<FaceProfile>
              rowKey="studentId"
              columns={columns}
              dataSource={hoSo.data}
              isLoading={hoSo.isPending}
              pageSize={10}
            />
          )}
        </div>

        <Card style={{ flex: `1 1 ${COT_DANG_KY}px`, minWidth: 0 }}>
          {svDangChon ? (
            <EnrollmentPanel
              key={svDangChon.studentId}
              classSectionId={classId}
              profile={svDangChon}
              onDone={() => setDangChon(null)}
            />
          ) : (
            <Flex vertical align="center" gap={SPACE.xs} style={{ paddingBlock: SPACE.xl }}>
              <EmptyState description={L.pickStudentTitle} />
              <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
                {L.pickStudentHint}
              </Typography.Text>
            </Flex>
          )}
        </Card>
      </Flex>

      <Typography.Paragraph type="secondary" style={{ marginTop: SPACE.md, marginBottom: 0, fontSize: FONT_SIZE.xs }}>
        {L.noUploadNote}
      </Typography.Paragraph>
    </>
  );
}
