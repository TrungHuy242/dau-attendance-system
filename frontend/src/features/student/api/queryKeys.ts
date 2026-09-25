import { scopedKey } from '@/shared/api/queryKeys';

/** Khoa cache khoi Sinh vien — moi khoa mang user.id o dau (SEC-01). */
export const studentKeys = {
  faceProfile: () => scopedKey(['student', 'face-profile']),
  classSections: () => scopedKey(['student', 'class-sections']),
  attendance: (classSectionId?: string) => scopedKey(['student', 'attendance', classSectionId ?? 'tat-ca']),
  session: (sessionId: string) => scopedKey(['student', 'sessions', sessionId]),
} as const;
