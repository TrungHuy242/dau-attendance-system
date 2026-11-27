import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { RECOGNITION_LABEL as L } from '../../constants/labels';
import { useVerifications } from '../../hooks/useVerifications';

interface Props {
  sessionId: string;
  open: boolean;
  ending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Hop "Ket thuc phien check-in?" cua MH-23. Con nguoi trong khung "Cho xac minh" thi nhac truoc khi dong.
 * Tach khoi CheckinView de file do duoi 250 dong (CLAUDE.md muc 4).
 */
export function EndSessionDialog({ sessionId, open, ending, onConfirm, onCancel }: Props) {
  // Cung khoa cache voi khung "Cho xac minh" — khong goi them may chu.
  const soChoXacMinh = useVerifications(sessionId).data?.length ?? 0;
  return (
    <ConfirmDialog
      open={open}
      title={L.endTitle}
      content={soChoXacMinh > 0 ? `${L.endPending(soChoXacMinh)} ${L.endContent}` : L.endContent}
      okText={L.endOk}
      confirmLoading={ending}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
