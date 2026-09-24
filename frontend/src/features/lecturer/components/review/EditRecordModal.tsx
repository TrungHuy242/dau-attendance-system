import { useState } from 'react';
import { Alert, Checkbox, Form, InputNumber, Radio, Typography } from 'antd';
import { ReasonModal } from '@/shared/components/ReasonModal';
import { ATTENDANCE_STATUS, ATTENDANCE_STATUS_LABEL, type AttendanceStatus } from '@/shared/constants/attendance';
import type { AttendanceRecord } from '@/shared/schemas';
import { FONT, SPACE } from '@/shared/theme/tokens';
import type { AttendancePatch } from '../../api/reviewApi';
import { REVIEW_LABEL as L } from '../../constants/labels';
import { buildAttendancePatch, hasDraftChanges, normalizeDraft, prefillAbsentPeriods, type RecordDraft } from './reviewLogic';

interface Props {
  record: AttendanceRecord;
  periods: number;
  submitting: boolean;
  onSubmit: (patch: AttendancePatch) => void;
  onCancel: () => void;
}

/**
 * Sua ket qua SAU KHI buoi da xac nhan — UC-12, BR-07. Dung ReasonModal: ly do bat
 * buoc, toi thieu 5 ky tu. Chi gui truong da doi; khong doi gi thi khoa nut Luu.
 *
 * Noi goi dat `key` theo ban ghi dang sua, nen nhap lieu doc lai moi lan mo.
 */
export function EditRecordModal({ record, periods, submitting, onSubmit, onCancel }: Props) {
  const [nhap, setNhap] = useState<RecordDraft>({
    status: record.status,
    absentPeriods: record.absentPeriods,
    excused: record.excused,
  });
  const doi = (moi: Partial<RecordDraft>) => setNhap((cu) => normalizeDraft({ ...cu, ...moi }));

  const khongDoi = !hasDraftChanges(record, nhap);
  // Vang -> co mat ma chua co nguon: may chu danh dau Thu cong (xem handler PATCH).
  const thanhThuCong = nhap.status === ATTENDANCE_STATUS.PRESENT && record.source === null;

  return (
    <ReasonModal
      open
      title={L.editTitle(`${record.fullName} (${record.studentCode})`)}
      hint={L.editHint}
      okText={L.editOk}
      okDisabled={khongDoi}
      confirmLoading={submitting}
      onCancel={onCancel}
      onSubmit={({ reason }) => {
        const patch = buildAttendancePatch(record, nhap, reason);
        if (patch) onSubmit(patch);
      }}
      extra={
        <>
          <Form.Item label={L.status}>
            <Radio.Group
              value={nhap.status}
              optionType="button"
              options={(Object.keys(ATTENDANCE_STATUS_LABEL) as AttendanceStatus[]).map((k) => ({
                value: k,
                label: ATTENDANCE_STATUS_LABEL[k],
              }))}
              // Doi trang thai thi dien lai so tiet theo cung quy tac luc xac nhan; GV sua tiep duoc.
              onChange={(e) => {
                const status = e.target.value as AttendanceStatus;
                doi({ status, absentPeriods: prefillAbsentPeriods(status, periods) });
              }}
            />
          </Form.Item>
          {thanhThuCong ? (
            <Alert type="info" showIcon message={L.editToManual} style={{ marginBottom: SPACE.base }} />
          ) : null}
          <Form.Item label={`${L.absentPeriods} (0–${periods})`}>
            <InputNumber
              min={0}
              max={periods}
              precision={0}
              value={nhap.absentPeriods}
              style={{ fontFamily: FONT.mono }}
              onChange={(v) => {
                if (v !== null) doi({ absentPeriods: v });
              }}
            />
          </Form.Item>
          <Form.Item extra={L.excusedHint}>
            <Checkbox
              checked={nhap.excused}
              disabled={nhap.absentPeriods === 0}
              onChange={(e) => doi({ excused: e.target.checked })}
            >
              {L.excusedYes}
            </Checkbox>
          </Form.Item>
          {/* Khong phai canh bao — chi giai thich vi sao nut Luu dang khoa. Khong dung dai mau am. */}
          {khongDoi ? (
            <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
              {L.editNoChange}
            </Typography.Paragraph>
          ) : null}
        </>
      }
    />
  );
}
