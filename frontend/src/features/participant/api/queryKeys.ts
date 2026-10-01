import { scopedKey } from '@/shared/api/queryKeys';

/** Khoa cache khoi Sinh vien — moi khoa mang user.id o dau (SEC-01). */
export const participantKeys = {
  faceProfile: () => scopedKey(['participant', 'face-profile']),
  classSections: () => scopedKey(['participant', 'class-sections']),
  attendance: (classSectionId?: string) => scopedKey(['participant', 'attendance', classSectionId ?? 'tat-ca']),
  session: (sessionId: string) => scopedKey(['participant', 'sessions', sessionId]),
} as const;
