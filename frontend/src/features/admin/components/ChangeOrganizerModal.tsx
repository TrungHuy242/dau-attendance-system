import { useState } from 'react';
import { Form, Select, Typography } from 'antd';
import { apiErrorMessage } from '@/shared/api/axiosClient';
import { ReasonModal } from '@/shared/components/ReasonModal';
import type { Event } from '@/shared/schemas';
import { EVENT_ADMIN_LABEL as L } from '../constants/labels';
import { useChangeOrganizer, useOrganizers } from '../hooks/useAdminEvents';

interface Props {
  event: Event | null;
  onDone: () => void;
  onCancel: () => void;
}

/**
 * Doi nguoi quan ly su kien (BR-05) — bat buoc ly do. Chi liet ke nguoi quan ly dang hoat
 * dong, tru nguoi hien tai. May chu van kiem lai: khoa, sai vai tro, phien dang mo.
 */
export function ChangeOrganizerModal({ event, onDone, onCancel }: Props) {
  const ds = useOrganizers(event !== null);
  const doi = useChangeOrganizer();
  const [chon, setChon] = useState<string | null>(null);

  const luaChon = (ds.data ?? [])
    .filter((u) => u.isActive && u.id !== event?.organizerId)
    .map((u) => ({ value: u.id, label: `${u.fullName} · ${u.email}` }));

  const dong = () => {
    setChon(null);
    doi.reset();
    onCancel();
  };

  return (
    <ReasonModal
      open={event !== null}
      title={event ? L.changeTitle(event.code) : ''}
      okText={L.changeOrganizer}
      okDisabled={chon === null}
      confirmLoading={doi.isPending}
      onCancel={dong}
      extra={
        <>
          <Form.Item htmlFor="doiql-organizer" label={L.newOrganizer} required extra={event ? L.currentOrganizer(event.organizerName) : undefined}>
            <Select
              id="doiql-organizer"
              showSearch
              optionFilterProp="label"
              value={chon ?? undefined}
              placeholder={L.newOrganizerPlaceholder}
              loading={ds.isPending}
              options={luaChon}
              onChange={(v: string) => setChon(v)}
            />
          </Form.Item>
          {doi.error ? <Typography.Text type="danger">{apiErrorMessage(doi.error)}</Typography.Text> : null}
        </>
      }
      onSubmit={({ reason }) => {
        if (!event || !chon) return;
        doi.mutate(
          { eventId: event.id, organizerId: chon, reason },
          {
            onSuccess: () => {
              setChon(null);
              onDone();
            },
          },
        );
      }}
    />
  );
}
