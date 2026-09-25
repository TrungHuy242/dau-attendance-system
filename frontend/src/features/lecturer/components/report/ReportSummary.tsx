import { Card, Flex, Table, Typography } from 'antd';
import dayjs from 'dayjs';
import { MANUAL_REASON_LABEL, type ManualReason } from '@/shared/constants/attendance';
import type { AttendanceReportSummary } from '@/shared/schemas';
import { FONT, FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { REPORT_LABEL as L } from '../../constants/labels';

const mono = (v: string | number) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;

/** Mot the so lieu: nhan, con so lon (mono), dong giai thich. Hairline, khong do bong. */
function TheSo({ nhan, so, chu }: { nhan: string; so: string; chu: string }) {
  return (
    <Card size="small" style={{ flex: '1 1 240px', minWidth: 0 }}>
      <Flex vertical gap={SPACE.xs}>
        <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
          {nhan}
        </Typography.Text>
        <span style={{ fontFamily: FONT.mono, fontSize: FONT_SIZE.xxl, fontVariantNumeric: 'tabular-nums' }}>{so}</span>
        <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
          {chu}
        </Typography.Text>
      </Flex>
    </Card>
  );
}

/**
 * Chi so van hanh cua lop: NFR-01 (ty le thu cong, don vi cap SV–buoi) va so ca "nhan
 * nham nguoi" GV phat hien (Phu luc A.14). Bang nguyen nhan thay cho bieu do — ban
 * toi gian cua bao cao tien do 25/09/2026.
 */
export function ReportSummary({ s }: { s: AttendanceReportSummary }) {
  const nguyenNhan = (Object.keys(s.manualByReason) as ManualReason[]).map((k) => ({
    key: k,
    reason: MANUAL_REASON_LABEL[k],
    count: s.manualByReason[k],
  }));

  return (
    <Flex vertical gap={SPACE.base}>
      <Flex gap={SPACE.base} wrap>
        <TheSo
          nhan={L.manualRate}
          so={`${s.manualRatePercent}%`}
          chu={`${L.manualRateHint(s.manualStudentSessions, s.totalStudentSessions)}. ${L.manualRateNote}`}
        />
        <TheSo nhan={L.falseAccept} so={String(s.faceFalseAcceptCount)} chu={L.falseAcceptHint} />
      </Flex>
      <Card size="small" title={L.byReasonTitle}>
        <Table
          size="small"
          pagination={false}
          rowKey="key"
          dataSource={nguyenNhan}
          columns={[
            { title: L.reason, dataIndex: 'reason', key: 'reason' },
            { title: L.count, dataIndex: 'count', key: 'count', align: 'right', render: (v: number) => mono(v) },
          ]}
        />
      </Card>
      <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
        {L.generatedAt} {mono(dayjs(s.generatedAt).format('HH:mm DD/MM/YYYY'))}
      </Typography.Text>
    </Flex>
  );
}
