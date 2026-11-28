import { useState } from 'react';
import { Form, Select } from 'antd';
import { ReasonModal, type ReasonFormValues } from '@/shared/components/ReasonModal';
import { MANUAL_REASON_LABEL, type ManualReason } from '@/shared/constants/attendance';
import type { AttendanceRecord } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { RECOGNITION_LABEL as L } from '../../constants/labels';

interface Props {
  open: boolean;
  /** Chi nguoi CHUA check-in — sua nguoi da co ban ghi la viec cua MH-24 (Sua sau xac nhan). */
  candidates: AttendanceRecord[];
  /** Nguoi chon san khi mo tu danh sach ben phai. */
  initialParticipantId: string | null;
  submitting: boolean;
  /**
   * MH-24 la man hinh RIENG cua nguoi quan ly nen hien them MSSV. MH-23 quay ve phia
   * dam dong: chi ho ten + don vi (BR-16).
   */
  fullCode?: boolean;
  participantPlaceholder?: string;
  onSubmit: (v: { participantId: string; manualReason: ManualReason; reasonNote: string }) => void;
  onCancel: () => void;
}

const NGUYEN_NHAN = (Object.keys(MANUAL_REASON_LABEL) as ManualReason[]).map((k) => ({
  value: k,
  label: MANUAL_REASON_LABEL[k],
}));

/**
 * Check-in thu cong — UC-15, BR-17: bat buoc 1 trong 6 nguyen nhan + ly do. Mo modal nay
 * la vong nhan dien TU TAM DUNG — do trang goi lo.
 *
 * BR-18: nguoi quan ly KHONG co trong danh sach chon (khong tu check-in cho minh). Day chi
 * la giao dien — may chu van chan (CLAUDE.md muc 6).
 *
 * Noi goi dat `key` theo lan mo, nen `initialParticipantId` doc lai moi lan mo.
 */
export function ManualAttendanceModal({
  open,
  candidates,
  initialParticipantId,
  submitting,
  fullCode = false,
  participantPlaceholder = L.manualParticipantPlaceholder,
  onSubmit,
  onCancel,
}: Props) {
  const selfId = useAuthStore((s) => s.user?.id);
  const [participantId, setParticipantId] = useState<string | null>(
    initialParticipantId === selfId ? null : initialParticipantId,
  );

  return (
    <ReasonModal
      open={open}
      title={L.manualTitle}
      categoryLabel={L.manualReasonLabel}
      categoryOptions={NGUYEN_NHAN}
      reasonOptional
      okText={L.manualOk}
      okDisabled={!participantId}
      confirmLoading={submitting}
      onCancel={onCancel}
      onSubmit={(v: ReasonFormValues) => {
        if (!participantId || !v.category) return;
        onSubmit({ participantId, manualReason: v.category as ManualReason, reasonNote: v.reason });
      }}
      extra={
        <Form.Item htmlFor="tc-participant" label={L.manualParticipant} required>
          <Select
            id="tc-participant"
            showSearch
            value={participantId ?? undefined}
            placeholder={participantPlaceholder}
            optionFilterProp="label"
            onChange={(v: string) => setParticipantId(v)}
            options={candidates
              .filter((r) => r.participantId !== selfId)
              .map((r) => ({
                value: r.participantId,
                label: [r.fullName, r.organization, fullCode ? r.studentCode : null].filter(Boolean).join(' · '),
              }))}
          />
        </Form.Item>
      }
    />
  );
}
