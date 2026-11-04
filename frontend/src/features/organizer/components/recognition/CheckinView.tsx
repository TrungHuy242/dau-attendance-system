import { useCallback, useEffect, useState } from 'react';
import { Button, Flex, Skeleton, Typography } from 'antd';
import { RightOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { invalidateScoped, setScopedData } from '@/shared/api/scopedQuery';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { ErrorState } from '@/shared/components/ErrorState';
import { SESSION_STATUS } from '@/shared/constants/attendance';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import type { AttendanceRecord, RecognizeResponse } from '@/shared/schemas';
import { useRecognitionStore } from '@/shared/stores/recognitionStore';
import { HEADER_HEIGHT } from '@/shared/theme/antdTheme';
import { FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { PAUSE_REASON, PHASE } from '@/shared/utils/recognitionMachine';
import { playTone, readSoundEnabled, writeSoundEnabled } from '@/shared/utils/sound';
import { organizerKeys } from '../../api/queryKeys';
import { RECOGNITION_LABEL as L } from '../../constants/labels';
import { usePhimTamDung } from '../../hooks/usePhimTamDung';
import { useVerifications } from '../../hooks/useVerifications';
import { useCloseSession, useManualAttendance, useSession, useSessionAttendance } from '../../hooks/useRecognitionSession';
import { AttendanceSidebar } from './AttendanceSidebar';
import { ControlBar } from './ControlBar';
import { LiveRecognition } from './LiveRecognition';
import { ManualAttendanceModal } from './ManualAttendanceModal';
import { VerificationPanel } from './VerificationPanel';
import { RecentStrip } from './RecentStrip';
import { RecognitionBanner } from './RecognitionBanner';
import { bannerView } from './bannerView';

/** Cot danh sach ben phai — hang so co ten, cung tien le `CARD_WIDTH`. */
const COT_PHAI = 320;
/**
 * Ca man hinh gon trong MOT khung nhin: header + le tren duoi cua Content.
 * Truoc day danh sach 40 nguoi day trang cao ~1400px, thanh dieu khien roi xuong
 * duoi mep man 1440x900 — nguoi quan ly phai cuon moi bam duoc Tam dung / Ket thuc.
 */
const CHIEU_CAO_TRANG = `calc(100vh - ${HEADER_HEIGHT + SPACE.base * 2}px)`;
/**
 * Bo cuc DOC cho dien thoai (duoi moc `md` cua AntD): camera tren, banner duoi, an danh
 * sach ben canh va dai "5 luot gan nhat" (CLAUDE.md muc 7, muc 8).
 */
const MAN_DOC = '(max-width: 767.98px)';

/**
 * MH-23 — phan chay cua man check-in cho MOT phien. Trang cha (`RecognitionPage`) lay
 * phien tu su kien; doi phien thi `key` doi va component nay dung lai tu dau.
 */
export function CheckinView({ sessionId, eventId }: { sessionId: string; eventId: string }) {
  const navigate = useNavigate();
  const doc = useMediaQuery(MAN_DOC);
  const buoi = useSession(sessionId);
  const bang = useSessionAttendance(sessionId);
  const { machine, dispatch, start, stop } = useRecognitionStore();
  const [amThanh, setAmThanh] = useState(readSoundEnabled);
  const [thuCong, setThuCong] = useState<{ lan: number; participantId: string | null } | null>(null);
  const [xacNhanDong, setXacNhanDong] = useState(false);
  const ghiThuCong = useManualAttendance(sessionId);
  const dongBuoi = useCloseSession(sessionId);
  // Cung khoa cache voi khung "Cho xac minh" — khong goi them may chu.
  const soChoXacMinh = useVerifications(sessionId).data?.length ?? 0;
  const denKetQua = () => navigate(`/organizer/events/${eventId}/results`);

  useEffect(() => {
    start(sessionId);
    return stop;
  }, [sessionId, start, stop]);

  // Phien khong con OPEN ngay tu luc mo -> LOCKED, KHONG bat camera (muc 11).
  useEffect(() => {
    if (buoi.data && buoi.data.status !== SESSION_STATUS.OPEN) dispatch({ type: 'SESSION_CLOSED', at: Date.now() });
  }, [buoi.data, dispatch]);

  /** Chen/thay mot ban ghi vao bang — khong refetch sau moi luot. */
  const chenBanGhi = useCallback(
    (rec: AttendanceRecord) =>
      setScopedData<AttendanceRecord[]>(organizerKeys.sessionAttendance(sessionId), (cu) => cu?.map((r) => (r.id === rec.id ? rec : r))),
    [sessionId],
  );

  const khiCoKetQua = useCallback(
    (r: RecognizeResponse) => {
      if (r.outcome === 'ACCEPTED' && r.record) chenBanGhi(r.record);
      // BR-36 — mot nguoi vua vao hang cho xac minh (hiem, khong theo nhip khung): tai lai khung do.
      if (r.outcome === 'NEEDS_VERIFICATION') void invalidateScoped(organizerKeys.sessionVerifications(sessionId));
      if (!amThanh) return;
      if (r.outcome === 'ACCEPTED') playTone('success');
      if (r.outcome === 'LIVENESS_FAILED') playTone('failure');
    },
    [amThanh, chenBanGhi, sessionId],
  );

  const dangDung = machine.phase === PHASE.PAUSED;
  /**
   * Doc CA trang thai phien, khong chi trang thai may: effect khoa may chay SAU lan
   * render dau, nen chi doc may thi camera kip bat len mot nhip cho mot phien da dong.
   */
  const daKhoa = machine.phase === PHASE.LOCKED || (buoi.data !== undefined && buoi.data.status !== SESSION_STATUS.OPEN);

  const doiTamDung = useCallback(() => {
    const now = Date.now();
    dispatch(dangDung ? { type: 'RESUME', at: now } : { type: 'PAUSE', reason: PAUSE_REASON.USER, at: now });
  }, [dangDung, dispatch]);

  // Phim tat Space: Tam dung / Tiep tuc (muc 10).
  usePhimTamDung(doiTamDung, thuCong !== null || xacNhanDong || daKhoa);

  /**
   * Hop thoai mo (thu cong, ket thuc phien) thi TU TAM DUNG (muc 10); dong lai thi chay
   * tiep — CHI khi chinh hop thoai da dung, khong de len mot lan tam dung bam tu truoc.
   * Ket thuc phien cung phai dung: khung gui toi dung luc may chu vua dong se nhan 409.
   */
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
  const dongThuCong = () => {
    setThuCong(null);
    chayLaiSauHopThoai();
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
      {daKhoa ? null : (
        <LiveRecognition sessionId={sessionId} onResponse={khiCoKetQua} aspectRatio={doc ? '3 / 4' : '16 / 9'} />
      )}
      <RecognitionBanner view={bannerView(machine)} compact={doc} />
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
            <AttendanceSidebar eventCode={buoi.data.eventCode} records={bang.data} pickDisabled={daKhoa} onPickParticipant={moThuCong} />
          </Flex>
        </Flex>
      )}

      <ControlBar
        paused={dangDung}
        locked={daKhoa}
        soundOn={amThanh}
        ending={dongBuoi.isPending}
        onTogglePause={doiTamDung}
        onManual={() => moThuCong(null)}
        onToggleSound={() => {
          writeSoundEnabled(!amThanh);
          setAmThanh(!amThanh);
        }}
        onEnd={() => {
          dungChoHopThoai();
          setXacNhanDong(true);
        }}
      />

      {thuCong ? (
        <ManualAttendanceModal
          key={thuCong.lan}
          open
          candidates={bang.data.filter((r) => r.source === null)}
          initialParticipantId={thuCong.participantId}
          submitting={ghiThuCong.isPending}
          onCancel={dongThuCong}
          onSubmit={(v) =>
            ghiThuCong.mutate(v, {
              onSuccess: (rec) => {
                chenBanGhi(rec);
                dongThuCong();
              },
            })
          }
        />
      ) : null}

      <ConfirmDialog
        open={xacNhanDong}
        title={L.endTitle}
        content={soChoXacMinh > 0 ? `${L.endPending(soChoXacMinh)} ${L.endContent}` : L.endContent}
        okText={L.endOk}
        confirmLoading={dongBuoi.isPending}
        onConfirm={ketThuc}
        onCancel={() => {
          setXacNhanDong(false);
          chayLaiSauHopThoai();
        }}
      />
    </Flex>
  );
}
