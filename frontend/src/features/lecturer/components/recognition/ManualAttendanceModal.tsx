import { useState } from 'react';
import { Form, Select } from 'antd';
import { ReasonModal, type ReasonFormValues } from '@/shared/components/ReasonModal';
import { MANUAL_REASON_LABEL, type ManualReason } from '@/shared/constants/attendance';
import type { AttendanceRecord } from '@/shared/schemas';
import { maskStudentCode } from '@/shared/utils/studentCode';
import { RECOGNITION_LABEL as L } from '../../constants/labels';

interface Props {
  open: boolean;
  /** Chi SV CHUA diem danh — sua nguoi da co ban ghi la viec cua S-25 (Sua sau xac nhan). */
  candidates: AttendanceRecord[];
  /** SV chon san khi mo tu danh sach ben phai (muc 10). */
  initialStudentId: string | null;
  submitting: boolean;
  /**
   * S-25 la man hinh RIENG cua GV (khong quay ve phia lop) nen hien MSSV day du.
   * Mac dinh che — S-23 la man hinh cong khai.
   */
  fullCode?: boolean;
  studentPlaceholder?: string;
  onSubmit: (v: { studentId: string; manualReason: ManualReason; reasonNote: string }) => void;
  onCancel: () => void;
}

const NGUYEN_NHAN = (Object.keys(MANUAL_REASON_LABEL) as ManualReason[]).map((k) => ({
  value: k,
  label: MANUAL_REASON_LABEL[k],
}));

/**
 * Diem danh thu cong o S-23 — UC-10, BR-06: bat buoc 1 trong 6 nguyen nhan + ly do.
 * Mo modal nay la vong nhan dien TU TAM DUNG (dac ta muc 10) — do trang goi lo.
 *
 * Noi goi dat `key` theo lan mo, nen `initialStudentId` doc lai moi lan mo.
 */
export function ManualAttendanceModal({
  open,
  candidates,
  initialStudentId,
  submitting,
  fullCode = false,
  studentPlaceholder = L.manualStudentPlaceholder,
  onSubmit,
  onCancel,
}: Props) {
  const [studentId, setStudentId] = useState<string | null>(initialStudentId);

  return (
    <ReasonModal
      open={open}
      title={L.manualTitle}
      hint={L.manualHint}
      categoryLabel={L.manualReasonLabel}
      categoryOptions={NGUYEN_NHAN}
      okText={L.manualOk}
      okDisabled={!studentId}
      confirmLoading={submitting}
      onCancel={onCancel}
      onSubmit={(v: ReasonFormValues) => {
        if (!studentId || !v.category) return;
        onSubmit({ studentId, manualReason: v.category as ManualReason, reasonNote: v.reason });
      }}
      extra={
        <Form.Item label={L.manualStudent} required>
          <Select
            showSearch
            value={studentId ?? undefined}
            placeholder={studentPlaceholder}
            optionFilterProp="label"
            onChange={(v: string) => setStudentId(v)}
            // O S-23 man hinh dang quay ve phia lop, nen van che MSSV.
            options={candidates.map((r) => ({
              value: r.studentId,
              label: `${r.fullName} · ${fullCode ? r.studentCode : maskStudentCode(r.studentCode)}`,
            }))}
          />
        </Form.Item>
      }
    />
  );
}
