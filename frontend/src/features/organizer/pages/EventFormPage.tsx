/*
 * Hallmark · design-system: src/shared/theme/design.md · theme: Cobalt
 * genre: modern-minimal · surface: hairline, khong do bong
 *
 * MH-21 — Tao / sua su kien. Tao: POST /events (ban nhap). Sua: PATCH /events/:id; sau khi
 * cong bo, doi thoi gian hoac dia diem thi may chu doi ly do (BR-33) — trang mo hop ly do
 * roi gui lai. Su kien da ket thuc thi khoa form.
 */
import { useEffect, useState } from 'react';
import { Alert, App, Button, Card, Flex, Form, Skeleton } from 'antd';
import { LeftOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate, useParams } from 'react-router-dom';
import { apiErrorMessage, apiFieldErrors } from '@/shared/api/axiosClient';
import { ErrorState } from '@/shared/components/ErrorState';
import { PageHeader } from '@/shared/components/PageHeader';
import { ReasonModal } from '@/shared/components/ReasonModal';
import { EVENT_AUDIENCE, EVENT_STATUS, EVENT_VENUE_TYPE } from '@/shared/constants/events';
import { eventFormSchema, type Event, type EventForm } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import { EventFormFields, SO_NGUOI_CHUA_CHON } from '../components/eventForm/EventFormFields';
import { EVENT_FORM_LABEL as L } from '../constants/labels';
import { useEvent, useSaveEvent } from '../hooks/useEvents';
import { MinPresenceField } from '../components/eventForm/MinPresenceField';
import { RegistrationFormBuilder } from '../components/eventForm/RegistrationFormBuilder';

const CARD_WIDTH = 720;

/**
 * Mac dinh cho su kien moi: 8:00 sang mai, 3 tieng, han dang ky toi luc bat dau. So nguoi de TRONG
 * (khong tick san "Khong gioi han") — nguoi tao phai chon, khong thi de sot.
 */
function macDinh(): EventForm {
  const bd = dayjs().add(1, 'day').hour(8).minute(0).second(0).millisecond(0);
  return {
    name: '',
    description: '',
    startsAt: bd.format(),
    endsAt: bd.add(3, 'hour').format(),
    venueName: '',
    venueType: EVENT_VENUE_TYPE.INDOOR,
    capacity: SO_NGUOI_CHUA_CHON,
    registrationDeadline: bd.format(),
    audience: EVENT_AUDIENCE.PUBLIC,
    hasGifts: false,
    giftQuantity: null,
    minPresencePercent: null,
    registrationForm: null,
  };
}

const tuSuKien = (e: Event): EventForm => ({
  name: e.name,
  description: e.description,
  startsAt: dayjs(e.startsAt).format(),
  endsAt: dayjs(e.endsAt).format(),
  venueName: e.venueName,
  venueType: e.venueType,
  capacity: e.capacity,
  registrationDeadline: dayjs(e.registrationDeadline).format(),
  audience: e.audience,
  hasGifts: e.hasGifts ?? false,
  giftQuantity: e.giftQuantity ?? null,
  minPresencePercent: e.minPresencePercent ?? null,
  registrationForm: e.registrationForm ?? null,
});

