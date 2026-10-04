/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-23 — Man hinh check-in (giu phan lon S-23, docs/S23_spec.md). Man hinh CONG KHAI:
 * may quay ve phia dam dong, moi thu o day ai cung doc duoc. Luot thanh cong chi hien
 * ho ten + don vi (BR-16) — khong email, so dien thoai, MSSV.
 *
 * Route theo su kien (`/organizer/events/:eventId/checkin`): moi su kien MOT phien (BR-10),
 * trang lay phien tu su kien roi moi chay vong nhan dien.
 */
import { useCallback, useEffect, useState } from 'react';
import { Button, Flex, Skeleton, Typography } from 'antd';
import { EmptyState } from '@/shared/components/EmptyState';
import { RightOutlined } from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import { setScopedData } from '@/shared/api/scopedQuery';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { ErrorState } from '@/shared/components/ErrorState';
import { SESSION_STATUS } from '@/shared/constants/attendance';
import type { AttendanceRecord, RecognizeResponse } from '@/shared/schemas';
import { useRecognitionStore } from '@/shared/stores/recognitionStore';
import { HEADER_HEIGHT } from '@/shared/theme/antdTheme';
import { FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { PAUSE_REASON, PHASE } from '@/shared/utils/recognitionMachine';
import { playTone, readSoundEnabled, writeSoundEnabled } from '@/shared/utils/sound';
import { organizerKeys } from '../api/queryKeys';
import { AttendanceSidebar } from '../components/recognition/AttendanceSidebar';
import { ControlBar } from '../components/recognition/ControlBar';
import { LiveRecognition } from '../components/recognition/LiveRecognition';
import { ManualAttendanceModal } from '../components/recognition/ManualAttendanceModal';
import { RecentStrip } from '../components/recognition/RecentStrip';
import { RecognitionBanner } from '../components/recognition/RecognitionBanner';
import { bannerView } from '../components/recognition/bannerView';
import { RECOGNITION_LABEL as L } from '../constants/labels';
import { useEvent } from '../hooks/useEvents';
import {
  useCloseSession,
  useManualAttendance,
  useSession,
  useSessionAttendance,
} from '../hooks/useRecognitionSession';

/** Cot danh sach ben phai — hang so co ten, cung tien le `CARD_WIDTH`. */
const COT_PHAI = 320;
/**
 * Ca man hinh gon trong MOT khung nhin: header + le tren duoi cua Content.
 * Truoc day danh sach 40 nguoi day trang cao ~1400px, thanh dieu khien roi xuong
 * duoi mep man 1440x900 — GV phai cuon moi bam duoc Tam dung / Ket thuc.
 */
const CHIEU_CAO_TRANG = `calc(100vh - ${HEADER_HEIGHT + SPACE.base * 2}px)`;

/** Phim Space o o nhap / nut / modal thi de yen cho chinh phan tu do. */
const laPhanTuTuongTac = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.closest('input, textarea, select, button, [role="dialog"], [contenteditable]') !== null);

