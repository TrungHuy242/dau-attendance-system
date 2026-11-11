/** Chuoi tieng Viet cua khoi Nguoi tham gia. Noi voi nguoi dung, xung "ban". */

/** MH-30 — Trang chinh nguoi tham gia. */
export const HOME_LABEL = {
  greeting: (ten: string) => `Xin chào, ${ten}`,

  faceTitle: 'Hồ sơ khuôn mặt',
  faceNotActive: 'Chưa có hồ sơ khuôn mặt hợp lệ. Tới sự kiện, bạn vẫn được check-in thủ công.',
  /** BR-26 — nguoi gui KHONG thay vi sao cho xac minh (tai anh len hay trung voi ai). */
  facePendingReview: 'Hồ sơ đang chờ xác minh. Ban tổ chức sẽ xác nhận khi bạn check-in lần đầu.',
  faceUpdatedAt: 'Cập nhật',
  faceOpen: 'Mở hồ sơ khuôn mặt',

  noPassword: 'Bạn chưa đặt mật khẩu cho tài khoản.',
  setPassword: 'Đặt mật khẩu',

  upcomingTitle: 'Sự kiện sắp tới đã đăng ký',
  upcomingEmpty: 'Bạn chưa đăng ký sự kiện nào sắp diễn ra.',
  findEvents: 'Tìm sự kiện',
  seeAll: 'Xem tất cả',
  detail: 'Xem chi tiết',

  /** Khung nhac su kien trong 24 gio toi (duyet 11/11/2026) — tong thong tin, khong dung mau am. */
  remindStarts: (ten: string, khi: string, noi: string) => `${ten} bắt đầu ${khi} tại ${noi}.`,
  remindOngoing: (ten: string, noi: string) => `${ten} đang diễn ra tại ${noi}.`,
  remindFace: 'Bạn chưa có hồ sơ khuôn mặt hợp lệ — gửi trước để check-in nhanh bằng camera.',
  remindFaceAction: 'Gửi khuôn mặt',

  errorTitle: 'Không tải được dữ liệu',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** Nhan dem nguoc (MH-30, tab "Sap toi" cua MH-32). */
export const UPCOMING_LABEL = {
  ongoing: 'Đang diễn ra',
  today: (gio: string) => `Hôm nay ${gio}`,
  tomorrow: (gio: string) => `Ngày mai ${gio}`,
  inDays: (n: number) => `Còn ${n} ngày`,
} as const;

/** MH-32 — Su kien da dang ky: tab Sap toi + tab Da ket thuc (doi ten tu "Lich su tham gia" 11/11/2026). */
export const MY_EVENTS_LABEL = {
  pageTitle: 'Sự kiện đã đăng ký',
  tabUpcoming: 'Sắp tới',
  tabPast: 'Đã kết thúc',
  upcomingEmpty: 'Bạn chưa đăng ký sự kiện nào sắp diễn ra.',
  findEvents: 'Tìm sự kiện',
  detail: 'Xem chi tiết',
  cancel: 'Hủy đăng ký',
  cancelUntil: 'Hủy được đến',
  cancelLocked: 'Đã quá hạn đăng ký, không hủy được nữa.',
  cancelTitle: 'Hủy đăng ký sự kiện này?',
  cancelContent: (ten: string) =>
    `Bạn hủy đăng ký "${ten}". Chỗ của bạn được trả lại ngay cho người khác. Trước hạn đăng ký, bạn vẫn đăng ký lại được nếu còn chỗ.`,
  cancelled: 'Đã hủy đăng ký',
  errorTitle: 'Không tải được danh sách',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-32 tab "Da ket thuc" — bang ket qua tham gia. */
export const HISTORY_LABEL = {
  pageTitle: 'Sự kiện đã đăng ký',
  date: 'Thời gian',
  event: 'Sự kiện',
  status: 'Trạng thái',
  source: 'Nguồn',
  notRecorded: 'Chưa ghi nhận',
  empty: 'Chưa có sự kiện nào đã kết thúc.',
} as const;

/** MH-32 (dong mo rong) — Chi tiet ket qua cua minh o mot su kien. */
export const SESSION_DETAIL_LABEL = {
  back: 'Sự kiện đã đăng ký',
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
  statusTitle: 'Trạng thái hồ sơ',
  updatedAt: 'Cập nhật',

  needVerifyTitle: 'Tài khoản chưa được xác nhận',
  needVerifyDesc: 'Liên hệ quản trị viên để được cấp tài khoản trường trước khi gửi khuôn mặt.',
  disabledDesc: 'Hồ sơ đang bị quản trị viên vô hiệu hóa nên chưa gửi lại được. Liên hệ quản trị viên của trường.',
  pendingDesc:
    'Hồ sơ đang chờ xác minh. Ở sự kiện đầu tiên bạn tham gia, cứ đứng trước camera như mọi người rồi gặp ban tổ chức để xác nhận (có thể cần giấy tờ: thẻ sinh viên, căn cước, thẻ cán bộ).',

  start: 'Gửi khuôn mặt',
  restart: 'Gửi lại khuôn mặt',
  delete: 'Xóa dữ liệu khuôn mặt',
  deleteTitle: 'Xóa dữ liệu khuôn mặt của bạn?',
  deleteContent: 'Đặc trưng khuôn mặt bị xóa vĩnh viễn, không khôi phục được. Muốn check-in bằng camera, bạn phải gửi lại từ đầu.',
  deleted: 'Đã xóa dữ liệu khuôn mặt',

  /** BR-23 — o dong y RIENG, KHONG tick san, neu du 5 y. */
  consentTitle: 'Đồng ý sử dụng dữ liệu khuôn mặt',
  consentPurpose: 'Mục đích: chỉ để nhận diện bạn khi check-in tại các sự kiện của trường mà bạn đã đăng ký.',
  consentData:
    'Dữ liệu thu: một ảnh — chụp trực tiếp hoặc ảnh bạn tải lên. Hệ thống tạo đặc trưng khuôn mặt từ ảnh đó; không lưu ảnh xem trước trên máy của bạn. Ảnh tải lên được xóa thông tin ẩn (vị trí, thiết bị) ngay trên trình duyệt trước khi gửi.',
  consentWho: 'Ai được xem: không ai xem được ảnh hay đặc trưng. Người quản lý sự kiện và quản trị viên chỉ thấy trạng thái hồ sơ.',
  consentRetention: (thang: number) => `Thời hạn lưu: tự xóa sau ${thang} tháng nếu bạn không tham gia sự kiện nào.`,
  consentDelete: 'Cách xóa: bấm "Xóa dữ liệu khuôn mặt" ở trang này bất cứ lúc nào.',
  consentCheckbox: 'Tôi đã đọc và đồng ý cho hệ thống dùng dữ liệu khuôn mặt của tôi như trên.',
  next: 'Tiếp tục',
  cancel: 'Hủy',

  livenessTitle: 'Thử thách chống giả mạo',
  promptScan: 'Nhìn thẳng vào camera, giữ mặt trong khung',
  promptBlink: 'Hãy chớp mắt',
  promptLeft: 'Quay đầu sang trái',
  promptRight: 'Quay đầu sang phải',
  promptMultiple: 'Chỉ một người trong khung thôi nhé',
  promptFailed: 'Chưa xác minh được — thử lại nhé',
  promptPaused: 'Đang chờ camera…',

  captureTitle: 'Chụp ảnh',
  capture: 'Chụp ảnh',
  previewTitle: 'Xem lại ảnh trước khi gửi',
  previewAlt: 'Ảnh vừa chụp để xem lại',
  send: 'Gửi',
  retake: 'Chụp lại',
  expired: 'Thử thách đã hết hạn — làm lại thử thách.',
  redoLiveness: 'Làm lại thử thách',

  doneActive: 'Đã gửi — hồ sơ hợp lệ',
  donePending: 'Đã gửi — hồ sơ đang chờ xác minh',
  donePendingDesc:
    'Ở sự kiện đầu tiên bạn tham gia, đứng trước camera như mọi người rồi gặp ban tổ chức để xác nhận. Xác nhận xong, hồ sơ thành Hợp lệ.',

  /** BR-24 — hai cach gui. Cau nhac dung nguyen van theo yeu cau cua giang vien. */
  methodTitle: 'Chọn cách gửi khuôn mặt',
  methodLive: 'Chụp trực tiếp (khuyến khích)',
  methodUpload: 'Tải ảnh lên',
  methodUploadDesc: 'Chọn một ảnh JPG hoặc PNG rõ mặt, tối đa 5 MB.',
  methodNote:
    'Tải ảnh lên thì hồ sơ cần ban tổ chức đối chiếu giấy tờ ở sự kiện đầu tiên bạn tham gia. Chụp trực tiếp thì không cần.',

  uploadTitle: 'Tải ảnh lên',
  uploadHint: 'Chọn ảnh chụp chính diện, rõ nét, chỉ có mình bạn, mặt chiếm phần lớn khung hình.',
  uploadPick: 'Chọn ảnh từ máy',
  uploadPickAgain: 'Chọn ảnh khác',
  uploadReading: 'Đang xử lý ảnh…',
  uploadBadType: 'Chỉ nhận ảnh JPG hoặc PNG.',
  uploadTooBig: 'Ảnh lớn hơn 5 MB. Chọn ảnh nhỏ hơn.',
  uploadUnreadable: 'Không đọc được ảnh này. Chọn ảnh khác.',
  uploadRejected: 'Ảnh chưa đạt — hệ thống không lưu gì',
  backToProfile: 'Về hồ sơ khuôn mặt',

  errorTitle: 'Không tải được hồ sơ khuôn mặt',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;
