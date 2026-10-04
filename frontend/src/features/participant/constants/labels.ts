/** Chuoi tieng Viet cua khoi Nguoi tham gia. Noi voi nguoi dung, xung "ban". */

/** MH-30 — Trang chinh nguoi tham gia. */
export const HOME_LABEL = {
  greeting: (ten: string) => `Xin chào, ${ten}`,
  description: 'Sự kiện bạn đã đăng ký và hồ sơ khuôn mặt',

  faceTitle: 'Hồ sơ khuôn mặt',
  faceHint: 'Màn hình chỉ hiện trạng thái hồ sơ. Không có ảnh hay dữ liệu sinh trắc.',
  faceNotActive: 'Chưa có hồ sơ khuôn mặt hợp lệ. Tới sự kiện, bạn vẫn được check-in thủ công.',
  /** BR-26 — nguoi gui KHONG thay trung voi ai. */
  facePendingReview: 'Hồ sơ đang chờ quản trị viên xem xét.',
  faceUpdatedAt: 'Cập nhật',
  faceOpen: 'Mở hồ sơ khuôn mặt',

  upcomingTitle: 'Sự kiện sắp tới đã đăng ký',
  upcomingEmpty: 'Bạn chưa đăng ký sự kiện nào sắp diễn ra.',
  findEvents: 'Tìm sự kiện',
  ongoing: 'Đang diễn ra',

  errorTitle: 'Không tải được dữ liệu',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-32 — Lich su tham gia. */
export const HISTORY_LABEL = {
  pageTitle: 'Lịch sử tham gia',
  pageDescription: 'Các sự kiện đã đóng phiên check-in, mới nhất trước',
  date: 'Thời gian',
  event: 'Sự kiện',
  status: 'Trạng thái',
  source: 'Nguồn',
  notRecorded: 'Chưa ghi nhận',
  expandHint: 'Bấm vào dòng để xem chi tiết.',
  empty: 'Chưa có sự kiện nào đã kết thúc.',
} as const;

/** MH-32 (dong mo rong) — Chi tiet ket qua cua minh o mot su kien. */
export const SESSION_DETAIL_LABEL = {
  back: 'Lịch sử tham gia',
  openedAt: 'Mở phiên lúc',
  session: 'Phiên check-in',

  resultTitle: 'Kết quả của bạn',
  status: 'Trạng thái',
  source: 'Nguồn',
  manualReason: 'Nguyên nhân thủ công',
  recordedAt: 'Ghi nhận lúc',
  notRecorded: 'Chưa ghi nhận',
  corrected: 'Kết quả này đã được người quản lý điều chỉnh sau khi xác nhận danh sách.',

  errorTitle: 'Không tải được kết quả',
} as const;

/** MH-31 — Ho so khuon mat cua toi. */
export const FACE_LABEL = {
  pageTitle: 'Hồ sơ khuôn mặt của tôi',
  pageDescription: 'Gửi khuôn mặt một lần để check-in bằng camera ở mọi sự kiện.',
  statusTitle: 'Trạng thái hồ sơ',
  updatedAt: 'Cập nhật',
  noImageNote: 'Hệ thống không cho xem, tải hay xuất ảnh khuôn mặt — kể cả với quản trị viên.',

  needVerifyTitle: 'Cần xác nhận email trước',
  needVerifyDesc: 'Xác nhận email để bảo đảm hồ sơ khuôn mặt thuộc đúng chủ tài khoản.',
  verifyNow: 'Xác nhận email',
  disabledDesc: 'Hồ sơ đang bị quản trị viên vô hiệu hóa nên chưa gửi lại được. Liên hệ quản trị viên của trường.',
  pendingDesc: 'Hồ sơ đang chờ quản trị viên xem xét. Trong lúc chờ, bạn vẫn được check-in thủ công tại sự kiện.',
  activeDesc: 'Hồ sơ hợp lệ — bạn check-in được bằng camera ở các sự kiện đã đăng ký.',
  notEnrolledDesc: 'Chưa có hồ sơ. Tới sự kiện, bạn vẫn được check-in thủ công.',

  start: 'Gửi khuôn mặt',
  restart: 'Gửi lại khuôn mặt',
  delete: 'Xóa dữ liệu khuôn mặt',
  deleteTitle: 'Xóa dữ liệu khuôn mặt của bạn?',
  deleteContent: 'Đặc trưng khuôn mặt bị xóa vĩnh viễn, không khôi phục được. Muốn check-in bằng camera, bạn phải gửi lại từ đầu.',
  deleted: 'Đã xóa dữ liệu khuôn mặt',

  /** BR-23 — o dong y RIENG, KHONG tick san, neu du 5 y. */
  consentTitle: 'Đồng ý sử dụng dữ liệu khuôn mặt',
  consentPurpose: 'Mục đích: chỉ để nhận diện bạn khi check-in tại các sự kiện của trường mà bạn đã đăng ký.',
  consentData: 'Dữ liệu thu: một ảnh chụp trực tiếp lúc gửi. Hệ thống tạo đặc trưng khuôn mặt từ ảnh đó; không lưu ảnh xem trước trên máy của bạn.',
  consentWho: 'Ai được xem: không ai xem được ảnh hay đặc trưng. Người quản lý sự kiện và quản trị viên chỉ thấy trạng thái hồ sơ.',
  consentRetention: (thang: number) => `Thời hạn lưu: tự xóa sau ${thang} tháng nếu bạn không tham gia sự kiện nào.`,
  consentDelete: 'Cách xóa: bấm "Xóa dữ liệu khuôn mặt" ở trang này bất cứ lúc nào.',
  consentCheckbox: 'Tôi đã đọc và đồng ý cho hệ thống dùng dữ liệu khuôn mặt của tôi như trên.',
  next: 'Tiếp tục',
  cancel: 'Hủy',

  livenessTitle: 'Thử thách chống giả mạo',
  livenessHint: 'Nhìn thẳng vào camera, làm theo hướng dẫn. Đây là bước xác minh người thật, chưa chụp ảnh.',
  promptScan: 'Nhìn thẳng vào camera, giữ mặt trong khung',
  promptBlink: 'Hãy chớp mắt',
  promptLeft: 'Quay đầu sang trái',
  promptRight: 'Quay đầu sang phải',
  promptMultiple: 'Chỉ một người trong khung thôi nhé',
  promptFailed: 'Chưa xác minh được — thử lại nhé',
  promptPaused: 'Đang chờ camera…',

  captureTitle: 'Chụp ảnh',
  captureHint: 'Đã qua thử thách. Giữ nguyên tư thế, chụp một ảnh rõ mặt. Bạn sẽ xem lại đúng ảnh này trước khi gửi.',
  capture: 'Chụp ảnh',
  previewTitle: 'Xem lại ảnh trước khi gửi',
  previewHint: 'Hệ thống tạo đặc trưng từ đúng ảnh này. Ảnh chỉ nằm trong bộ nhớ trình duyệt và bị xóa ngay khi gửi, chụp lại, hủy hoặc rời trang.',
  previewAlt: 'Ảnh vừa chụp để xem lại',
  send: 'Gửi',
  retake: 'Chụp lại',
  expired: 'Thử thách đã hết hạn — làm lại thử thách.',
  redoLiveness: 'Làm lại thử thách',

  doneActive: 'Đã gửi — hồ sơ hợp lệ',
  doneActiveDesc: 'Bạn check-in được bằng camera ở các sự kiện đã đăng ký.',
  donePending: 'Đã gửi — đang chờ quản trị viên xem xét',
  donePendingDesc: 'Hồ sơ cần quản trị viên xem lại trước khi dùng. Bạn vẫn check-in thủ công được trong lúc chờ.',
  backToProfile: 'Về hồ sơ khuôn mặt',

  errorTitle: 'Không tải được hồ sơ khuôn mặt',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;
