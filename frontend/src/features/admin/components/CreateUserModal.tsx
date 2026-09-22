import { useState } from 'react';
import { Form, Input, Select } from 'antd';
import { ReasonModal, type ReasonFormValues } from '@/shared/components/ReasonModal';
import { ROLE, ROLE_LABEL, type Role } from '@/shared/constants/roles';
import type { CreateUserRequest } from '@/shared/schemas';
import { FONT } from '@/shared/theme/tokens';
import { USER_ADMIN_LABEL as L } from '../constants/labels';

interface Props {
  open: boolean;
  submitting: boolean;
  /** Loi theo tung truong tu may chu, vi du { email: "Email da ton tai" }. */
  fieldErrors: Record<string, string>;
  onSubmit: (values: CreateUserRequest, reason: string) => void;
  onCancel: () => void;
}

/**
 * Tao tai khoan di qua `ReasonModal` chu khong mot modal rieng: RBAC 4.1 danh 📝
 * cho "Tao / khoa / reset mat khau tai khoan", nen ly do la bat buoc y het hai
 * thao tac kia. Ba truong ho so nam trong khe `extra`, phia tren o ly do.
 */
export function CreateUserModal({ open, submitting, fieldErrors, onSubmit, onCancel }: Props) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>(ROLE.LECTURER);

  const dong = () => {
    setFullName('');
    setEmail('');
    setRole(ROLE.LECTURER);
    onCancel();
  };

  return (
    <ReasonModal
      open={open}
      title={L.modalCreateTitle}
      hint={L.createHint}
      okText={L.create}
      confirmLoading={submitting}
      onSubmit={(values: ReasonFormValues) => {
        onSubmit({ fullName: fullName.trim(), email: email.trim(), role }, values.reason);
      }}
      onCancel={dong}
      extra={
        <>
          <Form.Item
            label={L.fullName}
            required
            validateStatus={fieldErrors.fullName ? 'error' : undefined}
            help={fieldErrors.fullName}
          >
            <Input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nguyễn Văn A"
            />
          </Form.Item>

          <Form.Item
            label={L.email}
            required
            validateStatus={fieldErrors.email ? 'error' : undefined}
            help={fieldErrors.email}
          >
            <Input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ten@dau.edu.vn"
              style={{ fontFamily: FONT.mono }}
            />
          </Form.Item>

          <Form.Item
            label={L.role}
            required
            validateStatus={fieldErrors.role ? 'error' : undefined}
            help={fieldErrors.role}
          >
            <Select
              value={role}
              onChange={setRole}
              options={Object.values(ROLE).map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
            />
          </Form.Item>
        </>
      }
    />
  );
}
