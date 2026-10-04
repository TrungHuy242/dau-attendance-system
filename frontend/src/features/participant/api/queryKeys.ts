import { scopedKey } from '@/shared/api/queryKeys';

/** Khoa cache khoi Nguoi tham gia — moi khoa mang user.id o dau (SEC-01). */
export const participantKeys = {
  faceProfile: () => scopedKey(['participant', 'face-profile']),
  attendance: () => scopedKey(['participant', 'attendance']),
  registrations: () => scopedKey(['participant', 'registrations']),
  session: (sessionId: string) => scopedKey(['participant', 'sessions', sessionId]),
} as const;
