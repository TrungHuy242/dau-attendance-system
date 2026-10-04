import { useScopedQuery } from '@/shared/api/scopedQuery';
import type { FaceProfile, MyAttendanceRow, MySessionDetail } from '@/shared/schemas';
import { fetchMyAttendance, fetchMyFaceProfile, fetchMySession } from '../api/meApi';
import { participantKeys } from '../api/queryKeys';

export const useMyFaceProfile = () =>
  useScopedQuery<FaceProfile | null>({ queryKey: participantKeys.faceProfile(), queryFn: fetchMyFaceProfile });

/** Moi nhat truoc — thu tu do man hinh dung, may chu khong hua thu tu. */
export const useMyAttendance = () =>
  useScopedQuery<MyAttendanceRow[], Error, MyAttendanceRow[]>({
    queryKey: participantKeys.attendance(),
    queryFn: fetchMyAttendance,
    select: (rows) => [...rows].sort((a, b) => b.session.openedAt.localeCompare(a.session.openedAt)),
  });

export const useMySession = (sessionId: string) =>
  useScopedQuery<MySessionDetail>({ queryKey: participantKeys.session(sessionId), queryFn: () => fetchMySession(sessionId) });
