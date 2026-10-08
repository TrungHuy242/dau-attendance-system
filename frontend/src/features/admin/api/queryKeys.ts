import { scopedKey } from '@/shared/api/queryKeys';

/**
 * Khoa cache cua khoi Quan tri. Moi khoa di qua `scopedKey` nen mang san
 * `user.id` o dau — xem SEC-01 trong TODO.md.
 */
export const adminKeys = {
  all: () => scopedKey(['admin']),
  /** Tien to — lam moi moi trang cua danh sach su kien. */
  eventsAll: () => scopedKey(['admin', 'events']),
  events: (params: unknown) => scopedKey(['admin', 'events', params]),
  organizers: () => scopedKey(['admin', 'users', 'organizers']),
  users: (params: unknown) => scopedKey(['admin', 'users', params]),
  faceProfilesAll: () => scopedKey(['admin', 'face-profiles']),
  faceProfiles: (params: unknown) => scopedKey(['admin', 'face-profiles', params]),
  faceVerifications: () => scopedKey(['admin', 'face-verifications']),
  auditLogs: (params: unknown) => scopedKey(['admin', 'audit-logs', params]),
  attendanceChanges: (recordId: string) => scopedKey(['admin', 'attendance-changes', recordId]),
  overview: () => scopedKey(['admin', 'overview']),
} as const;
