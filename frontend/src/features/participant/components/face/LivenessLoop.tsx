import { useCallback, useEffect, useRef } from 'react';
import { Typography } from 'antd';
import { useRecognitionLoop } from '@/shared/api/recognitionClient';
import { CHALLENGE_TYPE } from '@/shared/constants/recognition';
import { ENROLL_LIVENESS_OUTCOME } from '@/shared/constants/face';
import type { CameraHandle } from '@/shared/hooks/useCamera';
import { enrollLivenessResponseSchema, type RecognizeResponse } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { useRecognitionStore } from '@/shared/stores/recognitionStore';
import { FONT_SIZE } from '@/shared/theme/tokens';
import { PAUSE_REASON, PHASE, type MachineState } from '@/shared/utils/recognitionMachine';
import { FACE_LABEL as L } from '../../constants/labels';

/**
 * Doi phan hoi thu thach LUC GUI (`/me/face-profile/liveness`) sang `RecognizeResponse` de
 * CUNG may trang thai cua man check-in xu ly (BR-25, CLAUDE.md muc 7). PASSED duoc doi thanh
 * ACCEPTED voi danh tinh CHINH MINH — may chu khong bao gio noi ai khac o day.
 */
function chuyenDoi(data: unknown, toi: { id: string; fullName: string; organization: string }): RecognizeResponse {
  const r = enrollLivenessResponseSchema.parse(data);
  const coSo = { similarityScore: null, livenessPassed: null, latencyMs: r.latencyMs, message: r.message, record: null, verificationId: null };
  if (r.outcome === ENROLL_LIVENESS_OUTCOME.PASSED) {
    return { ...coSo, outcome: 'ACCEPTED', participant: toi, livenessPassed: true, challenge: null };
  }
  return { ...coSo, outcome: r.outcome, participant: null, challenge: r.challenge };
}

/** Loi nhac theo trang thai may — mot cau ngan, kem hanh dong cu the. */
function loiNhac(may: MachineState): string {
  if (may.phase === PHASE.PAUSED) return L.promptPaused;
  if (may.phase === PHASE.CHALLENGE && may.challenge) {
    if (may.challenge.type === CHALLENGE_TYPE.BLINK) return L.promptBlink;
    return may.challenge.type === CHALLENGE_TYPE.TURN_LEFT ? L.promptLeft : L.promptRight;
  }
  if (may.phase === PHASE.FEEDBACK && may.feedback?.outcome === 'MULTIPLE_FACES') return L.promptMultiple;
  if (may.phase === PHASE.FEEDBACK && may.feedback?.outcome === 'LIVENESS_FAILED') return L.promptFailed;
  return L.promptScan;
}

/**
 * Vong thu thach luc gui khuon mat. Chi ton tai trong buoc thu thach: THOI render la vong lap
 * dung va request dang bay bi huy (camera do component cha giu, van sang de chup ngay sau do).
 */
export function LivenessLoop({ camera, onPassed }: { camera: CameraHandle; onPassed: (token: string) => void }) {
  const user = useAuthStore((s) => s.user);
  const { start, stop, dispatch } = useRecognitionStore();
  const machine = useRecognitionStore((s) => s.machine);
  const { phase, pauseReason } = machine;
  const daQua = useRef(false);

  useEffect(() => {
    start('enroll');
    return stop;
  }, [start, stop]);

  // Camera san sang -> bat dau quet (giong man check-in).
  useEffect(() => {
    if (camera.state.kind === 'active' && phase === PHASE.PAUSED && pauseReason === PAUSE_REASON.INITIAL) {
      dispatch({ type: 'RESUME', at: Date.now() });
    }
  }, [camera.state.kind, phase, pauseReason, dispatch]);

  const parse = useCallback(
    (data: unknown) => chuyenDoi(data, { id: user?.id ?? '', fullName: user?.fullName ?? '', organization: user?.organization ?? '' }),
    [user],
  );
  const captureBase64 = useCallback(() => camera.captureBase64(), [camera]);
  const onResponse = useCallback(
    (_r: RecognizeResponse, data: unknown) => {
      const r = enrollLivenessResponseSchema.parse(data);
      if (r.outcome === ENROLL_LIVENESS_OUTCOME.PASSED && r.livenessToken && !daQua.current) {
        daQua.current = true;
        onPassed(r.livenessToken);
      }
    },
    [onPassed],
  );
  useRecognitionLoop({ url: '/me/face-profile/liveness', parse, captureBase64, onResponse });

  return (
    <Typography.Text role="status" aria-live="polite" strong style={{ fontSize: FONT_SIZE.xl }}>
      {loiNhac(machine)}
    </Typography.Text>
  );
}
