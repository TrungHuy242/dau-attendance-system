import { adminHandlers } from './admin';
import { authHandlers } from './auth';
import { organizerHandlers } from './organizer';
import { participantHandlers } from './participant';
import { recognizeHandlers } from './recognize';
import { reportHandlers } from './reports';

/**
 * Thu tu quan trong: MSW chon handler KHOP DAU TIEN.
 * `reports` dung truoc de `/reports/events/:id/export` khong bi pattern rong hon nuot.
 * `participant` dung truoc `organizer`: `/events/:id/registrations/me` phai khop truoc.
 */
export const handlers = [
  ...authHandlers,
  ...reportHandlers,
  ...recognizeHandlers,
  ...participantHandlers,
  ...organizerHandlers,
  ...adminHandlers,
];
