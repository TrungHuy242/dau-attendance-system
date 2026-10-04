import { create } from 'zustand';
import {
  createInitialState,
  recognitionReducer,
  type MachineEvent,
  type MachineState,
} from '@/shared/utils/recognitionMachine';

/**
 * TRANG THAI MAY cua man check-in MH-23 — CLAUDE.md muc 8: Zustand CHI giu trang
 * thai may (dang quet / tam dung / thu thach / sessionId dang mo). DU LIEU (bang
 * diem danh, thong tin phien) nam o TanStack Query. Khong bao gio hai noi cung giu
 * mot su that.
 *
 * Store chi la vo boc: moi chuyen trang thai di qua `recognitionReducer` thuan,
 * nen logic duoc test bang Vitest ma khong can React.
 */
interface RecognitionStore {
  sessionId: string | null;
  machine: MachineState;
  dispatch: (e: MachineEvent) => void;
  /** Mo man hinh cho mot phien: bat dau lai tu dau, khong mang theo gi cua phien truoc. */
  start: (sessionId: string) => void;
  stop: () => void;
}

export const useRecognitionStore = create<RecognitionStore>((set) => ({
  sessionId: null,
  machine: createInitialState(),
  dispatch: (e) => set((s) => ({ machine: recognitionReducer(s.machine, e) })),
  start: (sessionId) => set({ sessionId, machine: createInitialState() }),
  stop: () => set({ sessionId: null, machine: createInitialState() }),
}));