function FormSuKien({ event }: { event: Event | null }) {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const luu = useSaveEvent(event?.id ?? null);
  const [choLyDo, setChoLyDo] = useState<EventForm | null>(null);
  const daKetThuc = event?.status === EVENT_STATUS.ENDED;
  // BR-81: da co nguoi dang ky thi cau hoi cu chi an duoc, khong xoa / doi kieu (may chu cung chan).
  const cauDaKhoa = new Set(event && event.registeredCount > 0 ? (event.registrationForm?.questions.map((q) => q.id) ?? []) : []);

  const { control, handleSubmit, setError, setValue } = useForm<EventForm>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: event ? tuSuKien(event) : macDinh(),
  });

  // Loi theo truong tu may chu (vd. so cho thap hon so da dang ky -> 409) gan dung o. PATCH boc du lieu trong
  // `values` nen loi kiem du lieu cua may chu co khoa "values.capacity" — bo tien to de gan dung o.
  useEffect(() => {
    if (!luu.error) return;
    for (const [khoa, loi] of Object.entries(apiFieldErrors(luu.error))) {
      const ten = khoa.replace(/^values\./, '');
      if (ten !== 'reason' && loi) setError(ten as keyof EventForm, { type: 'server', message: loi });
    }
  }, [luu.error, setError]);

  const gui = (values: EventForm, reason?: string) =>
    luu.mutate(
      { values, reason },
      {
        onSuccess: (e) => {
          setChoLyDo(null);
          message.success(event ? L.saved : L.created);
          navigate(`/organizer/events/${e.id}`);
        },
        onError: (err) => {
          // BR-33 — may chu doi ly do: hoi roi gui lai, khong bat nguoi dung bam Luu lan nua.
          if (apiFieldErrors(err).reason && !reason) setChoLyDo(values);
        },
      },
    );

  const loiChung = luu.error && !choLyDo && Object.keys(apiFieldErrors(luu.error)).length === 0;
  const quayVe = event ? `/organizer/events/${event.id}` : '/organizer';

  return (
    <Card style={{ maxWidth: CARD_WIDTH }}>
      {daKetThuc ? <Alert type="info" showIcon message={L.endedTitle} description={L.endedDesc} style={{ marginBottom: SPACE.base }} /> : null}
      {loiChung ? (
        <Alert type="error" showIcon message={L.saveFailTitle} description={apiErrorMessage(luu.error)} style={{ marginBottom: SPACE.base }} />
      ) : null}
      <Form layout="vertical" onFinish={handleSubmit((v) => gui(v))}>
        <EventFormFields control={control} disabled={daKetThuc} khoaBatDau={event?.checkinSession != null} setValue={setValue} />
        <MinPresenceField control={control} disabled={daKetThuc} />
        <RegistrationFormBuilder control={control} disabled={daKetThuc} lockedIds={cauDaKhoa} />
        <Flex gap={SPACE.sm} justify="flex-end">
          <Button onClick={() => navigate(quayVe)}>{L.cancel}</Button>
          <Button type="primary" htmlType="submit" loading={luu.isPending && !choLyDo} disabled={daKetThuc}>
            {event ? L.save : L.create}
          </Button>
        </Flex>
      </Form>

      <ReasonModal
        open={choLyDo !== null}
        title={L.reasonTitle}
        okText={L.reasonOk}
        confirmLoading={luu.isPending}
        onCancel={() => setChoLyDo(null)}
        onSubmit={({ reason }) => {
          if (choLyDo) gui(choLyDo, reason);
        }}
      />
    </Card>
  );
}

export function EventFormPage() {
  const { eventId = '' } = useParams();
  const navigate = useNavigate();
  const laSua = eventId !== '';
  const suKien = useEvent(eventId);

  const quayLai = (
    <Button type="link" size="small" style={{ paddingInline: 0 }} onClick={() => navigate(laSua ? `/organizer/events/${eventId}` : '/organizer')}>
      <LeftOutlined /> {laSua ? L.backToDetail : L.back}
    </Button>
  );

  if (!laSua) {
    return (
      <>
        {quayLai}
        <PageHeader title={L.createTitle} />
        <FormSuKien event={null} />
      </>
    );
  }
  if (suKien.isError) {
    return (
      <>
        {quayLai}
        <ErrorState title={L.errorTitle} description={apiErrorMessage(suKien.error, L.errorDescription)} onRetry={() => void suKien.refetch()} />
      </>
    );
  }
  if (suKien.isPending) {
    return (
      <>
        {quayLai}
        <Card style={{ maxWidth: CARD_WIDTH }}>
          <Skeleton active paragraph={{ rows: 8 }} />
        </Card>
      </>
    );
  }
  return (
    <>
      {quayLai}
      <PageHeader title={L.editTitle(suKien.data.code)} />
      <FormSuKien key={suKien.data.id} event={suKien.data} />
    </>
  );
}
