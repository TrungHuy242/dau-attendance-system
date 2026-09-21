import { Modal } from 'antd';
import { SPACE } from '@/shared/theme/tokens';
import { ExclamationCircleOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  content?: ReactNode;
  /** Chữ trên nút xác nhận */
  okText?: string;
  /** Hành động nguy hiểm (xóa, vô hiệu hóa) thì để true — nút xác nhận chuyển sang đỏ */
  danger?: boolean;
  confirmLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Hộp thoại xác nhận cho hành động khó hoàn tác. */
export function ConfirmDialog({
  open,
  title,
  content,
  okText = 'Xác nhận',
  danger = false,
  confirmLoading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      title={
        <span>
          <ExclamationCircleOutlined style={{ marginInlineEnd: SPACE.sm }} />
          {title}
        </span>
      }
      okText={okText}
      cancelText="Hủy"
      okButtonProps={{ danger }}
      confirmLoading={confirmLoading}
      onOk={onConfirm}
      onCancel={onCancel}
      destroyOnHidden
    >
      {content}
    </Modal>
  );
}