function CheckinView({ sessionId, eventId }: { sessionId: string; eventId: string }) {
  const navigate = useNavigate();
  const buoi = useSession(sessionId);
  const bang = useSessionAttendance(sessionId);
  const { machine, dispatch, start, stop } = useRecognitionStore();
  const [amThanh, setAmThanh] = useState(readSoundEnabled);
  const [thuCong, setThuCong] = useState<{ lan: number; participantId: string | null } | null>(null);
  const [xacNhanDong, setXacNhanDong] = useState(false);
  const ghiThuCong = useManualAttendance(sessionId);
  const dongBuoi = useCloseSession(sessionId);

  useEffect(() => {
    start(sessionId);
    return stop;
  }, [sessionId, start, stop]);

  // Buoi khong con OPEN ngay tu luc mo -> LOCKED, KHONG bat camera (muc 11).
  useEffect(() => {
    if (buoi.data && buoi.data.status !== SESSION_STATUS.OPEN) dispatch({ type: 'SESSION_CLOSED', at: Date.now() });
  }, [buoi.data, dispatch]);

  /** Chen/thay mot ban ghi vao bang — A.8: khong refetch sau moi luot. */
  const chenBanGhi = useCallback(
    (rec: AttendanceRecord) =>
      setScopedData<AttendanceRecord[]>(organizerKeys.sessionAttendance(sessionId), (cu) =>
        cu?.map((r) => (r.id === rec.id ? rec : r)),
      ),
    [sessionId],
  );

  const khiCoKetQua = useCallback(
    (r: RecognizeResponse) => {
      if (r.outcome === 'ACCEPTED' && r.record) chenBanGhi(r.record);
      if (!amThanh) return;
      if (r.outcome === 'ACCEPTED') playTone('success');
      if (r.outcome === 'NOT_REGISTERED' || r.outcome === 'LIVENESS_FAILED') playTone('failure');
    },
    [amThanh, chenBanGhi],
  );

  const dangDung = machine.phase === PHASE.PAUSED;
  /**
   * Doc CA trang thai buoi, khong chi trang thai may: effect khoa may chay SAU lan
   * render dau, nen chi doc may thi camera kip bat len mot nhip cho mot buoi da dong.
   */
  const daKhoa = machine.phase === PHASE.LOCKED || (buoi.data !== undefined && buoi.data.status !== SESSION_STATUS.OPEN);

  const doiTamDung = useCallback(() => {
    const now = Date.now();
    dispatch(dangDung ? { type: 'RESUME', at: now } : { type: 'PAUSE', reason: PAUSE_REASON.USER, at: now });
  }, [dangDung, dispatch]);

  // Phim tat Space: Tam dung / Tiep tuc (muc 10).
  useEffect(() => {
    const khiBam = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || thuCong || xacNhanDong || daKhoa || laPhanTuTuongTac(e.target)) return;
      e.preventDefault();
      doiTamDung();
    };
    window.addEventListener('keydown', khiBam);
    return () => window.removeEventListener('keydown', khiBam);
  }, [doiTamDung, thuCong, xacNhanDong, daKhoa]);

  /**
   * Hop thoai cua GV mo (thu cong, ket thuc phien) thi TU TAM DUNG (muc 10); dong
   * lai thi chay tiep — CHI khi chinh hop thoai da dung, khong de len mot lan tam
   * dung GV bam tu truoc.
   *
   * Ket thuc phien cung phai dung: neu vong lap con chay trong luc request dong
   * buoi dang bay, mot khung gui toi dung luc may chu vua dong se nhan 409.
   */
  const dungChoHopThoai = () => {
    if (useRecognitionStore.getState().machine.phase !== PHASE.PAUSED) {
      dispatch({ type: 'PAUSE', reason: PAUSE_REASON.MANUAL, at: Date.now() });
    }
  };
  const chayLaiSauHopThoai = () => {
    if (useRecognitionStore.getState().machine.pauseReason === PAUSE_REASON.MANUAL) {
      dispatch({ type: 'RESUME', at: Date.now() });
    }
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
        navigate(`/organizer/events/${eventId}/results`);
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

  const chuaDiemDanh = bang.data.filter((r) => r.source === null);

  return (
    <Flex vertical gap={SPACE.base} style={{ height: CHIEU_CAO_TRANG }}>
      <Flex gap={SPACE.lg} align="stretch" style={{ flex: 1, minHeight: 0 }}>
        <Flex vertical gap={SPACE.base} style={{ flex: '1 1 0', minWidth: 0, overflow: 'hidden' }}>
          {daKhoa ? null : <LiveRecognition sessionId={sessionId} onResponse={khiCoKetQua} />}
          <RecognitionBanner view={bannerView(machine)} />
          {daKhoa ? (
            <Flex align="center" gap={SPACE.sm} wrap>
              <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
                {L.lockedHint}
              </Typography.Text>
              <Button type="primary" onClick={() => navigate(`/organizer/events/${eventId}/results`)}>
                {L.goReview} <RightOutlined />
              </Button>
            </Flex>
          ) : (
            <RecentStrip recent={machine.recent} />
          )}
        </Flex>

        {/* Cot phai TU CUON ben trong, khong day ca trang dai ra. */}
        <div style={{ flex: `0 0 ${COT_PHAI}px`, minWidth: 0, overflowY: 'auto' }}>
          <AttendanceSidebar
            eventCode={buoi.data.eventCode}
            records={bang.data}
            pickDisabled={daKhoa}
            onPickParticipant={moThuCong}
          />
        </div>
      </Flex>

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
          candidates={chuaDiemDanh}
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
        content={L.endContent}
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

export function RecognitionPage() {
  const { eventId = '' } = useParams();
  const navigate = useNavigate();
  const suKien = useEvent(eventId);

  if (suKien.isError) {
    return <ErrorState title={L.errorTitle} description={L.errorDescription} onRetry={() => void suKien.refetch()} />;
  }
  if (suKien.isPending) return <Skeleton active paragraph={{ rows: 10 }} />;

  const phien = suKien.data.checkinSession;
  if (!phien) {
    return (
      <Flex vertical align="center" gap={SPACE.sm} style={{ paddingBlock: SPACE.xxl }}>
        <EmptyState description={L.noSessionTitle} />
        <Typography.Text type="secondary">{L.noSessionHint}</Typography.Text>
        <Button onClick={() => navigate(`/organizer/events/${eventId}`)}>{L.backToEvent}</Button>
      </Flex>
    );
  }
  // `key` theo phien: doi phien thi dung lai vong nhan dien tu dau.
  return <CheckinView key={phien.id} sessionId={phien.id} eventId={eventId} />;
}
