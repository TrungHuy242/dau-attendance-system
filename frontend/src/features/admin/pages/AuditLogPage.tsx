/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * File 01 muc 4.4 — Audit Log CHI DOC.
 * KHONG nut sua, KHONG nut xoa, KHONG nut xuat file. Khong co ca o dang an:
 * mot nut an van la mot endpoint co that o dau do, va day la noi khong duoc
 * co endpoint nhu vay.
 */
import { useState } from 'react';
import { DatePicker, Flex, Input, Select, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs, { type Dayjs } from 'dayjs';
import { DataTable } from '@/shared/components/DataTable';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { ROLE, ROLE_LABEL } from '@/shared/constants/roles';
import type { AuditLog } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { AuditLogDrawer } from '../components/AuditLogDrawer';
import {
  AUDIT_ACTION_LABEL,
  AUDIT_LABEL as L,
  TARGET_TYPE_LABEL,
} from '../constants/labels';
import { useAuditLogs } from '../hooks/useAuditLogs';

const mono = (v: string) => (
  <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>
);

const TRANG_DAU = 1;
const CO_TRANG = 20;

export function AuditLogPage() {
  const [page, setPage] = useState(TRANG_DAU);
  const [search, setSearch] = useState('');
  const [actorRole, setActorRole] = useState<string | undefined>();
  const [action, setAction] = useState<string | undefined>();
  const [targetType, setTargetType] = useState<string | undefined>();
  const [khoang, setKhoang] = useState<[Dayjs, Dayjs] | null>(null);
  const [dangXem, setDangXem] = useState<AuditLog | null>(null);

  const truyVan = {
    page,
    pageSize: CO_TRANG,
    search,
    actorRole,
    action,
    targetType,
    from: khoang?.[0].startOf('day').toISOString(),
    to: khoang?.[1].endOf('day').toISOString(),
  };
  const { data, isPending, isError, refetch } = useAuditLogs(truyVan);

  const doiLoc = <T,>(dat: (v: T) => void) => (v: T) => {
    dat(v);
    setPage(TRANG_DAU);
  };

  const columns: ColumnsType<AuditLog> = [
    {
      title: L.time,
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (v: string) => mono(dayjs(v).format('DD/MM/YYYY HH:mm')),
    },
    {
      title: L.actor,
      key: 'actor',
      render: (_, row) => (
        <Flex vertical>
          <span>{row.actorName}</span>
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
            {ROLE_LABEL[row.actorRole]}
          </Typography.Text>
        </Flex>
      ),
    },
    {
      title: L.action,
      dataIndex: 'action',
      key: 'action',
      render: (v: string) => AUDIT_ACTION_LABEL[v] ?? v,
    },
    {
      title: L.target,
      key: 'target',
      render: (_, row) => (
        <Flex vertical>
          <span>{row.targetLabel}</span>
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
            {TARGET_TYPE_LABEL[row.targetType] ?? row.targetType}
          </Typography.Text>
        </Flex>
      ),
    },
    {
      title: L.reason,
      dataIndex: 'reason',
      key: 'reason',
      render: (v: string | null) =>
        v ?? (
          // Khong co ly do khong phai thieu sot — nhieu thao tac khong mang
          // nhan 📝. Noi ro de nguoi doc khong di tim mot thu khong ton tai.
          <Tag
            style={{
              color: PALETTE.slate,
              background: PALETTE.slateBg,
              borderColor: PALETTE.slateBorder,
              marginInlineEnd: 0,
            }}
          >
            {L.noReason}
          </Tag>
        ),
    },
  ];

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

  const rong = data && data.items.length === 0;
  const coLoc = Boolean(search || actorRole || action || targetType || khoang);

  return (
    <>
      {header}

      <Flex gap={SPACE.sm} wrap style={{ marginBottom: SPACE.base }}>
        <Input.Search
          allowClear
          placeholder={L.searchPlaceholder}
          onSearch={doiLoc((v: string) => setSearch(v.trim()))}
          style={{ maxWidth: 300 }}
        />
        <Select
          allowClear
          placeholder={L.allRoles}
          style={{ minWidth: 160 }}
          value={actorRole}
          onChange={doiLoc(setActorRole)}
          options={Object.values(ROLE).map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
        />
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder={L.allActions}
          style={{ minWidth: 220 }}
          value={action}
          onChange={doiLoc(setAction)}
          options={Object.entries(AUDIT_ACTION_LABEL).map(([value, label]) => ({ value, label }))}
        />
        <Select
          allowClear
          placeholder={L.allTargets}
          style={{ minWidth: 180 }}
          value={targetType}
          onChange={doiLoc(setTargetType)}
          options={Object.entries(TARGET_TYPE_LABEL).map(([value, label]) => ({ value, label }))}
        />
        <DatePicker.RangePicker
          format="DD/MM/YYYY"
          placeholder={['Từ ngày', 'Đến ngày']}
          value={khoang}
          onChange={(v) => {
            setKhoang(v as [Dayjs, Dayjs] | null);
            setPage(TRANG_DAU);
          }}
        />
      </Flex>

      {rong ? (
        <EmptyState description={coLoc ? L.emptyFilter : L.empty} />
      ) : (
        <DataTable<AuditLog>
          rowKey="id"
          columns={columns}
          dataSource={data?.items}
          isLoading={isPending}
          onRow={(row) => ({
            onClick: () => setDangXem(row),
            style: { cursor: 'pointer' },
          })}
          pagination={{
            current: data?.page ?? TRANG_DAU,
            pageSize: data?.pageSize ?? CO_TRANG,
            total: data?.total ?? 0,
            onChange: setPage,
            showSizeChanger: false,
            showTotal: (total, range) => `${range[0]}–${range[1]} trên ${total} thao tác`,
          }}
        />
      )}

      <Typography.Paragraph
        type="secondary"
        style={{ marginTop: SPACE.md, marginBottom: 0, fontSize: FONT_SIZE.xs }}
      >
        {L.readOnlyNote}
      </Typography.Paragraph>

      <AuditLogDrawer log={dangXem} onClose={() => setDangXem(null)} />
    </>
  );
}
