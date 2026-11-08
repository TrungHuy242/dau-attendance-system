import { useState } from 'react';
import { Form, Input, Select } from 'antd';
import { ReasonModal, type ReasonFormValues } from '@/shared/components/ReasonModal';
import { ROLE, ROLE_SET } from '@/shared/constants/roles';
import type { CreateUserRequest } from '@/shared/schemas';
import { emailSinhVien, isStudentCode } from '@/shared/utils/studentCode';
import { FONT } from '@/shared/theme/tokens';
import { ACCOUNT_KIND, ACCOUNT_KIND_LABEL, USER_ADMIN_LABEL as L, type AccountKind } from '../constants/labels';

/**
 * BR-35 — tai khoan TAO HO chi la {PARTICIPANT} hoac {ADMIN}; may chu tu choi {PARTICIPANT, ORGANIZER}.
 * Nguoi quan ly su kien: tao xong roi bam "Cap quyen quan ly" (co ly do + nhat ky rieng). Khong cho chon
 * o day de Admin khong bi tu choi bang mot loi kho hieu.
 *
 * Chon loai truoc de biet can o nao: sinh vien nhap MSSV, email tu sinh; giang vien, can bo nhap email ngoai.
 */
const CAC_LOAI = Object.values(ACCOUNT_KIND);

interface Props {
  open: boolean;
  submitting: boolean;
  /** Loi theo tung truong tu may chu, vi du { email: "Email da ton tai" }. */
  fieldErrors: Record<string, string>;
  onSubmit: (values: CreateUserRequest, reason: string) => void;
  onCancel: () => void;
}

/**
 * Tao tai khoan di qua `ReasonModal` chu khong mot modal rieng: ma tran phan quyen danh 📝
 * cho "Tao / khoa / reset mat khau tai khoan", nen ly do la bat buoc y het hai
 * thao tac kia. Bon truong ho so nam trong khe `extra`, phia tren o ly do.
 */
export function CreateUserModal({ open, submitting, fieldErrors, onSubmit, onCancel }: Props) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [kind, setKind] = useState<AccountKind>(ACCOUNT_KIND.STUDENT);
  const [studentCode, setStudentCode] = useState('');
  const laSinhVien = kind === ACCOUNT_KIND.STUDENT;
  const mssvDung = isStudentCode(studentCode);
  const xemTruocEmail = fullName.trim() && mssvDung ? emailSinhVien(fullName, studentCode.trim()) : '';

  const dong = () => {
    setFullName('');
    setEmail('');
    setOrganization('');
    setKind(ACCOUNT_KIND.STUDENT);
    setStudentCode('');
    onCancel();
  };

  return (
    <ReasonModal
      open={open}
      title={L.modalCreateTitle}
      okText={L.create}
      okDisabled={laSinhVien ? !mssvDung : !email.trim()}
      confirmLoading={submitting}
      onSubmit={(values: ReasonFormValues) => {
        onSubmit(
          {
            fullName: fullName.trim(),
            email: laSinhVien ? undefined : email.trim(),
            organization: organization.trim(),
            roles: ROLE_SET[kind === ACCOUNT_KIND.ADMIN ? ROLE.ADMIN : ROLE.PARTICIPANT],
            studentCode: laSinhVien ? studentCode.trim() : undefined,
          },
          values.reason,
        );
      }}
      onCancel={dong}
      extra={
        <>
          <Form.Item
            htmlFor="tk-kind"
            label={L.accountKind}
            required
            extra={L.roleCreateHint}
            validateStatus={fieldErrors.roles ? 'error' : undefined}
            help={fieldErrors.roles}
          >
            <Select
              id="tk-kind"
              value={kind}
              onChange={setKind}
              options={CAC_LOAI.map((k) => ({ value: k, label: ACCOUNT_KIND_LABEL[k] }))}
            />
          </Form.Item>

          <Form.Item
            htmlFor="tk-fullName"
            label={L.fullName}
            required
            validateStatus={fieldErrors.fullName ? 'error' : undefined}
            help={fieldErrors.fullName}
          >
            <Input
              id="tk-fullName"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={L.fullNamePlaceholder}
            />
          </Form.Item>

          {laSinhVien ? (
            <>
              <Form.Item
                htmlFor="tk-studentCode"
                label={L.studentCode}
                required
                extra={L.studentCodeHint}
                validateStatus={fieldErrors.studentCode ? 'error' : undefined}
                help={fieldErrors.studentCode}
              >
                <Input
                  id="tk-studentCode"
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value)}
                  placeholder={L.studentCodePlaceholder}
                  inputMode="numeric"
                  style={{ fontFamily: FONT.mono }}
                />
              </Form.Item>

              <Form.Item
                htmlFor="tk-email-auto"
                label={L.email}
                extra={L.emailAuto}
                validateStatus={fieldErrors.email ? 'error' : undefined}
                help={fieldErrors.email}
              >
                <Input
                  id="tk-email-auto"
                  readOnly
                  value={xemTruocEmail}
                  placeholder={L.emailPending}
                  style={{ fontFamily: FONT.mono }}
                />
              </Form.Item>
            </>
          ) : (
            <Form.Item
              htmlFor="tk-email"
              label={L.email}
              required
              validateStatus={fieldErrors.email ? 'error' : undefined}
              help={fieldErrors.email}
            >
              <Input
                id="tk-email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={L.emailPlaceholder}
                style={{ fontFamily: FONT.mono }}
              />
            </Form.Item>
          )}

          <Form.Item
            htmlFor="tk-organization"
            label={L.organization}
            required
            validateStatus={fieldErrors.organization ? 'error' : undefined}
            help={fieldErrors.organization}
          >
            <Input
              id="tk-organization"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder={L.organizationPlaceholder}
            />
          </Form.Item>
        </>

      }
    />
  );
}
