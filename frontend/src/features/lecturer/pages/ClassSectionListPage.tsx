/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * KHONG khai macrostructure: bo tu vung macrostructure cua Hallmark (Bento,
 * Marquee, Specimen...) la tu vung landing page, va CLAUDE.md muc 11 cam mang
 * chung vao ung dung quan tri nay. Man hinh nay la bang du lieu cua AntD, lay
 * token tu design.md — do la thu can tuyen bo.
 */
import { Button, Flex, Tag, Typography } from 'antd';
import { InboxOutlined, RightOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { useNavigate } from 'react-router-dom';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import type { ClassSection } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { CLASS_SECTION_LABEL as L } from '../constants/labels';
import { useMyClassSections } from '../hooks/useMyClassSections';

/**
 * So lieu trong bang dung JetBrains Mono (CLAUDE.md muc 11).
 * `tabular-nums` la thua voi mot font monospace nhung viet ra de khoi phai nho:
 * doi font ma quen dong nay la cac cot so lech ngay.
 */
const mono = (value: string | number) => (
  <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
);

export function ClassSectionListPage() {
  const navigate = useNavigate();
  const { data, isPending, isError, refetch, isRefetching } = useMyClassSections();

  const columns: ColumnsType<ClassSection> = [
    {
      title: L.code,
      dataIndex: 'code',
      key: 'code',
      sorter: (a, b) => a.code.localeCompare(b.code),
      defaultSortOrder: 'ascend',
      render: (code: string) => mono(code),
    },
    {
      title: L.name,
      dataIndex: 'name',
      key: 'name',
      sorter: (a, b) => a.name.localeCompare(b.name, 'vi'),
    },
    {
      title: L.credits,
      dataIndex: 'credits',
      key: 'credits',
      align: 'right',
      render: (credits: number) => mono(credits),
    },
    {
      title: L.studentCount,
      dataIndex: 'studentCount',
      key: 'studentCount',
      align: 'right',
      sorter: (a, b) => a.studentCount - b.studentCount,
      render: (count: number) =>
        /**
         * Lop chua co sinh vien khong phai loi, chi la chua import danh sach.
         * Dung tone trung tinh (slate) chu khong phai mau canh bao — dai mau am
         * danh rieng cho ngu nghia trang thai vang/loi (CLAUDE.md muc 11).
         * Kem chu va icon de doc duoc ca khi in den trang.
         */
        count === 0 ? (
          <Tag
            icon={<InboxOutlined />}
            style={{
              color: PALETTE.slate,
              background: PALETTE.slateBg,
              borderColor: PALETTE.slateBorder,
              marginInlineEnd: 0,
            }}
          >
            {L.noStudent}
          </Tag>
        ) : (
          mono(count)
        ),
    },
    {
      title: L.totalPeriods,
      dataIndex: 'totalPeriods',
      key: 'totalPeriods',
      align: 'right',
      render: (periods: number) => mono(periods),
    },
    {
      title: L.absenceThreshold,
      dataIndex: 'absenceThresholdPercent',
      key: 'absenceThresholdPercent',
      align: 'right',
      render: (percent: number) => mono(`${percent}%`),
    },
    {
      title: L.actions,
      key: 'actions',
      align: 'right',
      render: (_, row) => (
        <Button type="link" size="small" onClick={() => navigate(`/lecturer/classes/${row.id}`)}>
          {L.detail} <RightOutlined />
        </Button>
      ),
    },
  ];

  /**
   * Dong phu duoi tieu de. Truoc day so lop nam o vung PHAI cua PageHeader;
   * o man 1440px no van sang tan mep, cach tieu de gan het chieu ngang va doc
   * nhu mot mau lac long. Vung phai de danh cho nut thao tac chinh.
   */
  const moTa =
    data && data.length > 0 ? (
      <>
        {L.countPrefix} {mono(data.length)} {L.countSuffix}
      </>
    ) : (
      L.pageDescription
    );

  const header = <PageHeader title={L.pageTitle} description={moTa} />;

  // 1/4 — LOI: hien ca trang loi kem nut thu lai, khong hien bang rong cho co le.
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

  /**
   * 2/4 — RONG: giang vien chua duoc phan cong lop nao.
   *
   * Khong dung trang thai rong CUA BANG o day. Bang rong van ve hang tieu de
   * va thanh phan trang "0-0 tren 0 dong" — ba mon do noi that vay quanh mot
   * su vang mat. Khong co lop nao thi khong co bang, chi co mot cau giai thich
   * va mot duong di tiep.
   */
  if (data && data.length === 0) {
    return (
      <>
        {header}
        <Flex vertical align="center" gap={SPACE.sm} style={{ paddingBlock: SPACE.xxl }}>
          <EmptyState description={L.empty} />
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
            {L.emptyHint}
          </Typography.Text>
        </Flex>
      </>
    );
  }

  return (
    <>
      {header}

      {/* 3/4 — DANG TAI: DataTable tu ve Skeleton. 4/4 — CO DU LIEU: bang. */}
      <DataTable<ClassSection>
        rowKey="id"
        columns={columns}
        dataSource={data}
        isLoading={isPending || isRefetching}
        pageSize={20}
      />

      {/*
       * Giai thich nguong vang de o day chu khong nhet vao Tooltip tren tieu de cot:
       * tooltip chi mo khi ro chuot, nguoi dung may bang khong bao gio thay
       * ("hover-only affordance" trong danh sach anti-pattern cua Hallmark).
       */}
      <Typography.Paragraph
        type="secondary"
        style={{ marginTop: SPACE.md, marginBottom: 0, fontSize: FONT_SIZE.xs }}
      >
        {L.thresholdHint}
      </Typography.Paragraph>
    </>
  );
}
