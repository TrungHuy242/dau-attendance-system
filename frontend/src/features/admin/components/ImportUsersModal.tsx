import { useState } from 'react';
import { Alert, Button, Flex, Input, Modal, Result, Table, Typography, Upload } from 'antd';
import { CheckCircleOutlined, CloseCircleOutlined, DownloadOutlined, UploadOutlined } from '@ant-design/icons';
import { apiErrorMessage, apiFieldErrors } from '@/shared/api/axiosClient';
import { useScopedMutation } from '@/shared/api/scopedQuery';
import type { UserImportResult } from '@/shared/schemas';
import { FONT, SPACE } from '@/shared/theme/tokens';
import { emailSinhVien } from '@/shared/utils/studentCode';
import { importUsers } from '../api/userApi';
import { IMPORT_LABEL as L, USER_ADMIN_LABEL as LU } from '../constants/labels';
import { docFileNhap, fileMau, type DongNhap } from '../utils/importRows';

const LY_DO_TOI_THIEU = 5;
const CO_TRANG = 8;
const MODAL_WIDTH = 880;
const COT_DONG_WIDTH = 64;

interface Props {
  open: boolean;
  onClose: () => void;
  /** Tao xong — trang lam moi danh sach tai khoan. */
  onDone: () => void;
}

/**
 * MH-11 — Nhap danh sach sinh vien tu CSV (BR-48, docs/06).
 *
 * Doc va kiem file NGAY tren trinh duyet de quan tri vien thay dong sai truoc khi gui; may chu kiem lai
 * het (ca doi chieu CSDL: MSSV da thuoc tai khoan khac) va tra loi theo so dong — gop vao cung bang.
 * Tat ca hoac khong: con dong loi thi nut Tao bi khoa.
 */
