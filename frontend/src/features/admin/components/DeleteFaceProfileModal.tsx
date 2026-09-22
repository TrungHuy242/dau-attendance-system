import { useState } from 'react';
import { Form, Input } from 'antd';
import { ReasonModal, type ReasonFormValues } from '@/shared/components/ReasonModal';
import type { FaceProfile } from '@/shared/schemas';
import { FONT } from '@/shared/theme/tokens';
import { FACE_PROFILE_ADMIN_LABEL as L } from '../constants/labels';

interface Props {
  /** `null` la dong. */
  target: FaceProfile | null;
  submitting: boolean;
  onSubmit: (reason: string) => void;
  onCancel: () => void;
}

/**
 * Xoa du lieu khuon mat — KHONG DAO NGUOC DUOC.
 *
 * Ngoai ly do bat buoc, con bat go lai MSSV. Ly do khong phai de "chac chan hon"
 * mot cach chung chung: no buoc nguoi dung doc lai dong minh dang thao tac. Bam
 * nham dong trong mot bang 90 sinh vien la chuyen xay ra that, va o day hau qua
 * la sinh vien do phai dang ky lai tu dau.
 *
 * Nut xac nhan mo khoa khi CA HAI dieu kien du: ly do hop le (ReasonModal lo)
 * va MSSV go dung (kiem o day).
 */
export function DeleteFaceProfileModal({ target, submitting, onSubmit, onCancel }: Props) {
  const [goLai, setGoLai] = useState('');

  const khop = target !== null && goLai.trim() === target.studentCode;
  const daGo = goLai.trim().length > 0;

  const dong = () => {
    setGoLai('');
    onCancel();
  };

  return (
    <ReasonModal
      open={target !== null}
      title={L.modalDeleteTitle}
      hint={L.deleteHint}
      okText={L.remove}
      danger
      // Chua go dung MSSV thi nut bi khoa, khong goi may chu.
      okDisabled={!khop}
      confirmLoading={submitting}
      onSubmit={(values: ReasonFormValues) => {
        if (!khop) return;
        setGoLai('');
        onSubmit(values.reason);
      }}
      onCancel={dong}
      extra={
        <Form.Item
          label={L.deleteConfirmLabel}
          required
          validateStatus={daGo && !khop ? 'error' : undefined}
          help={daGo && !khop ? L.deleteConfirmWrong : undefined}
          extra={
            target ? (
              <span style={{ fontFamily: FONT.mono }}>
                {target.studentCode} · {target.fullName}
              </span>
            ) : undefined
          }
        >
          <Input
            value={goLai}
            onChange={(e) => setGoLai(e.target.value)}
            placeholder={target?.studentCode}
            style={{ fontFamily: FONT.mono }}
            autoComplete="off"
          />
        </Form.Item>
      }
    />
  );
}
