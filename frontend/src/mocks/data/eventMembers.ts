import { EVENT_TEAM } from '@/shared/constants/events';
import type { EventMemberRecord } from './types';
import { ORGANIZER_GUESTS_ID, ORGANIZER_MAIN_ID, ORGANIZER_OPS_ID } from './users';

export const eventMemberSeeds: EventMemberRecord[] = [
  {
    id: 'em-01',
    eventId: 'ev-01',
    userId: ORGANIZER_OPS_ID,
    team: EVENT_TEAM.OPERATIONS,
    addedById: ORGANIZER_MAIN_ID,
    addedAt: '2026-10-01T09:00:00+07:00',
  },
  {
    id: 'em-02',
    eventId: 'ev-01',
    userId: ORGANIZER_GUESTS_ID,
    team: EVENT_TEAM.GUESTS,
    addedById: ORGANIZER_MAIN_ID,
    addedAt: '2026-10-01T09:05:00+07:00',
  },
];
