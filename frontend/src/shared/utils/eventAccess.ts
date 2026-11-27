/**
 * Quyết định hiển thị các nút thao tác trên giao diện theo tư cách (myAccess) của người đang xem.
 *
 * QUY TẮC BẢO MẬT (CLAUDE.md mục 6):
 * Ẩn nút trên UI chỉ để giao diện gọn gàng và tránh bấm nhầm; máy chủ mới là nơi chặn và bảo vệ dữ liệu.
 * Không bao giờ dựa vào frontend để phân quyền.
 *
 * Bảng quyền: docs/08 mục 4.
 */

import { EVENT_ACCESS, type EventAccess } from '@/shared/constants/events';

export interface EventPermissions {
  /** Sửa sự kiện (chỉ Trưởng ban) */
  canEditEvent: boolean;
  /** Công bố sự kiện (chỉ Trưởng ban) */
  canPublishEvent: boolean;
  /** Xóa bản nháp sự kiện (chỉ Trưởng ban) */
  canDeleteDraft: boolean;
  /** Thêm, bớt, đổi nhóm thành viên ban tổ chức (chỉ Trưởng ban) */
  canManageMembers: boolean;
  /** Mở phiên check-in (Trưởng ban, Nhóm Check-in) */
  canOpenSession: boolean;
  /** Đóng phiên check-in (Trưởng ban, Nhóm Check-in) */
  canCloseSession: boolean;
  /** Mở/đóng phiên, vào màn hình check-in, check-in thủ công (Trưởng ban, Nhóm Check-in) */
  canManageCheckin: boolean;
  /** Check-in thủ công (Trưởng ban, Nhóm Check-in) */
  canManualCheckin: boolean;
  /** Xác nhận đúng / không đúng người tại sự kiện (Trưởng ban, Nhóm Check-in) */
  canVerifyIdentity: boolean;
  /** Xác nhận phiên check-in (chỉ Trưởng ban) */
  canConfirmSession: boolean;
  /** Sửa kết quả sau khi xác nhận phiên (chỉ Trưởng ban) */
  canEditAttendance: boolean;
  /** Bat / tat chong gia mao tung cua o man check-in (docs/09 BR-74) — chi Truong ban. */
  canSetLiveness: boolean;
  /** Xem danh sách đăng ký có kèm cột email (Trưởng ban, Nhóm Mời khách) */
  canViewRegistrationsWithEmail: boolean;
  /** Quản lý khách mời: thêm, sửa, xóa, nhập CSV (Trưởng ban, Nhóm Mời khách) */
  canManageInvitations: boolean;
  /** Quản lý quà: đánh dấu, bỏ đánh dấu phát quà (Trưởng ban, Nhóm Mời khách) */
  canManageGifts: boolean;
  /** Xuất báo cáo có cột email (Trưởng ban, Nhóm Mời khách) */
  canExportWithEmail: boolean;
  /** Xuất danh sách liên hệ (Trưởng ban, Nhóm Mời khách) */
  canExportContacts: boolean;
  /** Gỡ đồng ý nhận email liên hệ (Trưởng ban, Nhóm Mời khách) */
  canWithdrawContactConsent: boolean;
}

const ALL_FALSE_PERMISSIONS: EventPermissions = {
  canEditEvent: false,
  canPublishEvent: false,
  canDeleteDraft: false,
  canManageMembers: false,
  canOpenSession: false,
  canCloseSession: false,
  canManageCheckin: false,
  canManualCheckin: false,
  canVerifyIdentity: false,
  canConfirmSession: false,
  canEditAttendance: false,
  canSetLiveness: false,
  canViewRegistrationsWithEmail: false,
  canManageInvitations: false,
  canManageGifts: false,
  canExportWithEmail: false,
  canExportContacts: false,
  canWithdrawContactConsent: false,
};

/**
 * Hàm thuần tính toán quyền hạn hiển thị theo `myAccess`.
 * @param myAccess Tư cách của người dùng hiện tại đối với sự kiện ('LEAD' | 'OPERATIONS' | 'GUESTS' | null)
 */
export function getEventPermissions(myAccess: EventAccess | null): EventPermissions {
  if (!myAccess) {
    return ALL_FALSE_PERMISSIONS;
  }

  const isLead = myAccess === EVENT_ACCESS.LEAD;
  const isOps = myAccess === EVENT_ACCESS.OPERATIONS;
  const isGuests = myAccess === EVENT_ACCESS.GUESTS;

  return {
    canEditEvent: isLead,
    canPublishEvent: isLead,
    canDeleteDraft: isLead,
    canManageMembers: isLead,
    canOpenSession: isLead || isOps,
    canCloseSession: isLead || isOps,
    canManageCheckin: isLead || isOps,
    canManualCheckin: isLead || isOps,
    canVerifyIdentity: isLead || isOps,
    canConfirmSession: isLead,
    canEditAttendance: isLead,
    canSetLiveness: isLead,
    canViewRegistrationsWithEmail: isLead || isGuests,
    canManageInvitations: isLead || isGuests,
    canManageGifts: isLead || isGuests,
    canExportWithEmail: isLead || isGuests,
    canExportContacts: isLead || isGuests,
    canWithdrawContactConsent: isLead || isGuests,
  };
}
