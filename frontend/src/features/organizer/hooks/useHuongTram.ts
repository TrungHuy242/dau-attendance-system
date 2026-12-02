import { useEffect } from 'react';
import dayjs from 'dayjs';
import { CHECKOUT_GRACE_MINUTES, MOVEMENT_DIRECTION, SESSION_STATUS, type SessionStatus } from '@/shared/constants/attendance';
import { useRecognitionStore } from '@/shared/stores/recognitionStore';

/**
 * Huong cua tram laptop tren MH-23 theo trang thai phien (tach khoi CheckinView de file duoi 250 dong):
 * - Phien khong con OPEN: con gia han check-out thi chuyen sang cua RA, het thi khoa may (KHONG bat camera).
 * - Phien chi check-in (BR-79, mac dinh): khong co cua RA — dang o RA (vua tat check-out) thi ve VAO, va khong co gio
 *   gia han check-out sau khi su kien ket thuc.
 * Huong la TRANG THAI MAY (Zustand); du lieu phien van do TanStack Query giu, o day chi doc.
 */
export function useHuongTram(trangThai: SessionStatus | undefined, endsAt: string, coCheckOut: boolean) {
  const { machine, dispatch } = useRecognitionStore();
  const hanRa = dayjs(endsAt).add(CHECKOUT_GRACE_MINUTES, 'minute');
  // Phien da tu dong luc het gio nhung con trong gio gia han: tram chi con nhan check-out.
  const chiConRa = coCheckOut && trangThai === SESSION_STATUS.CLOSED && dayjs().isBefore(hanRa);

  useEffect(() => {
    if (!trangThai || trangThai === SESSION_STATUS.OPEN) return;
    if (chiConRa) dispatch({ type: 'SET_DIRECTION', direction: MOVEMENT_DIRECTION.OUT, at: Date.now() });
    else dispatch({ type: 'SESSION_CLOSED', at: Date.now() });
  }, [trangThai, chiConRa, dispatch]);

  const huong = machine.direction;
  useEffect(() => {
    if (trangThai === SESSION_STATUS.OPEN && !coCheckOut && huong === MOVEMENT_DIRECTION.OUT) {
      dispatch({ type: 'SET_DIRECTION', direction: MOVEMENT_DIRECTION.IN, at: Date.now() });
    }
  }, [trangThai, coCheckOut, huong, dispatch]);

  return { chiConRa, hanRa };
}
