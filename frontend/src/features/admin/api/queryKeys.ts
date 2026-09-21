import { scopedKey } from '@/shared/api/queryKeys';

/**
 * Khoa cache cua khoi Quan tri. Moi khoa di qua `scopedKey` nen mang san
 * `user.id` o dau — xem SEC-01 trong TODO.md.
 */
export const adminKeys = {
  all: () => scopedKey(['admin']),
  classSections: (params: unknown) => scopedKey(['admin', 'class-sections', params]),
  lecturers: () => scopedKey(['admin', 'users', 'lecturers']),
} as const;
