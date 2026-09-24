import { useState } from 'react';
import { Alert, Checkbox, Form, InputNumber, Radio, Typography } from 'antd';
import { ReasonModal } from '@/shared/components/ReasonModal';
import {
  ATTENDANCE_STATUS_LABEL,
  FACE_CORRECTION_KIND_LABEL,
  MANUAL_REASON_LABEL,
  type AttendanceStatus,
} from '@/shared/constants/attendance';
import type { AttendanceRecord, PatchAttendanceRequest } from '@/shared/schemas';
import { FONT, SPACE } from '@/shared/theme/tokens';
import { REVIEW_LABEL as L } from '../../constants/labels';
import {
  CORRECTION_PROMPT,
  buildAttendancePatch,
  correctionPrompt,
  hasDraftChanges,
  normalizeDraft,
  prefillAbsentPeriods,
  type RecordDraft,
} from './reviewLogic';

interface Props {
  record: AttendanceRecord;
  periods: number;
  submitting: boolean;
  onSubmit: (patch: PatchAttendanceRequest) => void;
  onCancel: () => void;
}

const lamLuaChon = (nhan: Record<string, string>) =>
  Object.entries(nhan).map(([value, label]) => ({ value, label }));

const NGUYEN_NHAN = lamLuaChon(MANUAL_REASON_LABEL);
const VI_SAO_SUA = lamLuaChon(FACE_CORRECTION_KIND_LABEL);

/**
 * Sua ket qua SAU KHI buoi da xac nhan — UC-12, BR-07. Dung ReasonModal: ly do bat
 * buoc, toi thieu 5 ky tu. Chi gui truong da doi; khong doi gi thi khoa nut Luu.
 *
 * Hai ca hoi them MOT lua chon co cau truc (Phu luc A.14), dung o "nguyen nhan"
 * cua ReasonModal:
 * - Vang -> Co mat, ban ghi chua co nguon: 1 trong 6 MANUAL_REASON, nhu diem danh
 *   thu cong. Khong tu gan MANUAL_CHOICE — lam lech `manualByReason` cua NFR-01.
 * - Co mat -> Vang, nguon Khuon mat: "Vi sao sua?" — 3 lua chon. "Nhan nham nguoi"
 *   la ca FA thuc dia, duoc dem rieng.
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
  const hoi = correctionPrompt(record, nhap);
  const laThuCong = hoi === CORRECTION_PROMPT.MANUAL_REASON;
  const laSuaMat = hoi === CORRECTION_PROMPT.FACE_CORRECTION;

  return (
    <ReasonModal
      open
      title={L.editTitle(`${record.fullName} (${record.studentCode})`)}
      hint={L.editHint}
      okText={L.editOk}
      okDisabled={khongDoi}
      confirmLoading={submitting}
      categoryOptions={laThuCong ? NGUYEN_NHAN : laSuaMat ? VI_SAO_SUA : undefined}
      categoryLabel={laSuaMat ? L.editFaceKindLabel : L.editManualReasonLabel}
      categoryPlaceholder={laSuaMat ? L.editFaceKindPlaceholder : undefined}
      onCancel={onCancel}
      onSubmit={({ reason, category }) => {
        const patch = buildAttendancePatch(record, nhap, reason, category);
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
          {hoi ? (
            <Alert
              type="info"
              showIcon
              message={laThuCong ? L.editToManual : L.editFaceHint}
              style={{ marginBottom: SPACE.base }}
            />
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
