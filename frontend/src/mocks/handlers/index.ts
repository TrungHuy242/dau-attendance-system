import { adminHandlers } from './admin';
import { authHandlers } from './auth';
import { organizerHandlers } from './organizer';
import { faceSelfHandlers } from './faceSelf';
import { participantHandlers } from './participant';
import { publicHandlers } from './public';
import { recognizeHandlers } from './recognize';
import { guestRegistrationHandlers } from './guestRegistration';
import { reportHandlers } from './reports';
import { verificationHandlers } from './verification';
import { eventMemberHandlers } from './eventMembers';
import { invitationHandlers } from './invitations';
import { giftHandlers } from './gifts';
import { raVaoHandlers } from './raVao';
import { suaLuotHandlers } from './suaLuot';
import { tramHandlers } from './tram';
import { xemTrucTiepHandlers } from './xemTrucTiep';
import { baoCaoRaVaoHandlers } from './baoCaoRaVao';

/**
 * Thu tu quan trong: MSW chon handler KHOP DAU TIEN.
 * `reports` dung truoc de `/reports/events/:id/export` khong bi pattern rong hon nuot.
 * `participant` dung truoc `organizer`: `/events/:id/registrations/me` phai khop truoc.
 */
export const handlers = [
  ...authHandlers,
  ...publicHandlers,
  ...guestRegistrationHandlers,
  ...baoCaoRaVaoHandlers,
  ...reportHandlers,
  ...recognizeHandlers,
  ...raVaoHandlers,
  ...suaLuotHandlers,
  ...tramHandlers,
  ...xemTrucTiepHandlers,
  ...verificationHandlers,
  ...faceSelfHandlers,
  ...participantHandlers,
  ...eventMemberHandlers,
  ...invitationHandlers,
  ...giftHandlers,
  ...organizerHandlers,
  ...adminHandlers,
];
