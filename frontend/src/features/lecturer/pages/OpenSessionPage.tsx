/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * S-22 — Mo buoi diem danh (UC-08).
 * Mot form ngan, khong chia buoc: bon truong, trong do hai truong cuoi chi hien
 * khi bat theo doi ra/vao. Chia buoc mot form bon truong la lam dai them viec
 * von ngan.
 */
import { useEffect } from 'react';
import {
  Alert,
  Button,
  Card,
  Flex,
  Form,
  InputNumber,
  Select,
  Switch,
  Typography,
  message,
} from 'antd';
import { LeftOutlined } from '@ant-design/icons';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { z } from 'zod';
import { apiErrorMessage, apiFieldErrors } from '@/shared/api/axiosClient';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { createSessionRequestSchema } from '@/shared/schemas';
import { FONT_SIZE, SPACE } from '@/shared/theme/tokens';
import { OPEN_SESSION_LABEL as L } from '../constants/labels';
import { useCreateSession } from '../hooks/useCreateSession';
import { useMyClassSections } from '../hooks/useMyClassSections';
import { useRooms } from '../hooks/useRooms';

/**
 * `presenceTrackingEnabled` va `roomId` deu co `.default()` trong schema hop dong,
 * nen kieu VAO (form dang go) khac kieu RA (da parse). React Hook Form lam viec
 * voi kieu VAO; `handleSubmit` parse mot lan de tra kieu RA cho noi goi.
 */
type FormValues = z.input<typeof createSessionRequestSchema>;

const CARD_WIDTH = 560;

const MAC_DINH: FormValues = {
  classSectionId: '',
  periods: 3,
  // BR-25 — theo doi ra/vao MAC DINH TAT, GV bat cho tung buoi.
  presenceTrackingEnabled: false,
  roomId: null,
};

