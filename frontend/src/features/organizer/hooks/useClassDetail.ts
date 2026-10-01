import { useScopedQuery } from '@/shared/api/scopedQuery';
import type { FaceProfile, Session, Student } from '@/shared/schemas';
import {
  fetchClassFaceProfiles,
  fetchClassSessions,
  fetchClassStudents,
} from '../api/classDetailApi';
import { organizerKeys } from '../api/queryKeys';

/**
 * S-21 — ba nguon du lieu cua man hinh chi tiet lop.
 *
 * Tach ba hook thay vi gop mot: moi tab tu chiu trach nhiem 4 trang thai cua
 * rieng no. Gop lai thi mot loi o bang ho so khuon mat se lam ca trang bao loi,
 * ke ca phan lich su buoi diem danh von tai binh thuong.
 */
export function useClassStudents(classSectionId: string) {
  return useScopedQuery<Student[]>({
    queryKey: organizerKeys.classStudents(classSectionId),
    queryFn: () => fetchClassStudents(classSectionId),
  });
}

/** `enabled` — cung ly do nhu `useClassSessions`: khong hoi khi chua biet lop co phai cua minh. */
export function useClassFaceProfiles(classSectionId: string, enabled = true) {
  return useScopedQuery<FaceProfile[]>({
    queryKey: organizerKeys.classFaceProfiles(classSectionId),
    queryFn: () => fetchClassFaceProfiles(classSectionId),
    enabled,
  });
}

/**
 * `enabled` de man hinh KHONG goi request ma no biet truoc se bi tu choi.
 *
 * `ClassDetailPage` can biet lop co buoi dang mo hay khong ngay o dau trang, tuc
 * la truoc khi biet lop co thuoc phan cong cua minh khong. Goi vo dieu kien thi
 * mo mot ma lop cua nguoi khac se ban ra mot request 403 (va mot lan thu lai),
 * bay hai dong do trong console. May chu van chan dung — day khong phai lo hong
 * bao mat, chi la hoi mot cau da biet cau tra loi.
 */
export function useClassSessions(classSectionId: string, enabled = true) {
  return useScopedQuery<Session[]>({
    queryKey: organizerKeys.classSessions(classSectionId),
    queryFn: () => fetchClassSessions(classSectionId),
    enabled,
  });
}
