/*
 * Bo dem 4 trang thai khach moi va the trang thai cua tung dong (MH-22 the Khach moi).
 * Trang thai luon kem CHU va ICON, khong chi phan biet bang mau (CLAUDE.md muc 11).
 */
import { Card, Col, Row, Statistic, Tag } from 'antd';
import { CheckCircleOutlined, ClockCircleOutlined, GiftOutlined, UserOutlined } from '@ant-design/icons';
import { INVITATION_STATUS, INVITATION_STATUS_LABEL, type InvitationStatus } from '@/shared/constants/events';
import type { Invitation } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { INVITATIONS_TAB_LABEL as L } from '../../constants/labels';

export function InvitationStatusTag({ status }: { status: InvitationStatus }) {
  switch (status) {
    case INVITATION_STATUS.GIFT_RECEIVED:
      return <Tag icon={<GiftOutlined />} color="purple">{INVITATION_STATUS_LABEL.GIFT_RECEIVED}</Tag>;
    case INVITATION_STATUS.ATTENDED:
      return <Tag icon={<CheckCircleOutlined />} color="success">{INVITATION_STATUS_LABEL.ATTENDED}</Tag>;
    case INVITATION_STATUS.REGISTERED:
      return <Tag icon={<UserOutlined />} color="processing">{INVITATION_STATUS_LABEL.REGISTERED}</Tag>;
    default:
      return <Tag icon={<ClockCircleOutlined />} color="default">{INVITATION_STATUS_LABEL.INVITED}</Tag>;
  }
}

export function InvitationStats({ rows }: { rows: Invitation[] }) {
  const dem = (st: InvitationStatus) => rows.filter((r) => r.status === st).length;
  const o = [
    { title: L.statTotal, value: rows.length, md: 4 },
    { title: L.statInvited, value: dem(INVITATION_STATUS.INVITED), md: 5 },
    { title: L.statRegistered, value: dem(INVITATION_STATUS.REGISTERED), md: 5 },
    { title: L.statAttended, value: dem(INVITATION_STATUS.ATTENDED), md: 5 },
    { title: L.statGiftReceived, value: dem(INVITATION_STATUS.GIFT_RECEIVED), md: 5 },
  ];
  return (
    <Card size="small">
      <Row gutter={[SPACE.base, SPACE.base]}>
        {o.map((x) => (
          <Col key={x.title} xs={12} sm={8} md={x.md}>
            <Statistic title={x.title} value={x.value} />
          </Col>
        ))}
      </Row>
    </Card>
  );
}
