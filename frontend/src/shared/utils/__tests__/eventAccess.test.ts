import { describe, expect, it } from 'vitest';
import { EVENT_ACCESS } from '@/shared/constants/events';
import { getEventPermissions } from '../eventAccess';

describe('getEventPermissions — quyết định cờ hiển thị theo myAccess (docs/08 mục 4)', () => {
  it('myAccess = null: mọi cờ đều false', () => {
    const perms = getEventPermissions(null);
    expect(perms.canEditEvent).toBe(false);
    expect(perms.canPublishEvent).toBe(false);
    expect(perms.canDeleteDraft).toBe(false);
    expect(perms.canManageMembers).toBe(false);
    expect(perms.canOpenSession).toBe(false);
    expect(perms.canCloseSession).toBe(false);
    expect(perms.canManageCheckin).toBe(false);
    expect(perms.canManualCheckin).toBe(false);
    expect(perms.canVerifyIdentity).toBe(false);
    expect(perms.canConfirmSession).toBe(false);
    expect(perms.canEditAttendance).toBe(false);
    expect(perms.canSetLiveness).toBe(false);
    expect(perms.canViewRegistrationsWithEmail).toBe(false);
    expect(perms.canManageInvitations).toBe(false);
    expect(perms.canManageGifts).toBe(false);
    expect(perms.canExportWithEmail).toBe(false);
    expect(perms.canExportContacts).toBe(false);
    expect(perms.canWithdrawContactConsent).toBe(false);
  });

  it('myAccess = LEAD (Trưởng ban): mọi cờ đều true', () => {
    const perms = getEventPermissions(EVENT_ACCESS.LEAD);
    expect(perms.canEditEvent).toBe(true);
    expect(perms.canPublishEvent).toBe(true);
    expect(perms.canDeleteDraft).toBe(true);
    expect(perms.canManageMembers).toBe(true);
    expect(perms.canOpenSession).toBe(true);
    expect(perms.canCloseSession).toBe(true);
    expect(perms.canManageCheckin).toBe(true);
    expect(perms.canManualCheckin).toBe(true);
    expect(perms.canVerifyIdentity).toBe(true);
    expect(perms.canConfirmSession).toBe(true);
    expect(perms.canEditAttendance).toBe(true);
    expect(perms.canSetLiveness).toBe(true);
    expect(perms.canViewRegistrationsWithEmail).toBe(true);
    expect(perms.canManageInvitations).toBe(true);
    expect(perms.canManageGifts).toBe(true);
    expect(perms.canExportWithEmail).toBe(true);
    expect(perms.canExportContacts).toBe(true);
    expect(perms.canWithdrawContactConsent).toBe(true);
  });

  it('myAccess = OPERATIONS (Nhóm Check-in): chỉ các cờ vận hành check-in là true, không sửa/công bố/xác nhận/quà/email', () => {
    const perms = getEventPermissions(EVENT_ACCESS.OPERATIONS);
    // Nhóm check-in / vận hành
    expect(perms.canOpenSession).toBe(true);
    expect(perms.canCloseSession).toBe(true);
    expect(perms.canManageCheckin).toBe(true);
    expect(perms.canManualCheckin).toBe(true);
    expect(perms.canVerifyIdentity).toBe(true);

    // Không có quyền quản lý sự kiện, xác nhận, quà, khách mời, email
    expect(perms.canEditEvent).toBe(false);
    expect(perms.canPublishEvent).toBe(false);
    expect(perms.canDeleteDraft).toBe(false);
    expect(perms.canManageMembers).toBe(false);
    expect(perms.canConfirmSession).toBe(false);
    expect(perms.canEditAttendance).toBe(false);
    expect(perms.canSetLiveness).toBe(false);
    expect(perms.canViewRegistrationsWithEmail).toBe(false);
    expect(perms.canManageInvitations).toBe(false);
    expect(perms.canManageGifts).toBe(false);
    expect(perms.canExportWithEmail).toBe(false);
    expect(perms.canExportContacts).toBe(false);
    expect(perms.canWithdrawContactConsent).toBe(false);
  });

  it('myAccess = GUESTS (Nhóm Mời khách): có quyền khách mời, quà, xuất có email, không check-in hay sửa sự kiện', () => {
    const perms = getEventPermissions(EVENT_ACCESS.GUESTS);
    // Nhóm mời khách / quà / liên hệ
    expect(perms.canViewRegistrationsWithEmail).toBe(true);
    expect(perms.canManageInvitations).toBe(true);
    expect(perms.canManageGifts).toBe(true);
    expect(perms.canExportWithEmail).toBe(true);
    expect(perms.canExportContacts).toBe(true);
    expect(perms.canWithdrawContactConsent).toBe(true);

    // Không có quyền sửa sự kiện, thành viên, check-in, xác nhận
    expect(perms.canEditEvent).toBe(false);
    expect(perms.canPublishEvent).toBe(false);
    expect(perms.canDeleteDraft).toBe(false);
    expect(perms.canManageMembers).toBe(false);
    expect(perms.canOpenSession).toBe(false);
    expect(perms.canCloseSession).toBe(false);
    expect(perms.canManageCheckin).toBe(false);
    expect(perms.canManualCheckin).toBe(false);
    expect(perms.canVerifyIdentity).toBe(false);
    expect(perms.canConfirmSession).toBe(false);
    expect(perms.canEditAttendance).toBe(false);
    expect(perms.canSetLiveness).toBe(false);
  });
});
