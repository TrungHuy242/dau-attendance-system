import { useState } from 'react';
import { Button, Card, Checkbox, Flex, Typography } from 'antd';
import { FACE_RETENTION_MONTHS } from '@/shared/constants/events';
import { SPACE } from '@/shared/theme/tokens';
import { FACE_LABEL as L } from '../../constants/labels';

/**
 * BR-23 — o dong y RIENG, KHONG tick san, neu du: muc dich, du lieu thu, ai duoc xem, thoi han
 * luu, cach xoa. Chua tick thi khong sang buoc tiep. May chu van kiem lai `consentAccepted`.
 */
export function ConsentStep({ onNext, onCancel }: { onNext: () => void; onCancel: () => void }) {
  const [dongY, setDongY] = useState(false);
  const y = [L.consentPurpose, L.consentData, L.consentWho, L.consentRetention(FACE_RETENTION_MONTHS), L.consentDelete];
  return (
    <Card size="small" title={L.consentTitle}>
      <Flex vertical gap={SPACE.sm}>
        <ul style={{ margin: 0, paddingInlineStart: SPACE.lg }}>
          {y.map((dong) => (
            <li key={dong}>
              <Typography.Text>{dong}</Typography.Text>
            </li>
          ))}
        </ul>
        <Checkbox checked={dongY} onChange={(e) => setDongY(e.target.checked)}>
          {L.consentCheckbox}
        </Checkbox>
        <Flex gap={SPACE.sm}>
          <Button type="primary" disabled={!dongY} onClick={onNext}>
            {L.next}
          </Button>
          <Button onClick={onCancel}>{L.cancel}</Button>
        </Flex>
      </Flex>
    </Card>
  );
}
