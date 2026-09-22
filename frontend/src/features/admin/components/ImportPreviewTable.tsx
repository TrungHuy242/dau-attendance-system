import { Alert, Flex, Table, Tag, Tooltip, Typography } from 'antd';
import { WarningOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import {
  IMPORT_ROW_KIND,
  IMPORT_ROW_KIND_LABEL,
  type ImportRowKind,
} from '@/shared/constants/imports';
import type { ImportPreviewResponse, ImportPreviewRow } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { IMPORT_LABEL as L } from '../constants/labels';

const mono = (v: string | number) => (
  <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>
);

/**
 * Ba loai dong phan biet bang MAU + CHU + VIEN, khong chi bang mau
 * (CLAUDE.md muc 11: chup den trang van phai doc duoc).
 */
const TONE: Record<ImportRowKind, { color: string; bg: string; border: string }> = {
  NEW: { color: PALETTE.success, bg: PALETTE.successBg, border: PALETTE.successBorder },
  EXISTING: { color: PALETTE.slate, bg: PALETTE.slateBg, border: PALETTE.slateBorder },
  ERROR: { color: PALETTE.error, bg: PALETTE.errorBg, border: PALETTE.errorBorder },
};

function O({ kind }: { kind: ImportRowKind }) {
  const t = TONE[kind];
  return (
    <Tag style={{ color: t.color, background: t.bg, borderColor: t.border, marginInlineEnd: 0 }}>
      {IMPORT_ROW_KIND_LABEL[kind]}
    </Tag>
  );
}

const columns: ColumnsType<ImportPreviewRow> = [
  { title: L.colRow, dataIndex: 'row', key: 'row', align: 'right', render: (v: number) => mono(v) },
  {
    title: L.colKind,
    dataIndex: 'kind',
    key: 'kind',
    render: (k: ImportRowKind) => <O kind={k} />,
  },
  {
    title: L.colStudentCode,
    dataIndex: 'studentCode',
    key: 'studentCode',
    render: (v: string | null) => (v ? mono(v) : <Typography.Text type="secondary">—</Typography.Text>),
  },
  {
    title: L.colFullName,
    dataIndex: 'fullName',
    key: 'fullName',
    render: (v: string | null) => v ?? <Typography.Text type="secondary">—</Typography.Text>,
  },
  {
    title: L.colEmail,
    dataIndex: 'email',
    key: 'email',
    render: (v: string | null) =>
      v ? <span style={{ fontFamily: FONT.mono }}>{v}</span> : <Typography.Text type="secondary">—</Typography.Text>,
  },
  {
    title: L.colNote,
    key: 'note',
    render: (_, row) => {
      if (row.errors.length > 0) {
        return (
          <Flex vertical gap={SPACE.xs}>
            {row.errors.map((e, i) => (
              <Typography.Text key={i} style={{ color: PALETTE.error, fontSize: FONT_SIZE.sm }}>
                {e.column}: {e.message}
              </Typography.Text>
            ))}
          </Flex>
        );
      }
      // Ho ten lech: canh bao chu KHONG chan. Co the go nham, cung co the doi
      // ten that — he thong khong doan thay nguoi dung.
      if (row.existingFullName) {
        return (
          <Tooltip title={L.nameMismatchDetail(row.existingFullName)}>
            <Tag
              icon={<WarningOutlined />}
              style={{
                color: PALETTE.warning,
                background: PALETTE.warningBg,
                borderColor: PALETTE.warningBorder,
                marginInlineEnd: 0,
                whiteSpace: 'normal',
              }}
            >
              {L.nameMismatch}
            </Tag>
          </Tooltip>
        );
      }
      return null;
    },
  },
];

export function ImportPreviewTable({ data }: { data: ImportPreviewResponse }) {
  const coLoi = data.errorCount > 0;

  return (
    <>
      {/* Phai o TREN bang: nguoi dung can biet truoc khi bam, khong phai sau. */}
      <Alert
        type="info"
        showIcon
        message={L.addOnlyNote}
        style={{ marginBottom: SPACE.base }}
      />

      {/* Nguoi bam nhap la nguoi phat mat khau — phai biet truoc, khong doan sau. */}
      {data.newCount > 0 ? (
        <Alert
          type="warning"
          showIcon
          message={L.initialPasswordNote}
          style={{ marginBottom: SPACE.base }}
        />
      ) : null}

      {coLoi ? (
        <Alert type="error" showIcon message={L.blockedByErrors} style={{ marginBottom: SPACE.base }} />
      ) : null}

      <Flex gap={SPACE.lg} wrap style={{ marginBottom: SPACE.base }}>
        {(
          [
            [L.summaryNew, data.newCount, IMPORT_ROW_KIND.NEW],
            [L.summaryExisting, data.existingCount, IMPORT_ROW_KIND.EXISTING],
            [L.summaryError, data.errorCount, IMPORT_ROW_KIND.ERROR],
            [L.summaryTotal, data.totalRows, null],
          ] as const
        ).map(([nhan, so, kind]) => (
          <Flex key={nhan} vertical gap={SPACE.xs}>
            <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
              {nhan}
            </Typography.Text>
            <span
              style={{
                fontFamily: FONT.mono,
                fontSize: FONT_SIZE.xl,
                fontVariantNumeric: 'tabular-nums',
                color: kind ? TONE[kind].color : PALETTE.textPrimary,
              }}
            >
              {so}
            </span>
          </Flex>
        ))}
      </Flex>

      <Table<ImportPreviewRow>
        rowKey="row"
        size="middle"
        columns={columns}
        dataSource={data.rows}
        pagination={false}
        scroll={{ x: 'max-content' }}
      />
    </>
  );
}
