import { useState } from 'react';
import { Alert, App, Button, Flex, Tag, Typography } from 'antd';
import { CloudUploadOutlined, CopyOutlined, SwapOutlined, UserAddOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { DataTable } from '@/shared/components/DataTable';
import { ReasonModal } from '@/shared/components/ReasonModal';
import { FACE_VERIFICATION_REASON, FACE_VERIFICATION_REASON_LABEL, type FaceVerificationReason } from '@/shared/constants/face';
import type { FaceVerification } from '@/shared/schemas';
import { FONT, FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';
import { FACE_VERIFY_LABEL as L } from '../constants/labels';
import { useDisablePending, useFaceVerifications } from '../hooks/useFaceVerifications';

/** Moi ly do mot HINH bieu tuong khac nhau — doc duoc khi in den trang (khong chi bang mau). */
const BIEU_TUONG_LY_DO: Record<FaceVerificationReason, React.ReactNode> = {
  UPLOAD: <CloudUploadOutlined />,
  DUPLICATE: <CopyOutlined />,
  GUEST: <UserAddOutlined />,
  FACE_CHANGED: <SwapOutlined />,
};

const mono = (v: string) => <span style={{ fontFamily: FONT.mono, fontVariantNumeric: 'tabular-nums' }}>{v}</span>;
/** Cot ly do + chi tiet: du rong cho mot dong email, con lai xuong dong. */
const COT_LY_DO = 320;
const VANG = { color: PALETTE.warning, background: PALETTE.warningBg, borderColor: PALETTE.warningBorder, marginInlineEnd: 0 };

/**
 * Danh sach "Cho xac minh" (MH-13, UC-22) — CHI XEM, cong nut vo hieu hoa (bat buoc ly do).
 * KHONG duyet / tu choi: xac minh thuoc ve nguoi quan ly TAI SU KIEN (BR-36). KHONG anh (BR-27) —
 * schema `.strict()` nen anh khong the lot vao man hinh.
 */
export function FaceVerificationList() {
  const { message } = App.useApp();
  const q = useFaceVerifications();
  const voHieu = useDisablePending();
  const [dangMo, setDangMo] = useState<FaceVerification | null>(null);

  const columns: ColumnsType<FaceVerification> = [
    {
      title: L.fullName,
      key: 'name',
      // Don vi la dong phu duoi ho ten — giu bang gon trong mot khung nhin, nut thao tac khong troi ra ngoai.
      render: (_, v) => (
        <Flex vertical>
          <span>{v.fullName}</span>
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
            {v.organization}
          </Typography.Text>
        </Flex>
      ),
    },
    { title: L.email, dataIndex: 'email', key: 'email', render: (v: string) => mono(v) },
    {
      title: L.reason,
      key: 'reason',
      // Ly do luon kem CHU va icon khac hinh — doc duoc khi in den trang. Chi tiet duoc xuong dong.
      render: (_, v) => (
        <Flex vertical gap={SPACE.xs} align="flex-start" style={{ maxWidth: COT_LY_DO }}>
          <Tag style={VANG} icon={BIEU_TUONG_LY_DO[v.reason]}>
            {FACE_VERIFICATION_REASON_LABEL[v.reason]}
          </Tag>
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
            {v.matched && v.similarity !== null
              ? L.matchedWith(v.matched.fullName, v.matched.email, Math.round(v.similarity * 100))
              : v.reason === FACE_VERIFICATION_REASON.GUEST
                ? L.guestDetail
                : v.reason === FACE_VERIFICATION_REASON.FACE_CHANGED
                  ? L.faceChangedDetail
                  : L.uploadDetail}
          </Typography.Text>
        </Flex>
      ),
    },
    { title: L.submittedAt, dataIndex: 'submittedAt', key: 'at', render: (v: string) => mono(dayjs(v).format('HH:mm DD/MM/YYYY')) },
    {
      title: '',
      key: 'act',
      align: 'right',
      render: (_, v) => (
        <Button type="link" size="small" danger onClick={() => setDangMo(v)}>
          {L.disable}
        </Button>
      ),
    },
  ];

  return (
    <Flex vertical gap={SPACE.base}>
      <Alert type="info" showIcon message={L.guide} />
      <DataTable<FaceVerification>
        rowKey="userId"
        columns={columns}
        dataSource={q.data}
        isLoading={q.isPending}
        isError={q.isError}
        onRetry={() => void q.refetch()}
        emptyDescription={L.empty}
        pageSize={20}
      />
      <ReasonModal
        open={dangMo !== null}
        title={dangMo ? L.disableTitle(dangMo.fullName) : ''}
        hint={L.disableHint}
        okText={L.disable}
        danger
        confirmLoading={voHieu.isPending}
        onCancel={() => setDangMo(null)}
        onSubmit={({ reason }) => {
          if (!dangMo) return;
          voHieu.mutate(
            { userId: dangMo.userId, reason },
            {
              onSuccess: () => {
                message.success(L.disabled);
                setDangMo(null);
              },
              onError: (e) => message.error(apiErrorMessage(e)),
            },
          );
        }}
      />
    </Flex>
  );
}
