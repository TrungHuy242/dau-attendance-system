/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-31 — Ho so khuon mat cua toi (UC-06, UC-07, UC-08). Chi trang thai, khong co anh da luu.
 * Gui: xac nhan email truoc (BR-03) -> o dong y rieng (BR-23) -> chon MOT trong hai cach (BR-24):
 *   - chup truc tiep (khuyen khich): thu thach (BR-25) -> chup, xem lai, gui -> ACTIVE;
 *   - tai anh len: JPG/PNG <= 5 MB, ve lai qua canvas (xoa EXIF) -> xem lai, gui -> PENDING_VERIFICATION.
 * Day la man DUY NHAT co tai anh len, va chi cho chinh minh. Trung ho so tai khoan khac -> "cho xac
 * minh", khong noi trung voi ai (BR-26). Tu xoa (BR-28).
 */
import { useState } from 'react';
import { Alert, App, Button, Card, Flex, Result, Skeleton, Typography } from 'antd';
import { DeleteOutlined, ScanOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { ErrorState } from '@/shared/components/ErrorState';
import { FaceProfileStatusTag } from '@/shared/components/FaceProfileStatusTag';
import { PageHeader } from '@/shared/components/PageHeader';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import type { FaceProfile } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { FONT, FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { CameraSteps } from '../components/face/CameraSteps';
import { ConsentStep } from '../components/face/ConsentStep';
import { MethodStep } from '../components/face/MethodStep';
import { UploadSteps } from '../components/face/UploadSteps';
import { FACE_LABEL as L } from '../constants/labels';
import { useDeleteMyFace, useMyFaceProfile } from '../hooks/useMe';

const MO_TA: Record<FaceProfile['status'], string> = {
  NOT_ENROLLED: L.notEnrolledDesc,
  PENDING_VERIFICATION: L.pendingDesc,
  ACTIVE: L.activeDesc,
  DISABLED: L.disabledDesc,
  REPLACED: L.activeDesc,
};
const KHUNG_WIDTH = 640;

type Che = 'xem' | 'dongY' | 'chonCach' | 'camera' | 'taiLen' | { xong: FaceProfile };

export function FaceProfilePage() {
  const { message } = App.useApp();
  const user = useAuthStore((s) => s.user);
  const q = useMyFaceProfile();
  const xoa = useDeleteMyFace();
  const [che, setChe] = useState<Che>('xem');
  const [hoiXoa, setHoiXoa] = useState(false);

  const header = <PageHeader title={L.pageTitle} description={L.pageDescription} />;
  if (q.isError) {
    return (
      <>
        {header}
        <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void q.refetch()} />
      </>
    );
  }
  if (q.isPending || !user) {
    return (
      <>
        {header}
        <Card style={{ maxWidth: KHUNG_WIDTH }}>
          <Skeleton active paragraph={{ rows: 3 }} />
        </Card>
      </>
    );
  }

  const hs = q.data;
  const status = hs?.status ?? FACE_PROFILE_STATUS.NOT_ENROLLED;
  const biKhoa = status === FACE_PROFILE_STATUS.DISABLED;
  const coDuLieu = status !== FACE_PROFILE_STATUS.NOT_ENROLLED && !biKhoa;

  if (typeof che === 'object') {
    const choDuyet = che.xong.status === FACE_PROFILE_STATUS.PENDING_VERIFICATION;
    return (
      <>
        {header}
        <Card style={{ maxWidth: KHUNG_WIDTH }}>
          <Result
            status={choDuyet ? 'info' : 'success'}
            title={choDuyet ? L.donePending : L.doneActive}
            subTitle={choDuyet ? L.donePendingDesc : L.doneActiveDesc}
            extra={<Button onClick={() => setChe('xem')}>{L.backToProfile}</Button>}
          />
        </Card>
      </>
    );
  }

  return (
    <>
      {header}
      <Flex vertical gap={SPACE.base} style={{ maxWidth: KHUNG_WIDTH }}>
        <Card size="small" title={L.statusTitle}>
          <Flex vertical gap={SPACE.sm} align="flex-start">
            <FaceProfileStatusTag status={status} />
            {hs?.updatedAt ? (
              <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
                {L.updatedAt} <span style={{ fontFamily: FONT.mono }}>{dayjs(hs.updatedAt).format('HH:mm DD/MM/YYYY')}</span>
              </Typography.Text>
            ) : null}
            <Typography.Text>{MO_TA[status]}</Typography.Text>
            {che === 'xem' ? (
              <Flex gap={SPACE.sm} wrap>
                {!biKhoa && user.emailVerified ? (
                  <Button type="primary" icon={<ScanOutlined />} onClick={() => setChe('dongY')}>
                    {coDuLieu ? L.restart : L.start}
                  </Button>
                ) : null}
                {coDuLieu ? (
                  <Button danger icon={<DeleteOutlined />} onClick={() => setHoiXoa(true)}>
                    {L.delete}
                  </Button>
                ) : null}
              </Flex>
            ) : null}
            <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
              {L.noImageNote}
            </Typography.Text>
          </Flex>
        </Card>

        {/* BR-03 — chua xac nhan email thi chua gui duoc; noi ly do va dan toi cho xac nhan. */}
        {!user.emailVerified && !biKhoa ? (
          <Alert
            type="warning"
            showIcon
            message={L.needVerifyTitle}
            description={L.needVerifyDesc}
            action={
              <Link to="/verify-email" state={{ from: '/participant/face-profile' }}>
                <Button size="small">{L.verifyNow}</Button>
              </Link>
            }
          />
        ) : null}

        {che === 'dongY' ? <ConsentStep onNext={() => setChe('chonCach')} onCancel={() => setChe('xem')} /> : null}
        {che === 'chonCach' ? (
          <MethodStep onLive={() => setChe('camera')} onUpload={() => setChe('taiLen')} onCancel={() => setChe('xem')} />
        ) : null}
        {che === 'camera' ? <CameraSteps onDone={(moi) => setChe({ xong: moi })} onCancel={() => setChe('xem')} /> : null}
        {che === 'taiLen' ? <UploadSteps onDone={(moi) => setChe({ xong: moi })} onCancel={() => setChe('xem')} /> : null}
      </Flex>

      <ConfirmDialog
        open={hoiXoa}
        title={L.deleteTitle}
        content={L.deleteContent}
        okText={L.delete}
        danger
        confirmLoading={xoa.isPending}
        onCancel={() => setHoiXoa(false)}
        onConfirm={() =>
          xoa.mutate(undefined, {
            onSuccess: () => {
              setHoiXoa(false);
              message.success(L.deleted);
            },
            onError: (e) => {
              setHoiXoa(false);
              message.error(apiErrorMessage(e));
            },
          })
        }
      />
    </>
  );
}
