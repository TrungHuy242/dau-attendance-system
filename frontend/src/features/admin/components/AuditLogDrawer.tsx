import { Alert, Descriptions, Drawer, Skeleton, Table, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { ROLE_LABEL } from '@/shared/constants/roles';
import type { AttendanceChange, AuditLog } from '@/shared/schemas';
import { FONT, PALETTE, SPACE } from '@/shared/theme/tokens';
import { fieldLabel, formatChangeValue } from '@/shared/utils/attendanceChange';
import { useAttendanceChanges } from '../hooks/useAuditLogs';
import { AUDIT_ACTION_LABEL, AUDIT_LABEL as L, TARGET_TYPE_LABEL } from '../constants/labels';

const mono = (v: string) => <span style={{ fontFamily: FONT.mono }}>{v}</span>;

/** Hanh dong co lich su gia tri cu -> moi. */
const CO_LICH_SU = 'AttendanceRecord';

// Ten truong + gia tri dich sang tieng Viet (truoc 12/11/2026 hien tho "status · PRESENT -> ABSENT").
const cotThayDoi: ColumnsType<AttendanceChange> = [
  { title: L.changeField, dataIndex: 'field', key: 'field', render: (v: string) => fieldLabel(v) },
  {
    title: L.changeOld,
    dataIndex: 'oldValue',
    key: 'oldValue',
    render: (v: string | null, c) => (
      // Gia tri cu to nhat: doc log la de biet DA co gi truoc do.
      <span style={{ color: PALETTE.textTertiary }}>{formatChangeValue(c.field, v)}</span>
    ),
  },
  {
    title: L.changeNew,
    dataIndex: 'newValue',
    key: 'newValue',
    render: (v: string | null, c) => <span style={{ color: PALETTE.textPrimary }}>{formatChangeValue(c.field, v)}</span>,
  },
];

export function AuditLogDrawer({ log, onClose }: { log: AuditLog | null; onClose: () => void }) {
  // Chi goi khi dong dang xem that su la mot lan sua ban ghi diem danh.
  const recordId = log?.targetType === CO_LICH_SU ? log.targetId : null;
  const thayDoi = useAttendanceChanges(recordId);

  return (
    <Drawer open={log !== null} onClose={onClose} title={L.detailTitle} width={560}>
      {log ? (
        <>
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label={L.time}>
              {mono(dayjs(log.createdAt).format('DD/MM/YYYY HH:mm:ss'))}
            </Descriptions.Item>
            <Descriptions.Item label={L.actor}>
              {log.actorName} · {ROLE_LABEL[log.actorRole]}
            </Descriptions.Item>
            <Descriptions.Item label={L.action}>
              {AUDIT_ACTION_LABEL[log.action] ?? log.action}
            </Descriptions.Item>
            <Descriptions.Item label={L.target}>
              {TARGET_TYPE_LABEL[log.targetType] ?? log.targetType} · {log.targetLabel}
            </Descriptions.Item>
            <Descriptions.Item label={L.reason}>
              {log.reason ?? (
                <Typography.Text type="secondary">{L.noReason}</Typography.Text>
              )}
            </Descriptions.Item>
          </Descriptions>

          {/*
            Sua ket qua diem danh thi phai hien GIA TRI CU -> MOI.
            Noi "co ai do da sua" ma khong noi sua tu gi sang gi thi doc log
            cung khong dung lai duoc chuyen gi da xay ra (CLAUDE.md muc 8).
          */}
          {recordId ? (
            <div style={{ marginTop: SPACE.lg }}>
              <Typography.Title level={5}>{L.changeTitle}</Typography.Title>

              {thayDoi.isPending ? (
                <Skeleton active paragraph={{ rows: 3 }} />
              ) : thayDoi.data && thayDoi.data.length > 0 ? (
                <>
                  <Table<AttendanceChange>
                    rowKey="id"
                    size="small"
                    columns={cotThayDoi}
                    dataSource={thayDoi.data}
                    pagination={false}
                  />
                  <Typography.Paragraph
                    type="secondary"
                    style={{ marginTop: SPACE.sm, marginBottom: 0 }}
                  >
                    {L.changeBy}: {thayDoi.data[0]!.changedByName}
                  </Typography.Paragraph>
                </>
              ) : (
                <Alert type="info" showIcon message={L.changeEmpty} />
              )}
            </div>
          ) : null}
        </>
      ) : null}
    </Drawer>
  );
}
