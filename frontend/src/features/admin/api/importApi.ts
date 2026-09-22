import { axiosClient } from '@/shared/api/axiosClient';
import {
  importCommitResponseSchema,
  importPreviewResponseSchema,
  type ImportCommitResponse,
  type ImportPreviewResponse,
} from '@/shared/schemas';

/**
 * POST /imports/students/preview — gui file len, KHONG doc file o FE.
 *
 * Doc Excel la viec cua backend (STEP6 muc 2). FE chi kiem duoi file va dung
 * luong truoc khi gui, de nguoi dung khong phai cho mot vong len xuong chi de
 * biet minh chon nham file.
 */
export async function previewImport(
  classSectionId: string,
  file: File,
): Promise<ImportPreviewResponse> {
  const form = new FormData();
  form.append('classSectionId', classSectionId);
  form.append('file', file);

  const res = await axiosClient.post('/imports/students/preview', form);
  return importPreviewResponseSchema.parse(res.data);
}

/**
 * POST /imports/students/commit — chi gui MA ban xem truoc.
 *
 * Du lieu da nam o may chu tu buoc xem truoc nen khong sua duoc giua hai buoc,
 * va ma dung mot lan nen bam xac nhan lan hai khong nhan doi du lieu.
 */
export async function commitImport(previewToken: string): Promise<ImportCommitResponse> {
  const res = await axiosClient.post('/imports/students/commit', { previewToken });
  return importCommitResponseSchema.parse(res.data);
}
