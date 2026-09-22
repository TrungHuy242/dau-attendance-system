/** Chuoi tieng Viet cua khoi Quan tri. Khong lam da ngon ngu (CLAUDE.md muc 4). */

export const CLASS_SECTION_ADMIN_LABEL = {
  pageTitle: 'Lớp học phần',
  pageDescription: 'Danh sách lớp học phần của toàn trường',

  code: 'Mã lớp',
  name: 'Tên học phần',
  credits: 'Tín chỉ',
  studentCount: 'Sĩ số',
  totalPeriods: 'Tổng tiết',
  threshold: 'Ngưỡng vắng',
  lecturer: 'Giảng viên',

  create: 'Thêm lớp học phần',
  edit: 'Sửa',
  searchPlaceholder: 'Tìm theo mã lớp, tên học phần hoặc giảng viên',

  noLecturer: 'Chưa phân công',
  noStudent: 'Chưa có sinh viên',

  modalCreateTitle: 'Thêm lớp học phần',
  modalEditTitle: 'Sửa lớp học phần',

  /**
   * BR-09 mang nhan [XM] — chua doi chieu quy che dao tao cua truong.
   * Cau nay phai o ngay canh o nhap de nguoi dat nguong biet minh dang dat mot
   * con so CHUA duoc van ban nao chot, khong phai mot quy dinh da co hieu luc.
   */
  thresholdHint: 'Tham số chờ đối chiếu quy chế đào tạo',
  thresholdExtra: 'Chỉ quản trị viên sửa được. Tính trên tổng số tiết của học phần.',

  editThreshold: 'Ngưỡng vắng',
  save: 'Lưu',
  thresholdModalTitle: 'Đổi ngưỡng vắng',
  /**
   * Noi ro HAU QUA chu khong chi noi "bat buoc nhap ly do". Nguoi doc can hieu
   * vi sao thao tac nay khac voi sua ten lop.
   */
  thresholdModalHint:
    'Ngưỡng vắng tính trên tổng số tiết vắng đã tích lũy. Đổi ngưỡng giữa học kỳ sẽ thay đổi ngược cảnh báo của mọi buổi đã qua, nên thao tác này bắt buộc nhập lý do và được ghi vào Audit Log.',
  thresholdUnchanged: 'Ngưỡng chưa thay đổi so với giá trị hiện tại.',
  thresholdReadonlyNote: 'Đổi ngưỡng vắng là thao tác riêng, bắt buộc lý do — dùng nút "Ngưỡng vắng" ở dòng tương ứng.',
  thresholdSuccess: 'Đã đổi ngưỡng vắng',

  createSuccess: 'Đã thêm lớp học phần',
  updateSuccess: 'Đã cập nhật lớp học phần',

  errorTitle: 'Không tải được danh sách lớp học phần',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
  empty: 'Chưa có lớp học phần nào trong hệ thống.',
  emptySearch: 'Không tìm thấy lớp học phần nào khớp với từ khóa.',
} as const;

export const ASSIGNMENT_LABEL = {
  pageTitle: 'Phân công giảng viên',
  pageDescription: 'Gán giảng viên phụ trách cho từng lớp học phần',

  assign: 'Phân công',
  reassign: 'Đổi giảng viên',
  unassign: 'Gỡ phân công',

  modalAssignTitle: 'Phân công giảng viên',
  modalUnassignTitle: 'Gỡ phân công giảng viên',

  lecturerLabel: 'Giảng viên',

  /** RBAC danh 📝 cho thao tac nay — ly do la bat buoc, khong phai tuy chon. */
  assignHint:
    'Thao tác này được ghi vào Audit Log. Ghi rõ lý do để người khác đọc lại hiểu được vì sao lớp đổi giảng viên.',
  unassignHint:
    'Gỡ phân công khiến giảng viên không còn mở được buổi điểm danh cho lớp này. Thao tác được ghi vào Audit Log.',

  assignSuccess: 'Đã cập nhật phân công',
  noLecturerAvailable: 'Chưa có tài khoản giảng viên nào trong hệ thống.',

  errorTitle: 'Không tải được danh sách lớp học phần',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
  empty: 'Chưa có lớp học phần nào để phân công.',
} as const;
