import { useScopedQuery } from '@/shared/api/scopedQuery';
import type { FaceProfile, MyAttendanceRow, MyClassSummary, MySessionDetail } from '@/shared/schemas';
import { fetchMyAttendance, fetchMyClassSections, fetchMyFaceProfile, fetchMySession } from '../api/meApi';
import { studentKeys } from '../api/queryKeys';

export const useMyFaceProfile = () =>
  useScopedQuery<FaceProfile | null>({ queryKey: studentKeys.faceProfile(), queryFn: fetchMyFaceProfile });

export const useMyClassSections = () =>
  useScopedQuery<MyClassSummary[]>({ queryKey: studentKeys.classSections(), queryFn: fetchMyClassSections });

/** Moi nhat truoc — thu tu do man hinh dung, may chu khong hua thu tu. */
export const useMyAttendance = (classSectionId?: string) =>
  useScopedQuery<MyAttendanceRow[], Error, MyAttendanceRow[]>({
    queryKey: studentKeys.attendance(classSectionId),
    queryFn: () => fetchMyAttendance(classSectionId),
    select: (rows) => [...rows].sort((a, b) => b.session.openedAt.localeCompare(a.session.openedAt)),
  });

export const useMySession = (sessionId: string) =>
  useScopedQuery<MySessionDetail>({ queryKey: studentKeys.session(sessionId), queryFn: () => fetchMySession(sessionId) });
