import { Button, Flex, Tag, Typography } from 'antd';
import { CheckCircleOutlined, StopOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { FaceProfileStatusTag } from '@/shared/components/FaceProfileStatusTag';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import { FACE_VERIFICATION_REASON_LABEL, type FaceVerificationReason } from '@/shared/constants/face';
import type { FaceProfile } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { FACE_PROFILE_ADMIN_LABEL as L } from '../constants/labels';

const mono = (v: string | number) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;

interface Handlers {
  onDisable: (row: FaceProfile) => void;
  onDelete: (row: FaceProfile) => void;
  /** userId -> ly do "Cho xac minh", lay tu danh sach cho xac minh (GET /admin/face-verifications). */
  lyDoCho: ReadonlyMap<string, FaceVerificationReason>;
  /** Mo the "Cho xac minh" de xem chi tiet (trung voi ai, do giong). */
  onOpenReview: () => void;
}

/**
 * Cot bang ho so khuon mat (MH-13). CHI trang thai — khong cot anh, khong duong dan anh;
 * kieu `FaceProfile` cung khong co truong nao nhu vay (BR-27).
 */
export function faceProfileColumns({ onDisable, onDelete, lyDoCho, onOpenReview }: Handlers): ColumnsType<FaceProfile> {
  return [
    { title: L.fullName, dataIndex: 'fullName', key: 'fullName' },
    { title: L.organization, dataIndex: 'organization', key: 'organization' },
    { title: L.email, dataIndex: 'email', key: 'email', render: (v: string) => mono(v) },
    {
      title: L.status,
      dataIndex: 'status',
      key: 'status',
      render: (s: FaceProfile['status'], row) => {
        const lyDo = s === FACE_PROFILE_STATUS.PENDING_VERIFICATION ? lyDoCho.get(row.userId) : undefined;
        if (!lyDo) return <FaceProfileStatusTag status={s} />;
        return (
          <Flex vertical gap={SPACE.xs} align="flex-start">
            <FaceProfileStatusTag status={s} />
            <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
              {L.pendingReason(FACE_VERIFICATION_REASON_LABEL[lyDo])} ·{' '}
              <Typography.Link style={{ fontSize: FONT_SIZE.sm }} onClick={onOpenReview}>
                {L.seeReview}
              </Typography.Link>
            </Typography.Text>
          </Flex>
        );
      },
    },
    {
      title: L.consent,
      dataIndex: 'hasConsent',
      key: 'hasConsent',
      render: (co: boolean) => (
        // BR-23: chua dong y thi khong duoc ACTIVE. Kem icon + chu, khong chi mau.
        <Tag
          icon={co ? <CheckCircleOutlined /> : <StopOutlined />}
          style={{
            color: co ? PALETTE.success : PALETTE.slate,
            background: co ? PALETTE.successBg : PALETTE.slateBg,
            borderColor: co ? PALETTE.successBorder : PALETTE.slateBorder,
            marginInlineEnd: 0,
          }}
        >
          {co ? L.hasConsent : L.noConsent}
        </Tag>
      ),
    },
    { title: L.version, dataIndex: 'version', key: 'version', align: 'right', render: (v: number) => mono(v) },
    {
      title: L.updatedAt,
      dataIndex: 'updatedAt',
      key: 'updatedAt',
      render: (v: string | null) => (v ? mono(dayjs(v).format('DD/MM/YYYY HH:mm')) : '—'),
    },
    {
      title: '',
      key: 'actions',
      align: 'right',
      render: (_, row) => {
        // Chua gui khuon mat thi khong con gi de vo hieu hoa hay xoa.
        const coDuLieu = row.status !== FACE_PROFILE_STATUS.NOT_ENROLLED;
        return (
          <Flex gap={SPACE.xs} justify="flex-end">
            <Button
              type="link"
              size="small"
              disabled={!coDuLieu || row.status === FACE_PROFILE_STATUS.DISABLED}
              onClick={() => onDisable(row)}
            >
              {L.disable}
            </Button>
            <Button type="link" size="small" danger disabled={!coDuLieu} onClick={() => onDelete(row)}>
              {L.remove}
            </Button>
          </Flex>
        );
      },
    },
  ];
}
