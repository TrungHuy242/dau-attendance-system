import { useMemo } from 'react';
import { Alert, Form, Input, Modal, Select } from 'antd';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { ReactNode } from 'react';
import { SPACE } from '@/shared/theme/tokens';

/** Tối thiểu 5 ký tự để chặn lý do kiểu "ok", "x" — phải là câu người khác đọc hiểu được. */
const MIN_REASON_LENGTH = 5;

const MAX_REASON_LENGTH = 300;

const reasonSchema = z.object({
  category: z.string().optional(),
  reason: z
    .string()
    .trim()
    .min(MIN_REASON_LENGTH, `Nhập lý do, tối thiểu ${MIN_REASON_LENGTH} ký tự`),
});

/** N12: thao tac thu cong luc phien dang chay — nguyen nhan da noi du, ly do chu de trong duoc. */
const reasonOptionalSchema = z.object({
  category: z.string().optional(),
  reason: z.string().trim().max(MAX_REASON_LENGTH),
});

export type ReasonFormValues = z.infer<typeof reasonSchema>;

interface CategoryOption {
  value: string;
  label: string;
}

interface ReasonModalProps {
  open: boolean;
  title: string;
  /** Câu giải thích vì sao bắt buộc nhập lý do */
  hint?: string;
  /** Có danh sách nguyên nhân thì bắt buộc chọn một mục */
  categoryOptions?: CategoryOption[];
  categoryLabel?: string;
  /** Mac dinh "Chon {nhan}" — nhan dang cau hoi ("Vi sao sua?") thi truyen rieng. */
  categoryPlaceholder?: string;
  /**
   * Truong phu rieng cua tung thao tac, ve phia TREN o ly do.
   * VD: o chon nguoi quan ly moi, o go lai email de xac nhan xoa.
   * Gia tri cua no do noi goi tu giu — modal nay chi chiu trach nhiem bat ly do.
   */
  extra?: ReactNode;
  okText?: string;
  /**
   * Dieu kien khoa nut RIENG cua tung thao tac, cong them voi dieu kien "ly do
   * hop le" ma modal nay tu lo. VD: xoa ho so khuon mat con doi go dung MSSV.
   */
  okDisabled?: boolean;
  danger?: boolean;
  /**
   * N12 (28/11/2026): ly do chu TUY CHON — chi dung cho check-in / check-out / vao lai thu cong khi phien dang chay
   * (nguyen nhan van bat buoc). Sua ket qua / sua luot sau xac nhan, vo hieu hoa ho so... van bat buoc ly do.
   */
  reasonOptional?: boolean;
  confirmLoading?: boolean;
  onSubmit: (values: ReasonFormValues) => void;
  onCancel: () => void;
}

/**
 * Modal bắt buộc nhập lý do. Dùng lại ở: điểm danh thủ công, sửa kết quả sau khi
 * phiên đã xác nhận, vô hiệu hóa hồ sơ khuôn mặt — CLAUDE.md mục 8.
 *
 * Nút xác nhận bị khóa cho tới khi form hợp lệ. Có `categoryOptions` thì bắt buộc
 * chọn nguyên nhân, không chỉ nhập chữ.
 */
export function ReasonModal({
  open,
  title,
  hint,
  categoryOptions,
  categoryLabel = 'Nguyên nhân',
  categoryPlaceholder,
  extra,
  okText = 'Xác nhận',
  okDisabled = false,
  danger = false,
  reasonOptional = false,
  confirmLoading = false,
  onSubmit,
  onCancel,
}: ReasonModalProps) {
  const requireCategory = Boolean(categoryOptions?.length);

  const schema = useMemo(
    () =>
      (reasonOptional ? reasonOptionalSchema : reasonSchema).superRefine((values, ctx) => {
        if (requireCategory && !values.category) {
          ctx.addIssue({ code: 'custom', message: 'Chọn một nguyên nhân', path: ['category'] });
        }
      }),
    [requireCategory, reasonOptional],
  );

  const { control, handleSubmit, reset } = useForm<ReasonFormValues>({
    resolver: zodResolver(schema),
    mode: 'onChange',
    defaultValues: { category: undefined, reason: '' },
  });

  /**
   * Hop le tinh tren GIA TRI HIEN TAI moi lan ve, khong dua vao `formState.isValid`:
   * noi goi co the bat/tat o nguyen nhan giua chung (MH-24: doi trang thai lam hien
   * cau hoi "Vi sao sua?"), va `isValid` chi tinh lai khi mot truong doi — nut
   * xac nhan se mo sai cho toi lan go phim tiep theo.
   */
  const giaTri = useWatch({ control });
  const hopLe = schema.safeParse(giaTri).success;

  /**
   * KHONG xoa noi dung luc bam xac nhan: may chu co the tu choi (vd. thu quyen nguoi con quan ly
   * su kien), khi do chu da go phai con nguyen de sua roi gui lai. Noi goi chi dong hop khi
   * THANH CONG hoac khi bam Huy, nen xoa o `afterClose` — luc hop da dong han.
   */
  const submit = handleSubmit((values) => {
    onSubmit({ ...values, reason: values.reason.trim() });
  });

  return (
    <Modal
      open={open}
      title={title}
      okText={okText}
      cancelText="Hủy"
      // Chặn xác nhận khi chưa nhập đủ — đây là ràng buộc nghiệp vụ, không phải trang trí.
      okButtonProps={{ danger, disabled: !hopLe || okDisabled }}
      confirmLoading={confirmLoading}
      onOk={submit}
      onCancel={onCancel}
      afterClose={() => reset()}
      destroyOnHidden
    >
      {hint ? (
        <Alert type="info" showIcon message={hint} style={{ marginBottom: SPACE.base }} />
      ) : null}

      <Form layout="vertical" onFinish={submit}>
        {extra}

        {requireCategory ? (
          <Controller
            name="category"
            control={control}
            render={({ field, fieldState }) => (
              <Form.Item
                htmlFor="lydo-category"
                label={categoryLabel}
                required
                validateStatus={fieldState.error ? 'error' : undefined}
                help={fieldState.error?.message}
              >
                <Select
                  id="lydo-category"
                  {...field}
                  placeholder={categoryPlaceholder ?? `Chọn ${categoryLabel.toLowerCase()}`}
                  options={categoryOptions}
                  allowClear
                />
              </Form.Item>
            )}
          />
        ) : null}

        <Controller
          name="reason"
          control={control}
          render={({ field, fieldState }) => (
            <Form.Item
              htmlFor="lydo-reason"
              label={reasonOptional ? 'Lý do (không bắt buộc)' : 'Lý do'}
              required={!reasonOptional}
              validateStatus={fieldState.error ? 'error' : undefined}
              help={fieldState.error?.message}
            >
              <Input.TextArea
                id="lydo-reason"
                {...field}
                rows={3}
                maxLength={MAX_REASON_LENGTH}
                showCount
                placeholder={reasonOptional ? 'Ghi thêm nếu cần' : 'Ghi rõ lý do để người khác đọc lại hiểu được'}
              />
            </Form.Item>
          )}
        />
      </Form>
    </Modal>
  );
}
