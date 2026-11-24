import { Alert, Button, Flex } from 'antd';
import { BellOutlined, CameraOutlined, RightOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { FACE_PROFILE_STATUS } from '@/shared/constants/attendance';
import { EVENT_STATUS } from '@/shared/constants/events';
import { useNow } from '@/shared/hooks/useNow';
import { SPACE } from '@/shared/theme/tokens';
import { HOME_LABEL as L } from '../constants/labels';
import { useMyFaceProfile, useMyRegistrations } from '../hooks/useMe';
import { canNhac, demNguoc, sapToiCuaToi } from '../utils/upcoming';

/**
 * MH-30 — khung nhac su kien da dang ky dang dien ra hoac bat dau trong 24 gio toi (duyet 11/11/2026).
 * Nhac ngay trong ung dung; nhac khi khong mo web la viec cua file lich (nut "Them vao lich").
 * Tong thong tin (xanh) — day khong phai loi hay canh bao nen khong dung dai mau am.
 * Loi / dang tai / khong co gi de nhac: khong hien gi — khoi danh sach ben duoi tu chiu 4 trang thai.
 *
 * 24/11/2026 (ra soat giao dien, nguoi lam do an duyet): truoc day moi su kien trong 24 gio la mot dong, LAP DUNG cac
 * dong o khung "Su kien sap toi" ngay ben duoi. Nay CHI MOT dong, va chi khi no noi them dieu danh sach khong noi:
 * su kien DANG DIEN RA, hoac chua co ho so khuon mat dung duoc (nhac gui mat truoc gio check-in).
 */
export function UpcomingReminder() {
  const navigate = useNavigate();
  const now = useNow();
  const dangKy = useMyRegistrations();
  const hoSo = useMyFaceProfile();

  // Cho xac minh van check-in bang camera duoc (BR-36) — chi nhac khi chua co ho so dung duoc.
  const trangThai = hoSo.data?.status ?? FACE_PROFILE_STATUS.NOT_ENROLLED;
  const thieuMat =
    hoSo.isSuccess && trangThai !== FACE_PROFILE_STATUS.ACTIVE && trangThai !== FACE_PROFILE_STATUS.PENDING_VERIFICATION;

  const trong24h = sapToiCuaToi(dangKy.data ?? []).filter((r) => canNhac(r.event, now));
  const dangDienRa = trong24h.find((r) => r.event.status === EVENT_STATUS.ONGOING);
  const motDong = dangDienRa ?? (thieuMat ? trong24h[0] : undefined);
  if (!motDong) return null;
  const sapToi = [motDong];

  return (
    <Flex vertical gap={SPACE.sm} style={{ marginBottom: SPACE.base }} data-nhac-su-kien>
      {sapToi.map(({ registrationId, event: e }) => (
        <Alert
          key={registrationId}
          type="info"
          showIcon
          icon={<BellOutlined />}
          message={
            e.status === EVENT_STATUS.ONGOING
              ? L.remindOngoing(e.name, e.venueName)
              : L.remindStarts(e.name, demNguoc(e, now).toLowerCase(), e.venueName)
          }
          description={thieuMat ? L.remindFace : undefined}
          action={
            <Flex vertical gap={SPACE.xs} align="flex-end">
              <Button size="small" onClick={() => navigate(`/events/${e.id}`)}>
                {L.detail} <RightOutlined />
              </Button>
              {thieuMat ? (
                <Button size="small" icon={<CameraOutlined />} onClick={() => navigate('/participant/face-profile')}>
                  {L.remindFaceAction}
                </Button>
              ) : null}
            </Flex>
          }
        />
      ))}
    </Flex>
  );
}
