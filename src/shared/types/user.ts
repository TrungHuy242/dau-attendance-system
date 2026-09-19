import type { Role } from '@/shared/constants/roles';

export interface CurrentUser {
  id: string;
  fullName: string;
  role: Role;
  /** Chỉ có với STUDENT */
  studentCode?: string;
}
