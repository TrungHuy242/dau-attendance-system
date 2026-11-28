import { useEffect } from 'react';
import { Alert, Button, Flex, Result, Tag, Typography } from 'antd';
import {
  CaretRightOutlined,
  CompressOutlined,
  ExpandOutlined,
  LockOutlined,
  LoginOutlined,
  LogoutOutlined,
  PauseOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { LIVENESS_MODE, MOVEMENT_DIRECTION, SESSION_STATUS } from '@/shared/constants/attendance';
import { STATION_STATUS, STATION_TOKEN_HEADER } from '@/shared/constants/station';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import type { StationSelf } from '@/shared/schemas';
import { useRecognitionStore } from '@/shared/stores/recognitionStore';
import { FONT_SIZE, PALETTE, SPACE, STROKE } from '@/shared/theme/tokens';
import { PAUSE_REASON, PHASE } from '@/shared/utils/recognitionMachine';
import { RECOGNITION_LABEL as RL, STATION_LABEL as L } from '../../constants/labels';
import { useStationSelf } from '../../hooks/useStations';
import { useToanManHinh } from '../../hooks/useToanManHinh';
import { LiveRecognition } from '../recognition/LiveRecognition';
import { RecognitionBanner } from '../recognition/RecognitionBanner';
import { bannerView } from '../recognition/bannerView';

/** Dien thoai xoay ngang: camera ben trai, cot dieu khien ben phai rong co dinh. */
const MAN_NGANG = '(orientation: landscape)';
const COT_DIEU_KHIEN = 280;

interface Props {
  /** Ma tram — CHI trong bo nho (state cua trang), nhu access token (CLAUDE.md muc 6). */
  token: string;
  /** Thong tin tram luc ghep; sau do hoi lai dinh ky bang GET /stations/me. */
  initial: StationSelf;
}

/**
 * MH-23b — dien thoai lam tram camera (docs/09 muc 3). Nhan cua that lon, camera truoc, banner; KHONG danh sach
 * (CLAUDE.md muc 7). Huong do MAY CHU giu theo tram — body khong doi duoc huong (BR-71). Man quay ve dam dong: chi
 * ho ten + don vi (BR-16), dung chung banner voi MH-23.
 *
 * N12 (28/11/2026): may XOAY NGANG thi bo cuc ngang, camera 16:9 giong laptop (khung rong hon, bat nguoi di qua cua
 * tot hon); de doc thi nhac xoay ngang. Nut toan man hinh khoa huong ngang tren may ho tro.
 */
export function StationRunner({ token, initial }: Props) {
  const tram = useStationSelf(initial.id, token);
  const st = tram.data ?? initial;
  const { machine, dispatch, start, stop } = useRecognitionStore();
  const ngang = useMediaQuery(MAN_NGANG);
  const toanMan = useToanManHinh();
  const ra = st.direction === MOVEMENT_DIRECTION.OUT;

  useEffect(() => {
    start(initial.id);
    dispatch({ type: 'SET_DIRECTION', direction: initial.direction, at: Date.now() });
    return stop;
  }, [initial.id, initial.direction, start, stop, dispatch]);

  const daGo = st.status === STATION_STATUS.REVOKED;
  const daXacNhan = st.sessionStatus === SESSION_STATUS.CONFIRMED;
  // Tat camera: bi go, phien da xac nhan, hoac may chu da tra SESSION_CLOSED (may LOCKED).
  const dung = daGo || daXacNhan || machine.phase === PHASE.LOCKED;
  const dangDung = machine.phase === PHASE.PAUSED;

  // Roi trang / tram dung: thoat toan man hinh de nguoi dung khong bi ket.
  const thoatToanMan = toanMan.tat;
  useEffect(() => {
    if (dung) thoatToanMan();
  }, [dung, thoatToanMan]);
  useEffect(() => thoatToanMan, [thoatToanMan]);

  if (daGo) {
    return <Result icon={<LockOutlined style={{ color: PALETTE.textTertiary }} />} title={L.revokedTitle} subTitle={L.revokedDesc} />;
  }

  const nhanCua = (
    <Flex
      align="center"
      justify="space-between"
      gap={SPACE.sm}
      style={{ borderBottom: `${STROKE.hairline}px solid ${PALETTE.border}`, paddingBottom: SPACE.sm }}
    >
      {/* Nhan cua: CHU in hoa + bieu tuong, doc duoc tu xa va khi in den trang. */}
      <Typography.Text strong style={{ fontSize: FONT_SIZE.xxl }}>
        {ra ? <LogoutOutlined /> : <LoginOutlined />} {ra ? L.doorOut : L.doorIn}
      </Typography.Text>
      <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm, textAlign: 'right' }}>
        {st.label}
        <br />
        {st.eventCode}
      </Typography.Text>
    </Flex>
  );

  const cheDo =
    dung ? null : st.livenessMode === LIVENESS_MODE.OFF ? (
      // BR-74: cua nay dang tat chong gia mao -> bao bang CHU de ban to chuc dung canh may biet.
      <Tag color="warning" icon={<WarningOutlined />} style={{ alignSelf: 'flex-start' }}>
        {RL.livenessOff}
      </Tag>
    ) : st.livenessMode === LIVENESS_MODE.PASSIVE ? (
      // BR-77: thu dong — nguoi dung truoc may khong can lam dong tac.
      <Typography.Text type="secondary">{RL.livenessPassiveHint}</Typography.Text>
    ) : null;

  const camera = dung ? (
    <Result icon={<LockOutlined style={{ color: PALETTE.textTertiary }} />} title={L.endedTitle} subTitle={L.endedDesc} />
  ) : (
    <LiveRecognition
      sessionId={initial.id}
      url="/stations/recognize"
      headers={{ [STATION_TOKEN_HEADER]: token }}
      onResponse={() => undefined}
      aspectRatio={ngang ? '16 / 9' : '3 / 4'}
      previewToken={token}
    />
  );

  const dieuKhien = dung ? null : (
    <>
      <RecognitionBanner view={bannerView(machine)} compact />
      <Flex gap={SPACE.sm} wrap>
        <Button
          size="large"
          type={dangDung ? 'primary' : 'default'}
          icon={dangDung ? <CaretRightOutlined /> : <PauseOutlined />}
          onClick={() =>
            dispatch(dangDung ? { type: 'RESUME', at: Date.now() } : { type: 'PAUSE', reason: PAUSE_REASON.USER, at: Date.now() })
          }
        >
          {dangDung ? RL.resume : RL.pause}
        </Button>
        {toanMan.coTheDung ? (
          <Button
            size="large"
            icon={toanMan.dangMo ? <CompressOutlined /> : <ExpandOutlined />}
            onClick={() => (toanMan.dangMo ? toanMan.tat() : void toanMan.bat())}
          >
            {toanMan.dangMo ? L.exitFullscreen : L.fullscreen}
          </Button>
        ) : null}
      </Flex>
    </>
  );

  const ghiChu = (
    <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
      {L.reloadHint}
    </Typography.Text>
  );

  if (ngang) {
    return (
      <Flex gap={SPACE.base} align="flex-start">
        <div style={{ flex: '1 1 0', minWidth: 0 }}>{camera}</div>
        <Flex vertical gap={SPACE.sm} style={{ flex: `0 0 ${COT_DIEU_KHIEN}px`, minWidth: 0 }}>
          {nhanCua}
          {cheDo}
          {dieuKhien}
          {ghiChu}
        </Flex>
      </Flex>
    );
  }

  return (
    <Flex vertical gap={SPACE.base}>
      {nhanCua}
      {dung ? null : <Alert type="info" showIcon message={L.rotateHint} />}
      {cheDo}
      {camera}
      {dieuKhien}
      {ghiChu}
    </Flex>
  );
}
