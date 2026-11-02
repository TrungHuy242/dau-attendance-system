import { useState } from 'react';
import { Form, Input, Select } from 'antd';
import { ReasonModal, type ReasonFormValues } from '@/shared/components/ReasonModal';
import { ROLE, ROLE_LABEL, ROLE_SET, type Role } from '@/shared/constants/roles';
import type { CreateUserRequest } from '@/shared/schemas';
import { FONT } from '@/shared/theme/tokens';
import { USER_ADMIN_LABEL as L } from '../constants/labels';

/**
 * BR-35 — tai khoan TAO HO chi la {PARTICIPANT} hoac {ADMIN}; may chu tu choi {PARTICIPANT, ORGANIZER}.
 * Nguoi quan ly su kien: tao xong roi bam "Cap quyen quan ly" (co ly do + nhat ky rieng). Khong cho chon
 * o day de Admin khong bi tu choi bang mot loi kho hieu.
 */
const VAI_TRO_KHI_TAO: Role[] = [ROLE.PARTICIPANT, ROLE.ADMIN];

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
  // Vai tro "cao nhat"; tap vai tro gui di lay tu ROLE_SET (BR-01, BR-35).
  const [role, setRole] = useState<Role>(ROLE.PARTICIPANT);
  const [studentCode, setStudentCode] = useState('');
  const laSinhVien = role === ROLE.PARTICIPANT;

  const dong = () => {
    setFullName('');
    setEmail('');
    setOrganization('');
    setRole(ROLE.PARTICIPANT);
    setStudentCode('');
    onCancel();
  };

  return (
    <ReasonModal
      open={open}
      title={L.modalCreateTitle}
      okText={L.create}
      confirmLoading={submitting}
      onSubmit={(values: ReasonFormValues) => {
        onSubmit(
          {
            fullName: fullName.trim(),
            email: email.trim(),
            organization: organization.trim(),
            roles: ROLE_SET[role],
            studentCode: laSinhVien && studentCode.trim() ? studentCode.trim() : undefined,
          },
          values.reason,
        );
      }}
      onCancel={dong}
      extra={
        <>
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

          {laSinhVien ? (
            <Form.Item
              htmlFor="tk-studentCode"
              label={L.studentCode}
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
          ) : null}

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

          <Form.Item
            htmlFor="tk-role"
            label={L.role}
            required
            extra={L.roleCreateHint}
            validateStatus={fieldErrors.roles ? 'error' : undefined}
            help={fieldErrors.roles}
          >
            <Select
              id="tk-role"
              value={role}
              onChange={setRole}
              options={VAI_TRO_KHI_TAO.map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
            />
          </Form.Item>
        </>

      }
    />
  );
}