export function ImportUsersModal({ open, onClose, onDone }: Props) {
  const [dong, setDong] = useState<DongNhap[] | null>(null);
  const [loiFile, setLoiFile] = useState<string | null>(null);
  const [lyDo, setLyDo] = useState('');
  const [daBam, setDaBam] = useState(false);

  const nhap = useScopedMutation<UserImportResult, unknown, void>({
    mutationFn: () => importUsers((dong ?? []).map((d) => d.row), lyDo.trim()),
    onSuccess: onDone,
  });

  // Loi may chu theo so dong ("3": "Thieu ho ten; ...") gop vao dong tuong ung.
  const loiMayChu = apiFieldErrors(nhap.error);
  const bang = (dong ?? []).map((d) => {
    const them = loiMayChu[String(d.dong)];
    return them ? { ...d, loi: [...d.loi, ...them.split('; ').filter((x) => !d.loi.includes(x))] } : d;
  });
  const soLoi = bang.filter((d) => d.loi.length > 0).length;
  const lyDoSai = lyDo.trim().length < LY_DO_TOI_THIEU;

  const chonFile = async (file: File) => {
    nhap.reset();
    try {
      const kq = docFileNhap(await file.text());
      setDong(kq.ok ? kq.dong : null);
      setLoiFile(kq.ok ? null : kq.loi);
    } catch {
      setDong(null);
      setLoiFile(L.readFailed);
    }
    return false; // Khong upload: chi doc noi dung.
  };

  const taiMau = () => {
    const url = URL.createObjectURL(fileMau());
    const a = document.createElement('a');
    a.href = url;
    a.download = L.templateName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const dongHop = () => {
    setDong(null);
    setLoiFile(null);
    setLyDo('');
    setDaBam(false);
    nhap.reset();
    onClose();
  };

  const xong = nhap.isSuccess ? nhap.data : null;

  return (
    <Modal
      open={open}
      title={L.title}
      width={MODAL_WIDTH}
      onCancel={nhap.isPending ? undefined : dongHop}
      closable={!nhap.isPending}
      maskClosable={false}
      destroyOnHidden
      footer={
        xong ? (
          <Button type="primary" onClick={dongHop}>
            {L.close}
          </Button>
        ) : dong ? (
          <Button
            type="primary"
            loading={nhap.isPending}
            disabled={soLoi > 0}
            onClick={() => {
              setDaBam(true);
              if (!lyDoSai) nhap.mutate();
            }}
          >
            {L.submit(bang.length)}
          </Button>
        ) : null
      }
    >
      {xong ? (
        <Result
          status="success"
          title={L.doneTitle(xong.created)}
          subTitle={L.passwordNote}
          extra={
            xong.skipped.length ? (
              <Flex vertical align="start" gap={SPACE.xs}>
                <Typography.Text>{L.skipped(xong.skipped.length)}</Typography.Text>
                {xong.skipped.map((s) => (
                  <Typography.Text key={s.row} type="secondary" style={{ fontFamily: FONT.mono }}>
                    {L.colRow} {s.row} · {s.studentCode}
                  </Typography.Text>
                ))}
              </Flex>
            ) : undefined
          }
        />
      ) : (
        <Flex vertical gap={SPACE.base}>
          <Flex gap={SPACE.sm} wrap align="center">
            <Upload accept=".csv,text/csv" showUploadList={false} beforeUpload={chonFile} disabled={nhap.isPending}>
              <Button icon={<UploadOutlined />}>{dong ? L.another : L.pick}</Button>
            </Upload>
            <Button type="link" icon={<DownloadOutlined />} onClick={taiMau}>
              {L.template}
            </Button>
          </Flex>
          <Typography.Text type="secondary">{L.pickHint}</Typography.Text>

          {loiFile ? <Alert type="error" showIcon message={loiFile} /> : null}
          {nhap.isError && soLoi === 0 ? <Alert type="error" showIcon message={apiErrorMessage(nhap.error)} /> : null}
          {nhap.isPending ? <Alert type="info" showIcon message={L.working} /> : null}

          {dong ? (
            <>
              <Alert
                type={soLoi ? 'error' : 'info'}
                showIcon
                message={L.summary(bang.length, soLoi)}
                description={soLoi ? L.fixFile : L.passwordNote}
              />
              <Table<DongNhap>
                size="small"
                rowKey="dong"
                dataSource={bang}
                pagination={{ pageSize: CO_TRANG, showSizeChanger: false, hideOnSinglePage: true }}
                scroll={{ x: true }}
                columns={[
                  { title: L.colRow, dataIndex: 'dong', width: COT_DONG_WIDTH, render: (v: number) => <span style={{ fontFamily: FONT.mono }}>{v}</span> },
                  { title: LU.fullName, render: (_, d) => d.row.fullName },
                  { title: LU.email, render: (_, d) => <span style={{ fontFamily: FONT.mono }}>{d.loi.length === 0 ? emailSinhVien(d.row.fullName, d.row.studentCode ?? '') : '—'}</span> },
                  { title: LU.organization, render: (_, d) => d.row.organization },
                  { title: LU.studentCode, render: (_, d) => <span style={{ fontFamily: FONT.mono }}>{d.row.studentCode ?? ''}</span> },
                  {
                    title: L.colError,
                    render: (_, d) =>
                      d.loi.length ? (
                        <Typography.Text type="danger">
                          <CloseCircleOutlined /> {d.loi.join('; ')}
                        </Typography.Text>
                      ) : (
                        <Typography.Text type="secondary">
                          <CheckCircleOutlined /> {L.rowOk}
                        </Typography.Text>
                      ),
                  },
                ]}
              />
              <div>
                <Typography.Text strong>{L.reason}</Typography.Text>
                <Input.TextArea
                  aria-label={L.reason}
                  value={lyDo}
                  onChange={(e) => setLyDo(e.target.value)}
                  placeholder={L.reasonPlaceholder}
                  autoSize={{ minRows: 2, maxRows: 4 }}
                  status={daBam && lyDoSai ? 'error' : undefined}
                  disabled={nhap.isPending}
                  style={{ marginTop: SPACE.xs }}
                />
                {daBam && lyDoSai ? <Typography.Text type="danger">{L.reasonError}</Typography.Text> : null}
              </div>
            </>
          ) : null}
        </Flex>
      )}
    </Modal>
  );
}
