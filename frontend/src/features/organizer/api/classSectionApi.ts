import { z } from 'zod';
import { axiosClient } from '@/shared/api/axiosClient';
import { classSectionSchema, type ClassSection } from '@/shared/schemas';

const classSectionListSchema = z.array(classSectionSchema);

/**
 * GET /lecturer/class-sections — chi nhung lop duoc phan cong (file 01 muc 4.1).
 *
 * KHONG truyen lecturerId: danh tinh lay tu access token o backend. FE gui id
 * de chon pham vi la mo duong cho viec doi id de xem lop nguoi khac.
 *
 * Parse bang chinh schema hop dong, khong ep kieu bang `as`. Server tra sai hinh
 * thi hong ngay tai day kem duong dan truong sai, chu khong hong o mot cell nao
 * do trong bang.
 */
export async function fetchMyClassSections(): Promise<ClassSection[]> {
  const res = await axiosClient.get('/lecturer/class-sections');
  return classSectionListSchema.parse(res.data);
}
