import { useMemo, useState } from 'react';
import { Alert, App, Button, Checkbox, Flex, InputNumber, Typography } from 'antd';
import { CheckOutlined, EditOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { setScopedData } from '@/shared/api/scopedQuery';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { DataTable } from '@/shared/components/DataTable';
import { ATTENDANCE_STATUS } from '@/shared/constants/attendance';
import {
  makeConfirmSessionRequestSchema,
  type AttendanceRecord,
  type ConfirmSessionRequest,
  type Session,
} from '@/shared/schemas';
import { FONT, FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { lecturerKeys } from '../../api/queryKeys';
import { REVIEW_LABEL as L } from '../../constants/labels';
import { useManualAttendance } from '../../hooks/useRecognitionSession';
import { useConfirmSession } from '../../hooks/useReviewSession';
import { ManualAttendanceModal } from '../recognition/ManualAttendanceModal';
import { ConfirmSummary } from './ConfirmSummary';
import type { PresenceView } from './PresenceCell';
import { baseColumns, gachNgang, mono } from './reviewColumns';
import { defaultConfirmRows, totalAbsentPeriods } from './reviewLogic';

interface Props {
  session: Session;
  records: AttendanceRecord[];
  presence: PresenceView;
}

/**
 * Buoi DA DONG, chua xac nhan — UC-11. GV ra soat, nhap so tiet vang (BR-08),
 * danh dau co phep (BR-10), diem danh thu cong SV den muon, roi xac nhan.
 *
 * Form chi giu SO TIET VANG va CO PHEP. Trang thai + nguon la du lieu cua may chu,
 * nam trong cache Query — khong nhan ban vao form (CLAUDE.md muc 8).
 */
export function ClosedReview({ session, records, presence }: Props) {
  const { message } = App.useApp();
  const schema = useMemo(() => makeConfirmSessionRequestSchema(session.periods), [session.periods]);
  const { control, handleSubmit, setValue } = useForm<ConfirmSessionRequest>({
    resolver: zodResolver(schema),
    defaultValues: { records: defaultConfirmRows(records, session.periods) },
  });
  const rows = useWatch({ control, name: 'records' });
  // Vi tri tung SV trong form, chot mot lan luc dung form — cung thu tu voi `records` luc do.
  const [viTri] = useState(() => new Map(records.map((r, i) => [r.studentId, i])));

  const [choGui, setChoGui] = useState<ConfirmSessionRequest | null>(null);
  const [loi, setLoi] = useState<string | null>(null);
  const [thuCong, setThuCong] = useState<{ lan: number; studentId: string | null } | null>(null);
  const xacNhan = useConfirmSession(session);
  const ghiThuCong = useManualAttendance(session.id);

  const dangVang = records.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT && r.source === null);
  const moThuCong = (studentId: string | null) =>
    setThuCong((cu) => ({ lan: (cu?.lan ?? 0) + 1, studentId }));

  const columns: ColumnsType<AttendanceRecord> = [
    ...baseColumns(session, presence),
    {
      title: L.absentPeriods,
      key: 'absentPeriods',
      align: 'right',
      render: (_, r) => {
        const i = viTri.get(r.studentId);
        if (i === undefined) return gachNgang;
        return (
          <Controller
            control={control}
            name={`records.${i}.absentPeriods`}
            render={({ field, fieldState }) => (
              <InputNumber
                size="small"
                min={0}
                max={session.periods}
                precision={0}
                value={field.value}
                status={fieldState.error ? 'error' : undefined}
                aria-label={`${L.absentPeriods} · ${r.fullName}`}
                style={{ fontFamily: FONT.mono }}
                onBlur={field.onBlur}
                // O trong giua luc go -> giu gia tri cu; roi o thi AntD tu hien lai.
                onChange={(v) => {
                  if (v === null) return;
                  field.onChange(v);
                  if (v === 0) setValue(`records.${i}.excused`, false);
                }}
              />
            )}
          />
        );
      },
    },
    {
      title: L.excused,
      key: 'excused',
      render: (_, r) => {
        const i = viTri.get(r.studentId);
        if (i === undefined) return gachNgang;
        return (
          <Controller
            control={control}
            name={`records.${i}.excused`}
            render={({ field }) => (
              // Nhan chi hien khi DA danh dau — dong khong phep de trong, de dong co phep noi len.
              <Checkbox
                checked={field.value}
                disabled={(rows[i]?.absentPeriods ?? 0) === 0}
                aria-label={`${L.excused} · ${r.fullName}`}
                onChange={(e) => field.onChange(e.target.checked)}
              >
                {field.value ? L.excusedYes : null}
              </Checkbox>
            )}
          />
        );
      },
    },
    {
      title: L.actions,
      key: 'actions',
      render: (_, r) =>
        r.status === ATTENDANCE_STATUS.ABSENT && r.source === null ? (
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => moThuCong(r.studentId)}>
            {L.manual}
          </Button>
        ) : null,
    },
  ];

  return (
    <Flex vertical gap={SPACE.base}>
      <Alert type="info" showIcon message={L.closedTitle} description={L.closedDesc} />

      {loi ? (
        <Alert type="error" showIcon closable message={L.confirmFailTitle} description={loi} onClose={() => setLoi(null)} />
      ) : null}

      <Flex justify="space-between" align="center" gap={SPACE.base} wrap>
        <Flex vertical>
          <span>
            {L.totalAbsentPeriods}: {mono(totalAbsentPeriods(rows))}
          </span>
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
            {L.excusedHint}
          </Typography.Text>
        </Flex>
        <Flex gap={SPACE.sm}>
          <Button icon={<EditOutlined />} disabled={dangVang.length === 0} onClick={() => moThuCong(null)}>
            {L.manual}
          </Button>
          <Button
            type="primary"
            icon={<CheckOutlined />}
            onClick={handleSubmit((v) => {
              setLoi(null);
              setChoGui(v);
            })}
          >
            {L.confirm}
          </Button>
        </Flex>
      </Flex>

      <DataTable<AttendanceRecord> rowKey="id" columns={columns} dataSource={records} pageSize={false} />

      {thuCong ? (
        <ManualAttendanceModal
          key={thuCong.lan}
          open
          fullCode
          candidates={dangVang}
          initialStudentId={thuCong.studentId}
          studentPlaceholder={L.manualStudentPlaceholder}
          submitting={ghiThuCong.isPending}
          onCancel={() => setThuCong(null)}
          onSubmit={(v) =>
            ghiThuCong.mutate(v, {
              onSuccess: (rec) => {
                setScopedData<AttendanceRecord[]>(lecturerKeys.sessionAttendance(session.id), (cu) =>
                  cu?.map((r) => (r.id === rec.id ? rec : r)),
                );
                // Da co mat -> bo so tiet vang dien san. Den muon bao nhieu tiet thi GV tu nhap.
                const i = viTri.get(rec.studentId);
                if (i !== undefined) {
                  setValue(`records.${i}.absentPeriods`, 0);
                  setValue(`records.${i}.excused`, false);
                }
                setThuCong(null);
              },
              onError: (e) => message.error(apiErrorMessage(e)),
            })
          }
        />
      ) : null}

      <ConfirmDialog
        open={choGui !== null}
        title={L.confirmTitle}
        content={choGui ? <ConfirmSummary records={records} rows={choGui.records} /> : null}
        okText={L.confirm}
        confirmLoading={xacNhan.isPending}
        onCancel={() => setChoGui(null)}
        onConfirm={() => {
          if (!choGui) return;
          xacNhan.mutate(choGui, {
            // Khong bao noi: trang tu chuyen sang che do da xac nhan, Alert o dau bang da noi dieu do.
            onSuccess: () => setChoGui(null),
            onError: (e) => {
              setChoGui(null);
              setLoi(apiErrorMessage(e));
            },
          });
        }}
      />
    </Flex>
  );
}
