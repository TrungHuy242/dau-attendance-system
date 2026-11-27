import { useCallback, useEffect, useState } from 'react';
import { Button, Flex, Skeleton, Typography } from 'antd';
import { RightOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { ErrorState } from '@/shared/components/ErrorState';
import { CHECKOUT_GRACE_MINUTES, MOVEMENT_DIRECTION, SESSION_STATUS, type MovementDirection } from '@/shared/constants/attendance';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { useRecognitionStore } from '@/shared/stores/recognitionStore';
import { HEADER_HEIGHT } from '@/shared/theme/antdTheme';
import { FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { PAUSE_REASON, PHASE } from '@/shared/utils/recognitionMachine';
import { readSoundEnabled, writeSoundEnabled } from '@/shared/utils/sound';
import { RECOGNITION_LABEL as L } from '../../constants/labels';
import { useCheckinResponse } from '../../hooks/useCheckinResponse';
import { usePhimTamDung } from '../../hooks/usePhimTamDung';
import { useCloseSession, useSession, useSessionAttendance } from '../../hooks/useRecognitionSession';
import { AttendanceSidebar } from './AttendanceSidebar';
import { CameraCuaPanel } from './CameraCuaPanel';
import { CheckinDialogs, type MoHopRaVao, type MoHopThuCong } from './CheckinDialogs';
import { ControlBar } from './ControlBar';
import { EndSessionDialog } from './EndSessionDialog';
import { VerificationPanel } from './VerificationPanel';
import { RecentStrip } from './RecentStrip';
import { RecognitionBanner } from './RecognitionBanner';
import { StationBar } from './StationBar';
import { StationsModal } from './StationsModal';
import { bannerView } from './bannerView';

/** Cot danh sach ben phai — hang so co ten, cung tien le `CARD_WIDTH`. */
const COT_PHAI = 320;
/** Ca man hinh gon trong MOT khung nhin: thanh dieu khien khong roi xuong duoi mep man 1440x900. */
const CHIEU_CAO_TRANG = `calc(100vh - ${HEADER_HEIGHT + SPACE.base * 2}px)`;
/** Bo cuc DOC cho dien thoai: camera tren, banner duoi, an cot phai va dai "5 luot gan nhat" (CLAUDE.md muc 7, 8). */
const MAN_DOC = '(max-width: 767.98px)';

interface Props {
  sessionId: string;
  eventId: string;
  /** Gio ket thuc su kien — tram RA con chay CHECKOUT_GRACE_MINUTES sau moc nay (docs/09). */
  endsAt: string;
  /** Truong ban: bat / tat chong gia mao tung cua (docs/09 BR-74). */
  canSetLiveness: boolean;
}

/**
 * MH-23 — phan chay cua man check-in cho MOT phien. Trang cha (`RecognitionPage`) lay phien tu su
 * kien; doi phien thi `key` doi va component nay dung lai tu dau. Moi thiet bi mo man nay la mot
 * TRAM, chon cua VAO hoac cua RA (docs/09 muc 3).
 */
export function CheckinView({ sessionId, eventId, endsAt, canSetLiveness }: Props) {
  const navigate = useNavigate();
  const doc = useMediaQuery(MAN_DOC);
  const buoi = useSession(sessionId);
  const bang = useSessionAttendance(sessionId);
  const { machine, dispatch, start, stop } = useRecognitionStore();
  const [amThanh, setAmThanh] = useState(readSoundEnabled);
  const [thuCong, setThuCong] = useState<MoHopThuCong | null>(null);
  const [raVao, setRaVao] = useState<MoHopRaVao | null>(null);
  const [xacNhanDong, setXacNhanDong] = useState(false);
  const [moTram, setMoTram] = useState(false);
  const dongBuoi = useCloseSession(sessionId);
  const denKetQua = () => navigate(`/organizer/events/${eventId}/results`);

  const trangThai = buoi.data?.status;
  const hanRa = dayjs(endsAt).add(CHECKOUT_GRACE_MINUTES, 'minute');
  // Phien da tu dong luc het gio nhung con trong gio gia han: tram chi con nhan check-out.
  const chiConRa = trangThai === SESSION_STATUS.CLOSED && dayjs().isBefore(hanRa);

  useEffect(() => {
    start(sessionId);
    return stop;
  }, [sessionId, start, stop]);

  // Phien khong con OPEN: con gia han thi chuyen sang cua RA, het thi LOCKED va KHONG bat camera (muc 11).
  useEffect(() => {
    if (!trangThai || trangThai === SESSION_STATUS.OPEN) return;
    if (chiConRa) dispatch({ type: 'SET_DIRECTION', direction: MOVEMENT_DIRECTION.OUT, at: Date.now() });
    else dispatch({ type: 'SESSION_CLOSED', at: Date.now() });
  }, [trangThai, chiConRa, dispatch]);

  const { chenBanGhi, khiCoKetQua } = useCheckinResponse(sessionId, amThanh);

  const dangDung = machine.phase === PHASE.PAUSED;
  /** Doc CA trang thai phien, khong chi trang thai may: effect khoa may chay SAU lan render dau. */
  const daKhoa = machine.phase === PHASE.LOCKED || (trangThai !== undefined && trangThai !== SESSION_STATUS.OPEN && !chiConRa);
  const huong = machine.direction;

  const doiTamDung = useCallback(() => {
    const now = Date.now();
    dispatch(dangDung ? { type: 'RESUME', at: now } : { type: 'PAUSE', reason: PAUSE_REASON.USER, at: now });
  }, [dangDung, dispatch]);

  // Phim tat Space: Tam dung / Tiep tuc (muc 10).
  usePhimTamDung(doiTamDung, thuCong !== null || raVao !== null || xacNhanDong || moTram || daKhoa);

  /** Hop thoai mo thi TU TAM DUNG (muc 10); dong lai chi chay tiep neu chinh hop thoai da dung. */
  const dungChoHopThoai = () => {
    if (useRecognitionStore.getState().machine.phase !== PHASE.PAUSED) {
      dispatch({ type: 'PAUSE', reason: PAUSE_REASON.MANUAL, at: Date.now() });
    }
  };
  const chayLaiSauHopThoai = () => {
    if (useRecognitionStore.getState().machine.pauseReason === PAUSE_REASON.MANUAL) dispatch({ type: 'RESUME', at: Date.now() });
  };
  const moThuCong = (participantId: string | null) => {
    dungChoHopThoai();
    setThuCong({ lan: Date.now(), participantId });
  };
  const moRaVao = (direction: MovementDirection, participantId: string | null) => {
    dungChoHopThoai();
    setRaVao({ lan: Date.now(), participantId, direction });
  };

  const ketThuc = () =>
    dongBuoi.mutate(undefined, {
      onSuccess: () => {
        dispatch({ type: 'SESSION_CLOSED', at: Date.now() });
        denKetQua();
      },
    });

  if (buoi.isError || bang.isError) {
    return (
      <ErrorState
        title={L.errorTitle}
        description={L.errorDescription}
        onRetry={() => {
          void buoi.refetch();
          void bang.refetch();
        }}
      />
    );
  }
  if (buoi.isPending || bang.isPending) return <Skeleton active paragraph={{ rows: 10 }} />;

  const camVaBanner = (
    <>
      <StationBar
        direction={huong}
        records={bang.data}
        disabled={daKhoa}
        outOnlyUntil={chiConRa ? hanRa.format('HH:mm') : null}
        onChange={(d) => dispatch({ type: 'SET_DIRECTION', direction: d, at: Date.now() })}
        onOpenStations={doc ? undefined : () => (dungChoHopThoai(), setMoTram(true))}
      />
      {daKhoa ? null : (
        <CameraCuaPanel
          sessionId={sessionId}
          session={buoi.data}
          direction={huong}
          canSetLiveness={canSetLiveness}
          onResponse={khiCoKetQua}
          doc={doc}
          banner={bannerView(machine)}
        />
      )}
      {/* Dang chay: banner nam trong khu camera (o CUA cua laptop khi co luoi). Da khoa: banner bao phien dong. */}
      {daKhoa ? <RecognitionBanner view={bannerView(machine)} compact={doc} /> : null}
      {daKhoa ? (
        <Flex align="center" gap={SPACE.sm} wrap>
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
            {L.lockedHint}
          </Typography.Text>
          <Button type="primary" onClick={denKetQua}>
            {L.goReview} <RightOutlined />
          </Button>
        </Flex>
      ) : doc ? (
        // Bo cuc doc: khung cho xac minh nam ngay duoi banner (khong co cot phai).
        <VerificationPanel sessionId={sessionId} disabled={daKhoa} />
      ) : (
        <RecentStrip recent={machine.recent} />
      )}
    </>
  );

  return (
    <Flex vertical gap={SPACE.base} style={doc ? undefined : { height: CHIEU_CAO_TRANG }}>
      {doc ? (
        camVaBanner
      ) : (
        <Flex gap={SPACE.lg} align="stretch" style={{ flex: 1, minHeight: 0 }}>
          <Flex vertical gap={SPACE.base} style={{ flex: '1 1 0', minWidth: 0, overflow: 'hidden' }}>
            {camVaBanner}
          </Flex>
          {/* Cot phai TU CUON ben trong, khong day ca trang dai ra. */}
          <Flex vertical gap={SPACE.base} style={{ flex: `0 0 ${COT_PHAI}px`, minWidth: 0, overflowY: 'auto' }}>
            <VerificationPanel sessionId={sessionId} disabled={daKhoa} />
            <AttendanceSidebar
              eventCode={buoi.data.eventCode}
              records={bang.data}
              pickDisabled={daKhoa}
              onPickParticipant={moThuCong}
              direction={huong}
              onPickMovement={(pid) => moRaVao(huong, pid)}
            />
          </Flex>
        </Flex>
      )}

      <ControlBar
        paused={dangDung}
        locked={daKhoa}
        endDisabled={trangThai !== SESSION_STATUS.OPEN}
        manualLabel={huong === MOVEMENT_DIRECTION.OUT ? L.manualOut : L.manual}
        soundOn={amThanh}
        ending={dongBuoi.isPending}
        onTogglePause={doiTamDung}
        onManual={() => (huong === MOVEMENT_DIRECTION.OUT ? moRaVao(MOVEMENT_DIRECTION.OUT, null) : moThuCong(null))}
        onToggleSound={() => {
          writeSoundEnabled(!amThanh);
          setAmThanh(!amThanh);
        }}
        onEnd={() => {
          dungChoHopThoai();
          setXacNhanDong(true);
        }}
      />

      <CheckinDialogs
        sessionId={sessionId}
        records={bang.data}
        checkin={thuCong}
        movement={raVao}
        onRecord={chenBanGhi}
        onCloseCheckin={() => {
          setThuCong(null);
          chayLaiSauHopThoai();
        }}
        onCloseMovement={() => {
          setRaVao(null);
          chayLaiSauHopThoai();
        }}
      />

      {moTram ? <StationsModal sessionId={sessionId} onClose={() => (setMoTram(false), chayLaiSauHopThoai())} /> : null}

      <EndSessionDialog
        sessionId={sessionId}
        open={xacNhanDong}
        ending={dongBuoi.isPending}
        onConfirm={ketThuc}
        onCancel={() => (setXacNhanDong(false), chayLaiSauHopThoai())}
      />
    </Flex>
  );
}
