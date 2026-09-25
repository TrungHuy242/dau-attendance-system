import { useState } from 'react';
import { Form, Radio, TimePicker, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { ReasonModal } from '@/shared/components/ReasonModal';
import { PRESENCE_EVENT_TYPE_LABEL, type PresenceEventType } from '@/shared/constants/presence';
import type { PatchPresenceEventRequest, PresenceEvent } from '@/shared/schemas';
import { PRESENCE_LABEL as L } from '../../constants/labels';

interface Props {
  event: PresenceEvent;
  submitting: boolean;
  onSubmit: (body: PatchPresenceEventRequest) => void;
  onCancel: () => void;
}

/**
 * Hieu chinh mot su kien ra/vao — UC-23, BR-28. ReasonModal: ly do bat buoc. Doi
 * loai (Vao/Ra) va/hoac gio trong ngay cua buoi; chi gui truong da doi. May chu kiem
 * moc gio nam trong buoi va tinh lai timeline (Phu luc A.17).
 */
export function EditEventModal({ event, submitting, onSubmit, onCancel }: Props) {
  const [loai, setLoai] = useState<PresenceEventType>(event.eventType);
  const [gio, setGio] = useState<Dayjs>(dayjs(event.occurredAt));
  const doiLoai = loai !== event.eventType;
  const doiGio = !gio.isSame(dayjs(event.occurredAt), 'second');

  return (
    <ReasonModal
      open
      title={`${L.editTitle} · ${event.fullName ?? L.unknownStudent}`}
      hint={L.editHint}
      okText={L.editOk}
      okDisabled={!doiLoai && !doiGio}
      confirmLoading={submitting}
      onCancel={onCancel}
      onSubmit={({ reason }) =>
        onSubmit({
          ...(doiLoai ? { eventType: loai } : {}),
          ...(doiGio ? { occurredAt: gio.toISOString() } : {}),
          reason,
        })
      }
      extra={
        <>
          <Form.Item label={L.type}>
            <Radio.Group
              value={loai}
              optionType="button"
              onChange={(e) => setLoai(e.target.value as PresenceEventType)}
              options={(Object.keys(PRESENCE_EVENT_TYPE_LABEL) as PresenceEventType[]).map((k) => ({
                value: k,
                label: PRESENCE_EVENT_TYPE_LABEL[k],
              }))}
            />
          </Form.Item>
          <Form.Item label={L.time}>
            <TimePicker
              value={gio}
              format="HH:mm:ss"
              allowClear={false}
              // Giu nguyen NGAY cua su kien, chi doi gio — buoi hoc nam trong mot ngay.
              onChange={(v) => {
                if (v) setGio(dayjs(event.occurredAt).hour(v.hour()).minute(v.minute()).second(v.second()));
              }}
            />
          </Form.Item>
          {!doiLoai && !doiGio ? (
            <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
              {L.editNoChange}
            </Typography.Paragraph>
          ) : null}
        </>
      }
    />
  );
}
