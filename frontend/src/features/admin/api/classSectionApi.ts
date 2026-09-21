import { axiosClient } from '@/shared/api/axiosClient';
import {
  classSectionSchema,
  paginatedSchema,
  type ClassSection,
  type CreateClassSectionRequest,
  type Paginated,
} from '@/shared/schemas';

const trangLopSchema = paginatedSchema(classSectionSchema);

export interface ClassSectionQuery {
  page: number;
  pageSize: number;
  search: string;
}

export async function fetchClassSections(q: ClassSectionQuery): Promise<Paginated<ClassSection>> {
  const res = await axiosClient.get('/class-sections', {
    params: { page: q.page, pageSize: q.pageSize, search: q.search || undefined, sort: 'code:asc' },
  });
  return trangLopSchema.parse(res.data);
}

export async function createClassSection(
  values: CreateClassSectionRequest,
): Promise<ClassSection> {
  const res = await axiosClient.post('/class-sections', values);
  return classSectionSchema.parse(res.data);
}

export async function updateClassSection(
  id: string,
  values: CreateClassSectionRequest,
): Promise<ClassSection> {
  const res = await axiosClient.patch(`/class-sections/${id}`, values);
  return classSectionSchema.parse(res.data);
}

/**
 * PUT /class-sections/:id/lecturer — RBAC danh 📝 nen BAT BUOC ly do.
 * `lecturerId: null` la go phan cong.
 */
export async function assignLecturer(
  id: string,
  lecturerId: string | null,
  reason: string,
): Promise<ClassSection> {
  const res = await axiosClient.put(`/class-sections/${id}/lecturer`, { lecturerId, reason });
  return classSectionSchema.parse(res.data);
}
