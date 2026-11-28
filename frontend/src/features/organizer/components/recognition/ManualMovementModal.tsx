import { useState } from 'react';
import { Form, Select } from 'antd';
import { ReasonModal, type ReasonFormValues } from '@/shared/components/ReasonModal';
import {
  MOVEMENT_DIRECTION,
  MOVEMENT_MANUAL_REASON_LABEL,
  type MovementDirection,
  type MovementManualReason,
} from '@/shared/constants/attendance';
import type { AttendanceRecord } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { RECOGNITION_LABEL as L } from '../../constants/labels';

interface Props {
  direction: MovementDirection;
  /** OUT: nguoi dang trong hoi truong. IN: nguoi da ra. Noi goi loc san. */
  candidates: AttendanceRecord[];
  initialParticipantId: string | null;
  submitting: boolean;
  onSubmit: (v: { participantId: string; direction: MovementDirection; manualReason: MovementManualReason; reasonNote: string }) => void;
  onCancel: () => void;
}

const NGUYEN_NHAN = (Object.keys(MOVEMENT_MANUAL_REASON_LABEL) as MovementManualReason[]).map((k) => ({
  value: k,
  label: MOVEMENT_MANUAL_REASON_LABEL[k],
}));

/**
 * Check-out / vao lai thu cong — BR-63 (docs/09): bat buoc nguyen nhan (them "Quen check-out") + ly do.
 * Mo hop nay la vong nhan dien TU TAM DUNG — do trang goi lo, nhu hop check-in thu cong.
 *
 * BR-53: nguoi quan ly KHONG co trong danh sach chon. Chi la giao dien — may chu van chan.
 * Man hinh quay ve dam dong (BR-16): chi ho ten + don vi, khong MSSV.
 */
export function ManualMovementModal({ direction, candidates, initialParticipantId, submitting, onSubmit, onCancel }: Props) {
  const selfId = useAuthStore((s) => s.user?.id);
  const [participantId, setParticipantId] = useState<string | null>(
    initialParticipantId === selfId ? null : initialParticipantId,
  );
  const ra = direction === MOVEMENT_DIRECTION.OUT;

  return (
    <ReasonModal
      open
      title={ra ? L.movementOutTitle : L.movementInTitle}
      categoryLabel={L.manualReasonLabel}
      categoryOptions={NGUYEN_NHAN}
      reasonOptional
      okText={L.manualOk}
      okDisabled={!participantId}
      confirmLoading={submitting}
      onCancel={onCancel}
      onSubmit={(v: ReasonFormValues) => {
        if (!participantId || !v.category) return;
        onSubmit({ participantId, direction, manualReason: v.category as MovementManualReason, reasonNote: v.reason });
      }}
      extra={
        <Form.Item htmlFor="rv-participant" label={L.manualParticipant} required>
          <Select
            id="rv-participant"
            showSearch
            value={participantId ?? undefined}
            placeholder={ra ? L.movementOutPlaceholder : L.movementInPlaceholder}
            optionFilterProp="label"
            onChange={(v: string) => setParticipantId(v)}
            options={candidates
              .filter((r) => r.participantId !== selfId)
              .map((r) => ({ value: r.participantId, label: `${r.fullName} · ${r.organization}` }))}
          />
        </Form.Item>
      }
    />
  );
}
