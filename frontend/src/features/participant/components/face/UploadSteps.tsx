import { useRef, useState } from 'react';
import { Alert, Button, Card, Flex, Typography } from 'antd';
import { CloudUploadOutlined, ReloadOutlined, SendOutlined } from '@ant-design/icons';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { FACE_CONSENT_VERSION, UPLOAD_ACCEPTED_TYPES } from '@/shared/constants/face';
import { usePreviewUrl } from '@/shared/hooks/usePreviewUrl';
import type { FaceProfile } from '@/shared/schemas';
import { PALETTE, RADIUS, SPACE, STROKE } from '@/shared/theme/tokens';
import { checkUploadFile, redrawImage } from '@/shared/utils/image';
import { FACE_LABEL as L } from '../../constants/labels';
import { useUploadFace } from '../../hooks/useMe';

const KHUNG = 560;
const LOI_TEP = { TYPE: L.uploadBadType, SIZE: L.uploadTooBig } as const;

/**
 * Cach TAI ANH LEN cua MH-31 (BR-24). Tep goc KHONG duoc gui: `redrawImage` ve lai qua canvas (xoa
 * EXIF/GPS, canh dai <= 640px) va CHINH anh da ve lai la anh xem truoc + anh gui di.
 *
 * Anh xem truoc (BR-30) chi la object URL trong bo nho, THU HOI o ca 4 duong:
 *   gui (`clear` truoc khi goi may chu), chon anh khac (`clear`), huy (`clear` roi `onCancel`),
 *   roi trang (`usePreviewUrl` tu thu hoi khi unmount). Base64 cung bo ngay khi gui.
 * Khong luu localStorage / sessionStorage. Dat -> PENDING_VERIFICATION, khong bao gio ACTIVE (BR-26).
 */
export function UploadSteps({ onDone, onCancel }: { onDone: (hs: FaceProfile) => void; onCancel: () => void }) {
  const chonRef = useRef<HTMLInputElement>(null);
  const xemTruoc = usePreviewUrl();
  const anhRef = useRef<string | null>(null);
  const [dangDoc, setDangDoc] = useState(false);
  const [loiTep, setLoiTep] = useState<string | null>(null);
  const gui = useUploadFace();

  const boAnh = () => {
    xemTruoc.clear();
    anhRef.current = null;
  };

  const khiChon = async (tep: File | undefined) => {
    boAnh();
    gui.reset();
    setLoiTep(null);
    if (!tep) return;
    const loi = checkUploadFile(tep);
    if (loi) {
      setLoiTep(LOI_TEP[loi]);
      return;
    }
    setDangDoc(true);
    try {
      const ve = await redrawImage(tep);
      anhRef.current = ve.base64;
      xemTruoc.set(ve.blob);
    } catch {
      setLoiTep(L.uploadUnreadable);
    } finally {
      setDangDoc(false);
    }
  };

  const chonLai = () => {
    boAnh();
    chonRef.current?.click();
  };

  const huy = () => {
    boAnh();
    onCancel();
  };

  const guiDi = () => {
    const imageBase64 = anhRef.current;
    if (!imageBase64) return;
    // Duong "gui": thu hoi xem truoc NGAY, khong doi may chu tra loi.
    boAnh();
    gui.mutate({ imageBase64, consentAccepted: true, consentVersion: FACE_CONSENT_VERSION }, { onSuccess: onDone });
  };

  return (
    <Card size="small" title={L.uploadTitle}>
      <Flex vertical gap={SPACE.base} align="flex-start">
        {/* O chon tep that, an di — nut "Chon anh tu may" bam vao no. Chi JPG / PNG. */}
        <input
          ref={chonRef}
          type="file"
          accept={UPLOAD_ACCEPTED_TYPES.join(',')}
          aria-label={L.uploadPick}
          data-testid="chon-anh"
          style={{ display: 'none' }}
          onChange={(e) => {
            void khiChon(e.target.files?.[0]);
            // Cho phep chon lai DUNG tep vua chon.
            e.target.value = '';
          }}
        />

        {xemTruoc.url ? (
          <>
            <img
              src={xemTruoc.url}
              alt={L.previewAlt}
              data-testid="anh-xem-truoc"
              style={{ width: '100%', maxWidth: KHUNG, borderRadius: RADIUS.lg, border: `${STROKE.hairline}px solid ${PALETTE.border}` }}
            />
            <Typography.Text type="secondary">{L.uploadPreviewHint}</Typography.Text>
            <Flex gap={SPACE.sm} wrap>
              <Button type="primary" icon={<SendOutlined />} onClick={guiDi}>
                {L.send}
              </Button>
              <Button icon={<ReloadOutlined />} onClick={chonLai}>
                {L.uploadPickAgain}
              </Button>
              <Button onClick={huy}>{L.cancel}</Button>
            </Flex>
          </>
        ) : (
          <>
            {gui.isError ? (
              <Alert type="error" showIcon message={L.uploadRejected} description={apiErrorMessage(gui.error)} />
            ) : loiTep ? (
              <Alert type="error" showIcon message={loiTep} />
            ) : (
              <Typography.Text type="secondary">{L.uploadHint}</Typography.Text>
            )}
            <Flex gap={SPACE.sm} wrap>
              <Button
                type="primary"
                icon={<CloudUploadOutlined />}
                loading={dangDoc || gui.isPending}
                onClick={() => chonRef.current?.click()}
              >
                {gui.isError || loiTep ? L.uploadPickAgain : L.uploadPick}
              </Button>
              <Button onClick={huy} disabled={gui.isPending}>
                {L.cancel}
              </Button>
            </Flex>
          </>
        )}
      </Flex>
    </Card>
  );
}
