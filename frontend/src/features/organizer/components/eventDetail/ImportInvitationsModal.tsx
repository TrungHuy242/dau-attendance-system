import { useState } from 'react';
import { Alert, App, Button, Flex, List, Modal, Typography, Upload } from 'antd';
import { InboxOutlined, UploadOutlined } from '@ant-design/icons';
import type { UploadFile } from 'antd/es/upload/interface';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import type {
  InvitationImportResult,
  InvitationImportRow,
} from '@/shared/schemas';
import { FONT, SPACE } from '@/shared/theme/tokens';
import { parseCsv } from '@/shared/utils/csv';
import { INVITATIONS_TAB_LABEL as L } from '../../constants/labels';
import { useImportInvitations } from '../../hooks/useInvitations';

const MAX_CSV_ROWS = 200;
const PREVIEW_MAX_HEIGHT = 200;

interface ImportInvitationsModalProps {
  eventId: string;
  open: boolean;
  onCancel: () => void;
  onSuccess?: () => void;
}

export function ImportInvitationsModal({
  eventId,
  open,
  onCancel,
  onSuccess,
}: ImportInvitationsModalProps) {
  const { message } = App.useApp();
  const importMutation = useImportInvitations(eventId);

  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [parsedRows, setParsedRows] = useState<InvitationImportRow[] | null>(null);
  const [importResult, setImportResult] = useState<InvitationImportResult | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const handleReset = () => {
    setFileList([]);
    setParsedRows(null);
    setImportResult(null);
    setErrorText(null);
  };

  const handleClose = () => {
    handleReset();
    onCancel();
  };

  const handleFileChange = (file: File) => {
    setErrorText(null);
    setImportResult(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const rawRows = parseCsv(text);
        if (rawRows.length === 0) {
          setErrorText(L.empty);
          setParsedRows(null);
          return;
        }

        // Bỏ dòng tiêu đề nếu có
        let dataRows = rawRows;
        if (dataRows.length > 0 && /họ|tên|name|email/i.test(dataRows[0]!.join(' '))) {
          dataRows = dataRows.slice(1);
        }

        if (dataRows.length > MAX_CSV_ROWS) {
          setErrorText(L.importMaxRowsError);
          setParsedRows(null);
          return;
        }

        const rows: InvitationImportRow[] = dataRows.map((r) => ({
          fullName: r[0]?.trim() ?? '',
          email: r[1]?.trim() ?? '',
          organization: r[2]?.trim() ?? '',
          note: r[3]?.trim() || undefined,
        }));

        setParsedRows(rows);
      } catch {
        setErrorText(L.importReadError);
        setParsedRows(null);
      }
    };
    reader.readAsText(file);
    return false;
  };

  const handleUpload = () => {
    if (!parsedRows || parsedRows.length === 0) return;
    importMutation.mutate(
      { rows: parsedRows },
      {
        onSuccess: (res) => {
          setImportResult(res);
          message.success(L.importResultSummary(res.created, res.skipped.length));
          onSuccess?.();
        },
        onError: (err) => {
          message.error(apiErrorMessage(err));
        },
      },
    );
  };

  return (
    <Modal
      open={open}
      title={L.modalImportTitle}
      onCancel={handleClose}
      destroyOnHidden
      footer={
        importResult ? (
          <Button type="primary" onClick={handleClose}>
            Đóng
          </Button>
        ) : (
          <Flex justify="flex-end" gap={SPACE.xs}>
            <Button onClick={handleClose}>{L.btnCancel}</Button>
            <Button
              type="primary"
              icon={<UploadOutlined />}
              disabled={!parsedRows || parsedRows.length === 0}
              loading={importMutation.isPending}
              onClick={handleUpload}
            >
              {L.importBtn}
            </Button>
          </Flex>
        )
      }
    >
      <Flex vertical gap={SPACE.base}>
        <Typography.Paragraph type="secondary">{L.importGuide}</Typography.Paragraph>

        {!importResult && (
          <Upload.Dragger
            accept=".csv"
            maxCount={1}
            fileList={fileList}
            beforeUpload={(file) => {
              setFileList([file]);
              handleFileChange(file);
              return false;
            }}
            onRemove={() => {
              handleReset();
            }}
          >
            <p className="ant-upload-drag-icon">
              <InboxOutlined />
            </p>
            <p className="ant-upload-text">{L.importChooseFile}</p>
          </Upload.Dragger>
        )}

        {errorText && <Alert type="error" message={errorText} showIcon />}

        {parsedRows && !importResult && (
          <Alert
            type="info"
            message={L.importParsed(parsedRows.length)}
            showIcon
          />
        )}

        {importResult && (
          <Flex vertical gap={SPACE.xs}>
            <Alert
              type={importResult.skipped.length > 0 ? 'warning' : 'success'}
              message={L.importResultSummary(importResult.created, importResult.skipped.length)}
              showIcon
            />
            {importResult.skipped.length > 0 && (
              <Flex vertical gap={SPACE.xs}>
                <Typography.Text strong>{L.importSkippedTitle}</Typography.Text>
                <div style={{ maxHeight: PREVIEW_MAX_HEIGHT, overflowY: 'auto' }}>
                  <List
                    size="small"
                    bordered
                    dataSource={importResult.skipped}
                    renderItem={(item) => (
                      <List.Item>
                        <Typography.Text style={{ fontFamily: FONT.mono }}>
                          {L.importSkippedRow(item.index, item.email ?? '', item.reason)}
                        </Typography.Text>
                      </List.Item>
                    )}
                  />
                </div>
              </Flex>
            )}
          </Flex>
        )}
      </Flex>
    </Modal>
  );
}
