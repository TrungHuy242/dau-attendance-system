import { useRef, useState } from 'react';
import { Alert, Button, Card, Flex } from 'antd';
import { CameraOutlined, ReloadOutlined, SendOutlined } from '@ant-design/icons';
import { apiErrorMessage, apiFieldErrors } from '@/shared/api/axiosClient';
import { CameraView } from '@/shared/components/CameraView';
import { CENTER_ZONE } from '@/shared/constants/camera';
import { FACE_CONSENT_VERSION } from '@/shared/constants/face';
import { useCamera } from '@/shared/hooks/useCamera';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { usePreviewUrl } from '@/shared/hooks/usePreviewUrl';
import type { FaceProfile } from '@/shared/schemas';
import { RADIUS, SPACE, STROKE, PALETTE } from '@/shared/theme/tokens';
import { FACE_LABEL as L } from '../../constants/labels';
import { useSubmitFace } from '../../hooks/useMe';
import { LivenessLoop } from './LivenessLoop';

/** Khung camera / anh xem truoc — vua man laptop, khong chiem het chieu ngang. */
const KHUNG = 560;
const MAN_DOC = '(max-width: 767.98px)';

type Buoc = { ten: 'liveness' } | { ten: 'capture'; ve: string } | { ten: 'preview'; ve: string };

/**
 * Buoc camera cua MH-31: thu thach (BR-25) -> chup -> xem lai -> gui. Component nay GIU camera:
 * unmount la `useCamera` dung MediaStream (CLAUDE.md muc 7).
 *
 * Anh xem truoc (BR-30) chi la object URL trong bo nho, THU HOI o ca 4 duong:
 *   gui (`clear` truoc khi goi may chu), chup lai (`clear`), huy (`clear` roi `onCancel`),
 *   roi trang (`usePreviewUrl` tu thu hoi khi unmount). Base64 cung bo ngay sau khi gui.
 */
export function CameraSteps({ onDone, onCancel }: { onDone: (hs: FaceProfile) => void; onCancel: () => void }) {
  const camera = useCamera();
  const doc = useMediaQuery(MAN_DOC);
  const xemTruoc = usePreviewUrl();
  const anhRef = useRef<string | null>(null);
  const [buoc, setBuoc] = useState<Buoc>({ ten: 'liveness' });
  const [het, setHet] = useState(false);
  const gui = useSubmitFace();

  const chup = async () => {
    if (buoc.ten !== 'capture') return;
    const khung = await camera.captureFrame();
    if (!khung) return;
    // Anh moi: loi cua lan gui truoc khong con dung nua (test tay 12/11/2026: thong bao con sot lai).
    gui.reset();
    anhRef.current = khung.base64;
    xemTruoc.set(khung.blob);
    setBuoc({ ten: 'preview', ve: buoc.ve });
  };

  const chupLai = () => {
    xemTruoc.clear();
    anhRef.current = null;
    if (buoc.ten === 'preview') setBuoc({ ten: 'capture', ve: buoc.ve });
  };

  /** Ve het han: lam lai thu thach. Xoa ca loi cua lan gui truoc, khong thi cau "het han" hien lai o buoc chup. */
  const lamLaiThuThach = () => {
    setHet(false);
    gui.reset();
    setBuoc({ ten: 'liveness' });
  };

  const huy = () => {
    xemTruoc.clear();
    anhRef.current = null;
    onCancel();
  };

  const guiDi = () => {
    if (buoc.ten !== 'preview' || !anhRef.current) return;
    const imageBase64 = anhRef.current;
    // Duong "gui": thu hoi xem truoc NGAY, khong doi may chu tra loi.
    xemTruoc.clear();
    anhRef.current = null;
    gui.mutate(
      { imageBase64, livenessToken: buoc.ve, consentAccepted: true, consentVersion: FACE_CONSENT_VERSION },
      {
        onSuccess: onDone,
        onError: (e) => {
          if (apiFieldErrors(e).livenessToken) setHet(true);
          setBuoc({ ten: 'capture', ve: buoc.ve });
        },
      },
    );
  };

  const khungCamera = (
    <CameraView camera={camera} mirror guideZone={CENTER_ZONE} maxWidth={KHUNG} aspectRatio={doc ? '3 / 4' : '4 / 3'} />
  );

  return (
    <Card size="small" title={buoc.ten === 'liveness' ? L.livenessTitle : buoc.ten === 'capture' ? L.captureTitle : L.previewTitle}>
      <Flex vertical gap={SPACE.base} align="flex-start">
        {/*
          Khung camera LUON nam trong DOM, chi an khi xem truoc: go ra roi gan lai thi the <video>
          moi khong con luong camera, va "Chup lai" chup ra khung rong.
        */}
        <div style={{ display: buoc.ten === 'preview' ? 'none' : 'block', width: '100%' }}>{khungCamera}</div>
        {buoc.ten === 'preview' && xemTruoc.url ? (
          <img
            src={xemTruoc.url}
            alt={L.previewAlt}
            data-testid="anh-xem-truoc"
            style={{ width: '100%', maxWidth: KHUNG, borderRadius: RADIUS.lg, border: `${STROKE.hairline}px solid ${PALETTE.border}` }}
          />
        ) : null}

        {buoc.ten === 'liveness' ? (
          <>
            <LivenessLoop camera={camera} onPassed={(ve) => setBuoc({ ten: 'capture', ve })} />
            <Button onClick={huy}>{L.cancel}</Button>
          </>
        ) : null}

        {buoc.ten === 'capture' ? (
          <>
            {het ? (
              <Alert
                type="warning"
                showIcon
                message={L.expired}
                action={
                  <Button size="small" onClick={lamLaiThuThach}>
                    {L.redoLiveness}
                  </Button>
                }
              />
            ) : gui.isError ? (
              <Alert type="error" showIcon message={apiErrorMessage(gui.error)} />
            ) : null}
            <Flex gap={SPACE.sm} wrap>
              <Button type="primary" icon={<CameraOutlined />} disabled={het || camera.state.kind !== 'active'} onClick={() => void chup()}>
                {L.capture}
              </Button>
              <Button onClick={huy}>{L.cancel}</Button>
            </Flex>
          </>
        ) : null}

        {buoc.ten === 'preview' ? (
          <>
            <Flex gap={SPACE.sm} wrap>
              <Button type="primary" icon={<SendOutlined />} loading={gui.isPending} onClick={guiDi}>
                {L.send}
              </Button>
              <Button icon={<ReloadOutlined />} onClick={chupLai}>
                {L.retake}
              </Button>
              <Button onClick={huy}>{L.cancel}</Button>
            </Flex>
          </>
        ) : null}
      </Flex>
    </Card>
  );
}
