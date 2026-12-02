import { useState } from 'react';
import { Flex, Tabs } from 'antd';
import type { MovementDirection } from '@/shared/constants/attendance';
import type { AttendanceRecord } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { RECOGNITION_LABEL as L } from '../../constants/labels';
import { AttendanceSidebar } from './AttendanceSidebar';
import { LuotRaVaoPanel } from './LuotRaVaoPanel';
import { VerificationPanel } from './VerificationPanel';

const THE_NGUOI = 'nguoi';
const THE_LUOT = 'luot';

interface Props {
  sessionId: string;
  eventId: string;
  eventCode: string;
  records: AttendanceRecord[];
  locked: boolean;
  direction: MovementDirection;
  /** BR-79: phien chi check-in thi the luot goi la "Luot check-in" (khong co luot ra). */
  checkoutEnabled: boolean;
  onPickParticipant: (participantId: string) => void;
  onPickMovement: (participantId: string) => void;
}

/**
 * Cot phai MH-23 (bo cuc ngang): khung "Cho xac minh" o tren, duoi la 2 the — "Nguoi tham gia" (danh sach cu, bam ten
 * de check-in / check-out thu cong) va "Luot ra/vao" (N12: DU cac luot cua phien). Tach khoi CheckinView de file do duoi
 * 250 dong. The luot chi gan khi dang mo (khong hoi may chu khi khong ai xem).
 */
export function CotPhaiCheckin({
  sessionId,
  eventId,
  eventCode,
  records,
  locked,
  direction,
  checkoutEnabled,
  onPickParticipant,
  onPickMovement,
}: Props) {
  const [the, setThe] = useState(THE_NGUOI);

  return (
    <Flex vertical gap={SPACE.base}>
      <VerificationPanel sessionId={sessionId} disabled={locked} />
      <Tabs
        size="small"
        activeKey={the}
        onChange={setThe}
        items={[
          {
            key: THE_NGUOI,
            label: L.tabPeople,
            children: (
              <AttendanceSidebar
                eventCode={eventCode}
                records={records}
                pickDisabled={locked}
                onPickParticipant={onPickParticipant}
                direction={direction}
                onPickMovement={onPickMovement}
              />
            ),
          },
          { key: THE_LUOT, label: checkoutEnabled ? L.tabMovements : L.tabCheckins, children: the === THE_LUOT ? <LuotRaVaoPanel eventId={eventId} /> : null },
        ]}
      />
    </Flex>
  );
}
