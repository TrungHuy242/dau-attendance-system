/*
 * The Tong quan cua MH-22. Gom thong tin su kien, phien check-in,
 * link dang ky va bang danh sach dang ky.
 */
import { Flex } from 'antd';
import { EVENT_STATUS } from '@/shared/constants/events';
import type { Event } from '@/shared/schemas';
import { SPACE } from '@/shared/theme/tokens';
import type { EventPermissions } from '@/shared/utils/eventAccess';
import { CheckinActions } from './CheckinActions';
import { EventInfoCard } from './EventInfoCard';
import { RegistrationLinkCard } from './RegistrationLinkCard';
import { RegistrationTable } from './RegistrationTable';

export function OverviewTab({
  event,
  permissions,
}: {
  event: Event;
  permissions: EventPermissions;
}) {
  return (
    <Flex vertical gap={SPACE.base}>
      <EventInfoCard event={event} />
      <CheckinActions event={event} permissions={permissions} />
      <RegistrationLinkCard event={event} />
      <RegistrationTable eventId={event.id} isDraft={event.status === EVENT_STATUS.DRAFT} permissions={permissions} />
    </Flex>
  );
}

