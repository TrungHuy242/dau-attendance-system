import { ATTENDANCE_STATUS, MOVEMENT_DIRECTION, type MovementDirection } from '@/shared/constants/attendance';
import type { AttendanceRecord } from '@/shared/schemas';
import { useManualAttendance, useManualMovement } from '../../hooks/useRecognitionSession';
import { ManualAttendanceModal } from './ManualAttendanceModal';
import { ManualMovementModal } from './ManualMovementModal';

/** Mot lan mo hop thu cong. `lan` lam `key` de hop doc lai nguoi chon san moi lan mo. */
export interface MoHopThuCong {
  lan: number;
  participantId: string | null;
}

export interface MoHopRaVao extends MoHopThuCong {
  direction: MovementDirection;
}

interface Props {
  sessionId: string;
  records: AttendanceRecord[];
  checkin: MoHopThuCong | null;
  movement: MoHopRaVao | null;
  /** Chen ban ghi may chu tra ve vao bang — khong refetch. */
  onRecord: (rec: AttendanceRecord) => void;
  onCloseCheckin: () => void;
  onCloseMovement: () => void;
}

/**
 * Hai hop thu cong cua MH-23: check-in thu cong (BR-17) va check-out / vao lai thu cong (BR-63, docs/09).
 * Tach khoi `CheckinView` de man chinh khong vuot 250 dong (CLAUDE.md muc 4). Mo hop la vong nhan
 * dien tu tam dung — do `CheckinView` lo truoc khi mo.
 */
export function CheckinDialogs({ sessionId, records, checkin, movement, onRecord, onCloseCheckin, onCloseMovement }: Props) {
  const ghiThuCong = useManualAttendance(sessionId);
  const ghiRaVao = useManualMovement(sessionId);
  const coMat = records.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT);

  return (
    <>
      {checkin ? (
        <ManualAttendanceModal
          key={checkin.lan}
          open
          candidates={records.filter((r) => r.source === null)}
          initialParticipantId={checkin.participantId}
          submitting={ghiThuCong.isPending}
          onCancel={onCloseCheckin}
          onSubmit={(v) =>
            ghiThuCong.mutate(v, {
              onSuccess: (rec) => {
                onRecord(rec);
                onCloseCheckin();
              },
            })
          }
        />
      ) : null}

      {movement ? (
        <ManualMovementModal
          key={movement.lan}
          direction={movement.direction}
          // RA: chi nguoi dang trong; VAO LAI: chi nguoi da ra. May chu van kiem lai (409 neu sai).
          candidates={coMat.filter((r) => (movement.direction === MOVEMENT_DIRECTION.OUT ? r.inside : !r.inside))}
          initialParticipantId={movement.participantId}
          submitting={ghiRaVao.isPending}
          onCancel={onCloseMovement}
          onSubmit={(v) =>
            ghiRaVao.mutate(v, {
              onSuccess: (rec) => {
                onRecord(rec);
                onCloseMovement();
              },
            })
          }
        />
      ) : null}
    </>
  );
}
