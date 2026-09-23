import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import {
  faceProfileSchema,
  paginatedSchema,
  sessionSchema,
  studentSchema,
  type FaceProfile,
  type Session,
  type Student,
} from '@/shared/schemas';

/**
 * GET /class-sections/:id/students
 *
 * `id` den TU PHAN HOI cua `GET /lecturer/class-sections`, khong phai tu mot bang
 * tra cuu nao khac. Backend van kiem pham vi doc lap: GV goi voi id lop khong phu
 * trach thi nhan 403 (RBAC 4.1). An nut tren giao dien khong phai la phan quyen.
 */
export async function fetchClassStudents(classSectionId: string): Promise<Student[]> {
  const res = await axiosClient.get(`/class-sections/${classSectionId}/students`, {
    // Lop hoc phan o day toi da vai chuc sinh vien; lay het mot lan de bang sinh
    // vien va bang ho so khuon mat luon khop nhau theo tung dong.
    params: { pageSize: 200 },
  });
  return paginatedSchema(studentSchema).parse(res.data).items;
}

/**
 * GET /face-profiles?classSectionId=... — UC-19.
 * CHI tra trang thai. Khong anh, khong embedding, khong duong dan tep (BR-13).
 */
export async function fetchClassFaceProfiles(classSectionId: string): Promise<FaceProfile[]> {
  // Endpoint nay tra PHAN TRANG (`{ items, total, ... }`), khong phai mang tran.
  // Lay het mot lan de ghep dung tung dong voi bang sinh vien.
  const res = await axiosClient.get('/face-profiles', {
    params: { classSectionId, pageSize: 200 },
  });
  return paginatedSchema(faceProfileSchema).parse(res.data).items;
}

/** GET /class-sections/:id/sessions — Phu luc A.10, moi nhat truoc. */
export async function fetchClassSessions(classSectionId: string): Promise<Session[]> {
  const res = await axiosClient.get(`/class-sections/${classSectionId}/sessions`);
  return z.array(sessionSchema).parse(res.data);
}