export function OpenSessionPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const classIdTuDuongDan = searchParams.get('classId') ?? '';

  const { data: cacLop, isPending, isError, refetch } = useMyClassSections();
  const moBuoi = useCreateSession();
  const phong = useRooms();

  const { control, handleSubmit, reset, setError } = useForm<FormValues>({
    resolver: zodResolver(createSessionRequestSchema),
    defaultValues: MAC_DINH,
    mode: 'onSubmit',
  });

  /**
   * Chon san lop khi den tu S-21. Doi sau khi danh sach lop ve moi dat, vi o
   * chon chi hien thi duoc dung nhan khi da co danh sach; dat truoc thi nguoi
   * dung thay mot ma lop tran.
   */
  useEffect(() => {
    if (!cacLop) return;
    const hopLe = cacLop.some((c) => c.id === classIdTuDuongDan);
    reset({ ...MAC_DINH, classSectionId: hopLe ? classIdTuDuongDan : '' });
  }, [cacLop, classIdTuDuongDan, reset]);

  // Loi theo tung truong tu may chu gan dung duoi o do.
  useEffect(() => {
    if (!moBuoi.error) return;
    for (const [ten, loi] of Object.entries(apiFieldErrors(moBuoi.error))) {
      if (ten in MAC_DINH && loi) {
        setError(ten as keyof FormValues, { type: 'server', message: loi });
      }
    }
  }, [moBuoi.error, setError]);

  /**
   * `useWatch` chu khong phai `watch()`: `watch` tra ve mot ham moi moi lan render
   * nen React Compiler bo qua viec ghi nho ca component nay (oxlint bao
   * `react(incompatible-library)`). `useWatch` dang ky mot dang theo doi thuc su.
   */
  const batRaVao = useWatch({ control, name: 'presenceTrackingEnabled' }) === true;

  const submit = handleSubmit((values) => {
    moBuoi.mutate(
      createSessionRequestSchema.parse({
        ...values,
        // Tat theo doi ra/vao thi khong gui phong: gui kem se luu mot phong
        // khong he duoc dung, roi mot ngay nao do co nguoi doc nham.
        roomId: values.presenceTrackingEnabled ? values.roomId : null,
      }),
      {
        onSuccess: (session) => {
          message.success(L.successTitle);
          navigate(`/lecturer/session/${session.id}/recognition`);
        },
      },
    );
  });

  /**
   * Mot dich den duy nhat cho ca duong dan tren dau va nut Huy duoi form.
   * KHONG dung `navigate(-1)`: nguoi dung go thang dia chi nay thi lui mot buoc
   * la roi han khoi ung dung.
   */
  const noiQuayVe = classIdTuDuongDan ? `/lecturer/classes/${classIdTuDuongDan}` : '/lecturer';

  const quayLai = (
    <Button
      type="link"
      size="small"
      style={{ paddingInline: 0 }}
      onClick={() => navigate(noiQuayVe)}
    >
      <LeftOutlined /> {classIdTuDuongDan ? L.backToClass : L.backToList}
    </Button>
  );

  const header = <PageHeader title={L.pageTitle} description={L.pageDescription} />;

  // 1/4 — LOI tai danh sach lop.
  if (isError) {
    return (
      <>
        {header}
        <ErrorState
          title={L.errorTitle}
          description={L.errorDescription}
          onRetry={() => void refetch()}
        />
      </>
    );
  }

  // 3/4 — DANG TAI.
  if (isPending) {
    return (
      <>
        {header}
        <Card loading style={{ maxWidth: CARD_WIDTH }} />
      </>
    );
  }

  // 2/4 — RONG: chua duoc phan cong lop nao thi khong co gi de mo buoi.
  if (cacLop.length === 0) {
    return (
      <>
        {header}
        <Flex vertical align="center" gap={SPACE.sm} style={{ paddingBlock: SPACE.xxl }}>
          <EmptyState description={L.noClassTitle} />
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.sm }}>
            {L.noClassDesc}
          </Typography.Text>
        </Flex>
      </>
    );
  }

  /**
   * BR-02 do MAY CHU quyet dinh (409). O day chi hien loi may chu tra ve, khong
   * tu suy ra tu danh sach lop: `studentCount` khong cho biet lop co buoi dang
   * mo hay khong, va kiem o FE cung khong ngan duoc tab thu hai.
   */
  const loiChung = moBuoi.error && Object.keys(apiFieldErrors(moBuoi.error)).length === 0;

  return (
    <>
      {quayLai}
      {header}

      <Card style={{ maxWidth: CARD_WIDTH }}>
        {loiChung ? (
          <Alert
            type="error"
            showIcon
            message={L.submitErrorTitle}
            description={apiErrorMessage(moBuoi.error)}
            style={{ marginBottom: SPACE.base }}
          />
        ) : null}

        <Form layout="vertical" onFinish={submit}>
          <Controller
            control={control}
            name="classSectionId"
            render={({ field, fieldState }) => (
              <Form.Item
                label={L.classSection}
                required
                validateStatus={fieldState.error ? 'error' : undefined}
                help={fieldState.error?.message}
              >
                {/*
                  Danh sach lop cua mot GV chi vai muc nen khong bat o tim kiem:
                  o tim kiem tren mot danh sach 2 dong la them mot buoc go phim
                  ma khong rut ngan duoc gi.
                */}
                <Select
                  value={field.value || undefined}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  placeholder={L.classSectionPlaceholder}
                  options={cacLop.map((c) => ({
                    value: c.id,
                    label: `${c.code} · ${c.name}`,
                  }))}
                />
              </Form.Item>
            )}
          />

          <Controller
            control={control}
            name="periods"
            render={({ field, fieldState }) => (
              <Form.Item
                label={L.periods}
                required
                validateStatus={fieldState.error ? 'error' : undefined}
                help={fieldState.error?.message}
                extra={L.periodsHint}
              >
                <InputNumber {...field} min={3} max={5} style={{ width: '100%' }} />
              </Form.Item>
            )}
          />

          <Controller
            control={control}
            name="presenceTrackingEnabled"
            render={({ field }) => (
              <Form.Item label={L.presenceTracking} extra={L.presenceTrackingHint}>
                <Switch checked={field.value === true} onChange={field.onChange} />
              </Form.Item>
            )}
          />

          {/*
            Phong chi hoi khi da bat theo doi ra/vao. Hien san mot o luon trong
            trong da so truong hop la bat nguoi dung doc mot cau hoi khong lien
            quan toi viec ho dang lam.
          */}
          {batRaVao ? (
            <Controller
              control={control}
              name="roomId"
              render={({ field, fieldState }) => (
                <Form.Item
                  label={L.roomId}
                  required
                  validateStatus={fieldState.error ? 'error' : undefined}
                  help={fieldState.error?.message}
                  extra={L.roomIdHint}
                >
                  {/*
                    O CHON thay o go (Phu luc A.15). Phong chua ve vach ao hien nhung
                    bi KHOA kem chu giai thich — may chu van chan 422 neu co ai gui len.
                  */}
                  <Select
                    value={field.value ?? undefined}
                    onChange={(v: string) => field.onChange(v)}
                    onBlur={field.onBlur}
                    placeholder={L.roomIdPlaceholder}
                    loading={phong.isPending}
                    status={phong.isError ? 'error' : undefined}
                    notFoundContent={phong.isError ? L.roomsError : undefined}
                    options={(phong.data ?? []).map((r) => ({
                      value: r.roomId,
                      disabled: !r.hasCameraConfig,
                      label: r.hasCameraConfig ? r.name : `${r.name} — ${L.roomNotConfigured}`,
                    }))}
                  />
                </Form.Item>
              )}
            />
          ) : null}

          <Flex gap={SPACE.sm} justify="flex-end">
            <Button onClick={() => navigate(noiQuayVe)}>{L.cancel}</Button>
            <Button type="primary" htmlType="submit" loading={moBuoi.isPending}>
              {L.submit}
            </Button>
          </Flex>
        </Form>
      </Card>
    </>
  );
}
