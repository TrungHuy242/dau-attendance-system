import { adminHandlers } from './admin';
import { authHandlers } from './auth';
import { organizerHandlers } from './organizer';
import { faceSelfHandlers } from './faceSelf';
import { participantHandlers } from './participant';
import { publicHandlers } from './public';
import { recognizeHandlers } from './recognize';
import { reportHandlers } from './reports';

/**
 * Thu tu quan trong: MSW chon handler KHOP DAU TIEN.
 * `reports` dung truoc de `/reports/events/:id/export` khong bi pattern rong hon nuot.
 * `participant` dung truoc `organizer`: `/events/:id/registrations/me` phai khop truoc.
 */
export const handlers = [
  ...authHandlers,
  ...publicHandlers,
  ...reportHandlers,
  ...recognizeHandlers,
  ...faceSelfHandlers,
  ...participantHandlers,
  ...organizerHandlers,
  ...adminHandlers,
];
