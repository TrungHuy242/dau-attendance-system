import { Button, Flex, List, Typography } from 'antd';
import { FaceProfileStatusTag } from '@/shared/components/FaceProfileStatusTag';
import type { RegistrationRow } from '@/shared/schemas';
import { FONT, FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { EVENT_DETAIL_LABEL as L } from '../../constants/labels';

const MONO = { fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' } as const;
const CO_TRANG = 20;

interface RegistrationListProps {
  rows: RegistrationRow[];
  /** Co thi hien lien ket "Go dong y" duoi nguoi da dong y nhan thu (BR-56). */
  onWithdrawConsent?: (row: RegistrationRow) => void;
}

/**
 * Danh sach dang ky dang DANH SACH cho man hep (MH-22): bang 6 cot tren dien thoai chi thay 2 cot, phai cuon ngang
 * (ra soat 24/11/2026). Moi dong: ho ten, don vi · MSSV, trang thai ho so khuon mat. Chi trang thai, khong anh (BR-27).
 */
export function RegistrationList({ rows, onWithdrawConsent }: RegistrationListProps) {
  return (
    <List<RegistrationRow>
      size="small"
      dataSource={rows}
      rowKey="id"
      pagination={rows.length > CO_TRANG ? { pageSize: CO_TRANG, size: 'small', showSizeChanger: false } : false}
      renderItem={(r) => (
        <List.Item>
          <Flex vertical gap={SPACE.xs} style={{ width: '100%', minWidth: 0 }}>
            <Flex justify="space-between" align="flex-start" gap={SPACE.sm}>
              <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{r.fullName}</span>
              <FaceProfileStatusTag status={r.faceProfileStatus} />
            </Flex>
            <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
              {r.organization}
              {r.studentCode ? (
                <>
                  {' · '}
                  <span style={MONO}>{r.studentCode}</span>
                </>
              ) : null}
            </Typography.Text>
            {onWithdrawConsent && r.contactConsent ? (
              <Flex align="center" gap={SPACE.xs} wrap>
                <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
                  {L.consentYes}
                </Typography.Text>
                <Button type="link" danger size="small" style={{ padding: 0 }} onClick={() => onWithdrawConsent(r)}>
                  {L.actionWithdrawConsent}
                </Button>
              </Flex>
            ) : null}
          </Flex>
        </List.Item>
      )}
    />
  );
}
