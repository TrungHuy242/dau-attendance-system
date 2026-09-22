/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 */
import { useRef, useState } from 'react';
import { Alert, App, Button, Card, Flex, Result, Select, Steps, Typography } from 'antd';
import { DownloadOutlined, UploadOutlined } from '@ant-design/icons';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { invalidateScoped, useScopedMutation } from '@/shared/api/scopedQuery';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import {
  IMPORT_ACCEPT,
  IMPORT_MAX_BYTES,
  IMPORT_PREVIEW_TTL_MINUTES,
  IMPORT_TEMPLATE_URL,
} from '@/shared/constants/imports';
import type { ImportCommitResponse, ImportPreviewResponse } from '@/shared/schemas';
import { FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { commitImport, previewImport } from '../api/importApi';
import { adminKeys } from '../api/queryKeys';
import { ImportPreviewTable } from '../components/ImportPreviewTable';
import { IMPORT_LABEL as L } from '../constants/labels';
import { useClassSections } from '../hooks/useClassSections';

export function StudentImportPage() {
  const { message } = App.useApp();
  const oFile = useRef<HTMLInputElement>(null);

  const [classSectionId, setClassSectionId] = useState<string | undefined>();
  const [loiFile, setLoiFile] = useState<string | null>(null);
  const [xemTruoc, setXemTruoc] = useState<ImportPreviewResponse | null>(null);
  const [ketQua, setKetQua] = useState<ImportCommitResponse | null>(null);

  const lop = useClassSections({ page: 1, pageSize: 200, search: '' });

  const doc = useScopedMutation<ImportPreviewResponse, unknown, File>({
    mutationFn: (file) => previewImport(classSectionId!, file),
    onSuccess: setXemTruoc,
    onError: (error) => message.error(apiErrorMessage(error, L.previewFailed)),
  });

  const nhap = useScopedMutation<ImportCommitResponse, unknown, string>({
    mutationFn: commitImport,
    onSuccess: async (kq) => {
      setKetQua(kq);
      setXemTruoc(null);
      // Si so lop doi -> man hinh lop hoc phan va ho so khuon mat deu lac hau.
      await invalidateScoped(adminKeys.classSections({ page: 1, pageSize: 200, search: '' }));
    },
    onError: (error) => message.error(apiErrorMessage(error, L.commitFailed)),
  });

  const chonFile = (file: File | undefined) => {
    setLoiFile(null);
    if (!file) return;

    // Kiem o FE truoc khi gui — backend van kiem lai day du.
    if (!file.name.toLowerCase().endsWith(IMPORT_ACCEPT)) return setLoiFile(L.fileWrongType);
    if (file.size > IMPORT_MAX_BYTES) return setLoiFile(L.fileTooBig);

    doc.mutate(file);
  };

  const batDauLai = () => {
    setXemTruoc(null);
    setKetQua(null);
    doc.reset();
    nhap.reset();
    if (oFile.current) oFile.current.value = '';
  };

  const buoc = ketQua ? 3 : xemTruoc ? 2 : classSectionId ? 1 : 0;
  const coLoi = (xemTruoc?.errorCount ?? 0) > 0;

  return (
    <>
      <PageHeader title={L.pageTitle} description={L.pageDescription} />

      <Steps
        current={buoc}
        size="small"
        style={{ marginBottom: SPACE.lg, maxWidth: 720 }}
        items={[
          { title: L.stepClass },
          { title: L.stepFile },
          { title: L.stepPreview },
          { title: L.stepDone },
        ]}
      />

      {/* --- Xong: khong hien lai form de khong bam nhap lan hai theo quan tinh --- */}
      {ketQua ? (
        <Result
          status="success"
          title={L.doneTitle}
          subTitle={L.doneDetail(
            ketQua.insertedCount,
            ketQua.linkedCount,
            ketQua.accountCount,
            ketQua.classStudentCount,
          )}
          extra={
            <Button type="primary" onClick={batDauLai}>
              {L.startOver}
            </Button>
          }
        />
      ) : (
        <>
          <Card style={{ marginBottom: SPACE.base }}>
            <Flex gap={SPACE.base} wrap align="flex-end">
              <Flex vertical gap={SPACE.xs} style={{ minWidth: 320 }}>
                <Typography.Text strong>{L.classLabel}</Typography.Text>
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder={L.classPlaceholder}
                  value={classSectionId}
                  // Doi lop giua chung thi ban xem truoc cu khong con dung lop nao.
                  onChange={(v) => {
                    setClassSectionId(v);
                    batDauLai();
                  }}
                  options={(lop.data?.items ?? []).map((c) => ({
                    value: c.id,
                    label: `${c.code} — ${c.name}`,
                  }))}
                />
              </Flex>

              <Button
                icon={<DownloadOutlined />}
                href={IMPORT_TEMPLATE_URL}
                download
              >
                {L.downloadTemplate}
              </Button>

              <input
                ref={oFile}
                type="file"
                accept={IMPORT_ACCEPT}
                style={{ display: 'none' }}
                onChange={(e) => chonFile(e.target.files?.[0])}
              />
              <Button
                type="primary"
                icon={<UploadOutlined />}
                disabled={!classSectionId}
                loading={doc.isPending}
                onClick={() => oFile.current?.click()}
              >
                {L.pickFile}
              </Button>
            </Flex>

            <Typography.Paragraph
              type="secondary"
              style={{ marginTop: SPACE.md, marginBottom: 0, fontSize: FONT_SIZE.xs }}
            >
              {L.templateHint} {L.fileHint}
            </Typography.Paragraph>

            {loiFile ? (
              <Alert type="error" showIcon message={loiFile} style={{ marginTop: SPACE.md }} />
            ) : null}
          </Card>

          {doc.isError ? (
            <ErrorState
              title={L.previewFailed}
              description={apiErrorMessage(doc.error, L.previewFailed)}
              onRetry={() => oFile.current?.click()}
            />
          ) : null}

          {xemTruoc ? (
            <Card>
              <Flex justify="space-between" align="center" wrap gap={SPACE.sm} style={{ marginBottom: SPACE.base }}>
                <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
                  {xemTruoc.fileName} → {xemTruoc.classSectionCode}
                </Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.xs }}>
                  {L.expiresIn(IMPORT_PREVIEW_TTL_MINUTES)}
                </Typography.Text>
              </Flex>

              <ImportPreviewTable data={xemTruoc} />

              <Flex gap={SPACE.sm} style={{ marginTop: SPACE.lg }}>
                <Button
                  type="primary"
                  size="large"
                  // Con bat ky dong loi nao thi khoa. Server cung tu choi.
                  disabled={coLoi}
                  loading={nhap.isPending}
                  onClick={() => nhap.mutate(xemTruoc.previewToken)}
                >
                  {L.confirm}
                </Button>
                <Button size="large" onClick={batDauLai}>
                  {L.back}
                </Button>
              </Flex>
            </Card>
          ) : null}
        </>
      )}
    </>
  );
}
