import { useState } from 'react';
import { App, DatePicker, Flex, Form, Segmented } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { ReasonModal } from '@/shared/components/ReasonModal';
import { MOVEMENT_DIRECTION, MOVEMENT_DIRECTION_LABEL, type MovementDirection } from '@/shared/constants/attendance';
import type { AttendanceMovement } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { REPORT_LABEL as L } from '../../constants/labels';
import { useAddMovement, useDeleteMovement } from '../../hooks/useReport';

/** Hop thoai dang mo: them luot, hoac xoa dung luot nay. */
export type HopSuaLuot = { kind: 'add' } | { kind: 'delete'; movement: AttendanceMovement } | null;

interface Props {
  recordId: string;
  hop: HopSuaLuot;
  /** Luot cuoi hien co — goi y huong tiep theo (sau VAO la RA). */
  huongGoiY: MovementDirection;
  onClose: () => void;
}

/**
 * Hai hop thoai sua luot SAU khi phien da xac nhan (docs/09 BR-67): them luot (huong + thoi diem + ly do) va xoa luot
 * (ly do). Dung lai `ReasonModal` (ly do bat buoc, RHF + Zod). May chu kiem xen ke / thoi diem / quyen; loi cua may chu
 * hien nguyen van.
 */
export function MovementEditModals({ recordId, hop, huongGoiY, onClose }: Props) {
  const { message } = App.useApp();
  const them = useAddMovement(recordId);
  const xoa = useDeleteMovement(recordId);
  const [huong, setHuong] = useState<MovementDirection>(huongGoiY);
  const [luc, setLuc] = useState<Dayjs | null>(null);
  // Moi lan MO hop them: lay lai huong goi y theo luot cuoi moi, xoa thoi diem cu (mau "chinh state khi prop doi"
  // cua React). KHONG dung lai component bang `key` theo so luot: lam moi dong thoi gian xong truoc khi callback
  // cua `mutate()` chay -> component cu bi go -> TanStack bo callback -> hop khong dong, khong bao thanh cong.
  const [hopTruoc, setHopTruoc] = useState<HopSuaLuot>(hop);
  if (hop !== hopTruoc) {
    setHopTruoc(hop);
    if (hop?.kind === 'add') {
      setHuong(huongGoiY);
      setLuc(null);
    }
  }

  const xong = () => {
    message.success(L.editSuccess);
    onClose();
  };
  const loi = (e: unknown) => message.error(apiErrorMessage(e) || L.editFailed);

  return (
    <>
      <ReasonModal
        open={hop?.kind === 'add'}
        title={L.addMovementTitle}
        hint={L.addMovementHint}
        okText={L.addMovementOk}
        okDisabled={!luc}
        confirmLoading={them.isPending}
        extra={
          <Flex vertical>
            <Form.Item label={L.addMovementDirection} style={{ marginBottom: SPACE.md }}>
              <Segmented<MovementDirection>
                value={huong}
                onChange={setHuong}
                options={[
                  { value: MOVEMENT_DIRECTION.IN, label: MOVEMENT_DIRECTION_LABEL.IN },
                  { value: MOVEMENT_DIRECTION.OUT, label: MOVEMENT_DIRECTION_LABEL.OUT },
                ]}
              />
            </Form.Item>
            <Form.Item label={L.addMovementAt} htmlFor="sua-luot-luc" style={{ marginBottom: SPACE.md }}>
              <DatePicker
                id="sua-luot-luc"
                showTime={{ format: 'HH:mm' }}
                format="HH:mm DD/MM/YYYY"
                value={luc}
                onChange={setLuc}
                disabledDate={(d) => d.isAfter(dayjs(), 'day')}
              />
            </Form.Item>
          </Flex>
        }
        onSubmit={({ reason }) =>
          luc && them.mutate({ direction: huong, at: luc.toISOString(), reason }, { onSuccess: xong, onError: loi })
        }
        onCancel={onClose}
      />
      <ReasonModal
        open={hop?.kind === 'delete'}
        title={L.deleteMovementTitle}
        hint={
          hop?.kind === 'delete'
            ? L.deleteMovementHint(`${MOVEMENT_DIRECTION_LABEL[hop.movement.direction]} · ${dayjs(hop.movement.at).format('HH:mm DD/MM')}`)
            : undefined
        }
        okText={L.deleteMovementOk}
        danger
        confirmLoading={xoa.isPending}
        onSubmit={({ reason }) =>
          hop?.kind === 'delete' && xoa.mutate({ movementId: hop.movement.id, reason }, { onSuccess: xong, onError: loi })
        }
        onCancel={onClose}
      />
    </>
  );
}
