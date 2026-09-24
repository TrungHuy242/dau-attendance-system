import { useEffect, useState } from 'react';
import { Alert, Button, Checkbox, Flex, Typography } from 'antd';
import { CameraOutlined, CheckOutlined } from '@ant-design/icons';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { invalidateScoped, useScopedMutation } from '@/shared/api/scopedQuery';
import { CameraView } from '@/shared/components/CameraView';
import { useCamera } from '@/shared/hooks/useCamera';
import type { EnrollmentCaptureResponse, FaceProfile } from '@/shared/schemas';
import { FONT, FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { captureEnrollment, confirmEnrollment } from '../api/enrollmentApi';
import { lecturerKeys } from '../api/queryKeys';
import { ENROLLMENT_LABEL as L } from '../constants/labels';

/** Phai khop nguong cua may chu. Chi dung de chon tone hien thi, may chu moi quyet dinh. */
const NGUONG_CHAT_LUONG = 0.65;

const so = (n: number) => n.toFixed(2).replace('.', ',');

interface Props {
  classSectionId: string;
  profile: FaceProfile;
  onDone: () => void;
}

/**
 * Mot luot dang ky cho MOT sinh vien — UC-14 buoc 3-6, BR-14.
 *
 * Noi goi dat `key={studentId}`: doi sinh vien la component moi hoan toan, nen
 * ket qua chup, o tick doi chieu va camera deu bat dau lai tu dau. Giu lai
 * bat ky thu gi cua nguoi truoc la mo duong kich hoat nham nguoi.
 */
export function EnrollmentPanel({ classSectionId, profile, onDone }: Props) {
  const camera = useCamera();
  const [ketQua, setKetQua] = useState<EnrollmentCaptureResponse | null>(null);
  const [daDoiChieu, setDaDoiChieu] = useState(false);
  const [daKichHoat, setDaKichHoat] = useState(false);
  /**
   * Loi chup giu o day, KHONG doc `chup.error`: `reset()` ben duoi xoa sach
   * trang thai mutation, ke ca loi — doc tu mutation thi loi hien ra roi bien mat
   * ngay trong cung mot nhip render.
   */
  const [loiChup, setLoiChup] = useState<unknown>(null);

  /**
   * `gcTime: 0` + `reset()` sau khi xong: mutation giu lai `variables` — tuc la
   * chuoi base64 cua anh — trong MutationCache cho toi khi bi don. De mac dinh thi
   * anh khuon mat nam trong bo nho them 5 phut sau khi GV da chup xong.
   * CLAUDE.md muc 7: khong giu anh o phia FE.
   */
  const chup = useScopedMutation<EnrollmentCaptureResponse, unknown, string>({
    mutationFn: (anh) => captureEnrollment(profile.studentId, anh),
    gcTime: 0,
    onError: (err) => setLoiChup(err),
    /**
     * KHONG lam moi bang o day. Da thu: anh dat -> ho so sang PENDING -> bang sap
     * lai theo thu tu "can lam" -> dong cua chinh SV dang chup nhay sang trang
     * khac, bien mat khoi mat GV giua chung. Them nua, `await` viec lam moi trong
     * `onSuccess` giu mutation o trang thai dang chay, nut Chup quay vong them
     * 400-900ms sau khi may chu da tra loi. Bang lam moi khi dong panel (ben duoi).
     */
    onSuccess: (data) => {
      setLoiChup(null);
      setKetQua(data);
      // Chup lai la phai doi chieu lai: nguoi truoc camera co the da doi.
      setDaDoiChieu(false);
    },
  });

  const xacNhan = useScopedMutation<FaceProfile, unknown, void>({
    mutationFn: () => confirmEnrollment(profile.studentId),
    onSuccess: async () => {
      setDaKichHoat(true);
      await invalidateScoped(lecturerKeys.classFaceProfiles(classSectionId));
    },
  });

  // Dong panel (chon SV khac, doi lop, roi trang): luc nay moi dong bo bang.
  useEffect(
    () => () => void invalidateScoped(lecturerKeys.classFaceProfiles(classSectionId)),
    [classSectionId],
  );

  const bamChup = () => {
    const anh = camera.captureFrame();
    if (!anh) return;
    chup.mutate(anh, { onSettled: () => chup.reset() });
  };

  const anhDat = ketQua !== null && ketQua.quality >= NGUONG_CHAT_LUONG;

  if (daKichHoat) {
    return (
      <Flex vertical gap={SPACE.base}>
        <Alert type="success" showIcon message={L.doneTitle(profile.fullName)} description={L.doneHint} />
        <div>
          <Button onClick={onDone}>{L.pickAnother}</Button>
        </div>
      </Flex>
    );
  }

  return (
    <Flex vertical gap={SPACE.base}>
      {/* BR-14 — ho ten + MSSV to, de GV doi chieu voi the sinh vien trong tay. */}
      <div>
        <Typography.Title level={4} style={{ margin: 0, fontSize: FONT_SIZE.xl }}>
          {profile.fullName}
        </Typography.Title>
        <Typography.Text style={{ fontFamily: FONT.mono, fontSize: FONT_SIZE.lg }}>
          {profile.studentCode}
        </Typography.Text>
        <Typography.Paragraph type="secondary" style={{ margin: 0, marginTop: SPACE.xs, fontSize: FONT_SIZE.sm }}>
          {L.steps}
        </Typography.Paragraph>
      </div>

      <CameraView camera={camera} />

      <div>
        <Button
          type={anhDat ? 'default' : 'primary'}
          icon={<CameraOutlined />}
          disabled={camera.state.kind !== 'active'}
          loading={chup.isPending}
          onClick={bamChup}
        >
          {ketQua ? L.recapture : L.capture}
        </Button>
      </div>

      {loiChup ? <Alert type="error" showIcon message={apiErrorMessage(loiChup)} /> : null}

      {ketQua ? (
        <Alert
          type={anhDat ? 'info' : 'warning'}
          showIcon
          message={anhDat ? L.qualityPass(so(ketQua.quality)) : L.qualityFail(so(ketQua.quality))}
          description={ketQua.message}
        />
      ) : null}

      {/* BR-20 — chi canh bao. Kich hoat hay khong van la GV quyet, sau khi xem the. */}
      {ketQua?.duplicateWarning ? (
        <Alert
          type="warning"
          showIcon
          message={L.dupTitle}
          description={
            ketQua.duplicateWarning.sameClass &&
            ketQua.duplicateWarning.fullName &&
            ketQua.duplicateWarning.studentCode
              ? L.dupSameClass(
                  ketQua.duplicateWarning.fullName,
                  ketQua.duplicateWarning.studentCode,
                  so(ketQua.duplicateWarning.similarity),
                )
              : L.dupOtherClass(so(ketQua.duplicateWarning.similarity))
          }
        />
      ) : null}

      <Checkbox
        checked={daDoiChieu}
        disabled={!anhDat}
        onChange={(e) => setDaDoiChieu(e.target.checked)}
      >
        {L.verifyCheckbox(profile.fullName, profile.studentCode)}
      </Checkbox>

      {xacNhan.error ? <Alert type="error" showIcon message={apiErrorMessage(xacNhan.error)} /> : null}

      <div>
        <Button
          type="primary"
          icon={<CheckOutlined />}
          disabled={!anhDat || !daDoiChieu}
          loading={xacNhan.isPending}
          onClick={() => xacNhan.mutate()}
        >
          {L.confirm}
        </Button>
        {!anhDat ? (
          <Typography.Text type="secondary" style={{ marginLeft: SPACE.sm, fontSize: FONT_SIZE.sm }}>
            {L.confirmNeedCapture}
          </Typography.Text>
        ) : null}
      </div>
    </Flex>
  );
}
