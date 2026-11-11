import { invalidateScoped, setScopedData, useScopedMutation, useScopedQuery } from '@/shared/api/scopedQuery';
import type { FaceProfile, MyAttendanceRow, MyRegistration, MySessionDetail } from '@/shared/schemas';
import { cancelMyRegistration, deleteMyFace, fetchMyAttendance, fetchMyFaceProfile, fetchMyRegistrations, fetchMySession, submitFace, uploadFace } from '../api/meApi';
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

export const useMyRegistrations = () =>
  useScopedQuery<MyRegistration[]>({ queryKey: participantKeys.registrations(), queryFn: fetchMyRegistrations });

/**
 * Huy dang ky tu tab "Sap toi". Danh sach dang ky dung chung khoa voi khoi Cong khai (`myRegistrationsKey`)
 * nen MH-05/06 cung thay ngay; so cho tren trang cong khai tu lam moi khi mo (staleTime 30 giay).
 */
export const useCancelMyRegistration = () =>
  useScopedMutation({
    mutationFn: (eventId: string) => cancelMyRegistration(eventId),
    onSuccess: () => invalidateScoped(participantKeys.registrations()),
  });

/** Gui xong / xoa xong: ghi thang trang thai moi vao cache ho so, khong refetch. */
const ghiHoSo = (hs: FaceProfile) => setScopedData<FaceProfile | null>(participantKeys.faceProfile(), () => hs);

export const useSubmitFace = () => useScopedMutation({ mutationFn: submitFace, onSuccess: ghiHoSo });
export const useUploadFace = () => useScopedMutation({ mutationFn: uploadFace, onSuccess: ghiHoSo });
export const useDeleteMyFace = () => useScopedMutation({ mutationFn: deleteMyFace, onSuccess: ghiHoSo });
