/** Chuoi tieng Viet cua khoi Nguoi quan ly su kien. Khong lam da ngon ngu (CLAUDE.md muc 4). */

/** MH-20 — Su kien toi quan ly. */
export const MY_EVENTS_LABEL = {
  pageTitle: 'Sự kiện tôi quản lý',
  pageDescription: 'Các sự kiện bạn tạo và phụ trách, kể cả bản nháp',
  create: 'Tạo sự kiện',

  code: 'Mã',
  name: 'Sự kiện',
  time: 'Thời gian',
  venue: 'Địa điểm',
  status: 'Trạng thái',
  registered: 'Đăng ký',
  session: 'Phiên check-in',
  noSession: 'Chưa mở',
  unlimited: 'không giới hạn',
  detail: 'Chi tiết',

  empty: 'Bạn chưa có sự kiện nào.',
  emptyHint: 'Tạo sự kiện đầu tiên, công bố để mọi người đăng ký, rồi mở phiên check-in khi tới giờ.',
  errorTitle: 'Không tải được danh sách sự kiện',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-21 — Tao / sua su kien. */
export const EVENT_FORM_LABEL = {
  createTitle: 'Tạo sự kiện',
  createDescription: 'Sự kiện mới là bản nháp. Công bố ở trang chi tiết khi đã sẵn sàng.',
  editTitle: (code: string) => `Sửa sự kiện · ${code}`,
  editDescription: 'Sau khi công bố, đổi thời gian hoặc địa điểm cần nhập lý do và được ghi nhật ký.',
  back: 'Sự kiện tôi quản lý',
  backToDetail: 'Chi tiết sự kiện',

  name: 'Tên sự kiện',
  namePlaceholder: 'Hội thảo Kiến trúc xanh',
  description: 'Mô tả',
  startsAt: 'Bắt đầu',
  endsAt: 'Kết thúc',
  venueName: 'Địa điểm',
  venuePlaceholder: 'Hội trường A',
  venueType: 'Loại địa điểm',
  capacity: 'Số người tối đa',
  unlimited: 'Không giới hạn',
  capacityHint: 'Không hạ được thấp hơn số người đã đăng ký.',
  registrationDeadline: 'Hạn đăng ký',
  deadlineHint: 'Không muộn hơn giờ kết thúc. Qua hạn thì nút Đăng ký khóa, người đã đăng ký vẫn hủy được tới hạn.',
  audience: 'Đối tượng',
  audienceHint: 'Nội bộ trường: chỉ tài khoản email @dau.edu.vn đã xác nhận mới đăng ký được.',
  pickTime: 'Chọn ngày giờ',

  save: 'Lưu',
  create: 'Tạo bản nháp',
  cancel: 'Hủy',
  saved: 'Đã lưu sự kiện',
  created: 'Đã tạo bản nháp',
  saveFailTitle: 'Chưa lưu được sự kiện',

  reasonTitle: 'Vì sao đổi thời gian hoặc địa điểm?',
  reasonHint:
    'Sự kiện đã công bố, người đăng ký đã có kế hoạch theo thời gian và địa điểm cũ. Lý do được ghi vào nhật ký.',
  reasonOk: 'Lưu thay đổi',

  endedTitle: 'Sự kiện đã kết thúc',
  endedDesc: 'Không sửa được nữa. Kết quả check-in xem ở trang chi tiết sự kiện.',
  errorTitle: 'Không tải được sự kiện',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-22 — Chi tiet su kien. */
export const EVENT_DETAIL_LABEL = {
  back: 'Sự kiện tôi quản lý',
  time: 'Thời gian',
  venue: 'Địa điểm',
  audience: 'Đối tượng',
  capacity: 'Số chỗ',
  deadline: 'Hạn đăng ký',
  registered: (n: number, cap: number | null) => (cap === null ? `${n} người` : `${n} / ${cap} người`),

  edit: 'Sửa',
  publish: 'Công bố',
  publishTitle: 'Công bố sự kiện này?',
  publishContent: 'Sau khi công bố, sự kiện hiện ở danh sách công khai và mọi người đăng ký được.',
  published: 'Đã công bố sự kiện',

  openSession: 'Mở phiên check-in',
  openTitle: 'Mở phiên check-in?',
  openContent: 'Mỗi sự kiện chỉ có một phiên. Mở xong chuyển sang màn hình check-in.',
  openAfterEnd: 'Lập danh sách tham gia',
  openAfterEndContent:
    'Sự kiện đã kết thúc mà chưa có phiên. Danh sách được lập ở trạng thái đã đóng: mọi người đăng ký đều Vắng, bạn check-in thủ công từng người rồi xác nhận.',
  goCheckin: 'Vào màn hình check-in',
  goResults: 'Kết quả check-in',
  /** BR-11 — nut khoa ngoai khung gio, KEM ly do bang chu (CLAUDE.md muc 8). */
  tooEarly: (gio: string) => `Mở được từ ${gio} — 30 phút trước giờ bắt đầu.`,
  draftLocked: 'Công bố sự kiện trước khi mở phiên check-in.',
  sessionStatus: 'Phiên check-in',
  noSession: 'Chưa mở phiên',

  regTitle: 'Danh sách đăng ký',
  regHint: 'Hồ sơ khuôn mặt chỉ hiện trạng thái — không có ảnh, không có dữ liệu sinh trắc.',
  fullName: 'Họ và tên',
  organization: 'Đơn vị',
  studentCode: 'MSSV',
  email: 'Email',
  registeredAt: 'Đăng ký lúc',
  face: 'Hồ sơ khuôn mặt',
  /** BR-36 — thay truoc ai "Cho xac minh" de chuan bi doi chieu giay to. */
  pendingVerifyTitle: (n: number) => `${n} người đăng ký đang "Chờ xác minh"`,
  pendingVerifyDesc: 'Khi họ check-in bằng camera, bạn cần đối chiếu giấy tờ ở khung "Chờ xác minh" trước khi được ghi nhận.',
  regEmpty: 'Chưa có ai đăng ký.',
  regEmptyDraft: 'Bản nháp chưa công bố nên chưa ai đăng ký được.',
  regError: 'Không tải được danh sách đăng ký',

  notFoundTitle: 'Không tìm thấy sự kiện',
  errorTitle: 'Không tải được sự kiện',
  notFoundDesc: 'Sự kiện không thuộc quyền quản lý của bạn, hoặc đường dẫn không đúng.',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-23 — Man hinh check-in. Cau tren banner noi voi NGUOI THAM GIA, xung "ban". */
export const RECOGNITION_LABEL = {
  bannerIdle: 'Mời bạn tiếp theo đứng vào khung',
  bannerMultiple: 'Mỗi lượt một bạn thôi nhé',
  bannerLow: 'Chưa nhận ra bạn — nhìn thẳng vào camera',
  /** BR-15 — khong kem danh tinh. */
  bannerNotRegistered: 'Bạn chưa đăng ký sự kiện này, gặp ban tổ chức',
  bannerGreeting: 'Chào',
  challengeBlink: 'hãy chớp mắt',
  challengeLeft: 'quay đầu sang trái',
  challengeRight: 'quay đầu sang phải',
  bannerLiveness: 'Chưa xác minh được. Thử lại nhé',
  bannerAccepted: 'Đã check-in',
  bannerAlready: (gio: string) => `đã check-in lúc ${gio}`,
  /** BR-36 — ghep sau "Chao {ho ten} —". */
  bannerNeedsVerification: 'vui lòng xuất trình giấy tờ cho ban tổ chức',
  bannerPaused: 'Đang tạm dừng',
  bannerLocked: 'Phiên check-in đã kết thúc',
  bannerOffline: 'Mất kết nối, đang thử lại',

  recentTitle: '5 lượt gần nhất',
  recentEmpty: 'Chưa có ai',

  attended: 'Đã check-in',
  notYet: 'Chưa check-in',
  sourceFace: 'Khuôn mặt',
  sourceManual: 'Thủ công',
  /** Bam vao mot nguoi chua check-in la mo luon modal thu cong. */
  pickToManual: 'Bấm vào tên để check-in thủ công',

  pause: 'Tạm dừng',
  resume: 'Tiếp tục',
  spaceHint: 'Phím Space',
  manual: 'Check-in thủ công',
  soundOn: 'Âm thanh: bật',
  soundOff: 'Âm thanh: tắt',
  end: 'Kết thúc phiên',

  manualTitle: 'Check-in thủ công',
  manualParticipant: 'Người tham gia',
  manualParticipantPlaceholder: 'Chọn người chưa check-in',
  manualReasonLabel: 'Nguyên nhân',
  manualHint: 'Bắt buộc chọn nguyên nhân và nhập lý do (BR-17). Bản ghi sẽ mang nhãn "Thủ công".',
  manualOk: 'Ghi nhận',

  endTitle: 'Kết thúc phiên check-in?',
  endContent:
    'Sau khi kết thúc, camera dừng nhận diện. Người đến muộn sẽ được check-in thủ công ở màn hình kết quả.',
  endOk: 'Kết thúc phiên',

  lockedHint: 'Phiên này không còn mở, camera không bật. Rà soát và xác nhận ở màn hình kết quả.',
  goReview: 'Sang màn hình kết quả',
  noSessionTitle: 'Sự kiện chưa có phiên check-in',
  noSessionHint: 'Mở phiên ở trang chi tiết sự kiện khi tới giờ.',
  backToEvent: 'Chi tiết sự kiện',
  errorTitle: 'Không tải được phiên check-in',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-24 — Ket qua check-in va xac nhan (UC-16, UC-17). Man hinh rieng cua nguoi quan ly. */
export const REVIEW_LABEL = {
  pageTitle: (code: string) => `Kết quả check-in · ${code}`,
  backToEvent: 'Chi tiết sự kiện',
  openedAt: 'Mở lúc',

  present: 'Có mặt',
  absent: 'Vắng',
  byFace: 'Khuôn mặt',
  byManual: 'Thủ công',

  // --- Phien con MO ---
  openTitle: 'Phiên vẫn đang mở',
  openDesc: 'Kết thúc phiên check-in trước khi xác nhận. Bảng dưới đây là kết quả tạm thời.',
  goRecognition: 'Về màn hình check-in',
  end: 'Kết thúc phiên',

  // --- Phien DA DONG, chua xac nhan ---
  closedTitle: 'Rà soát trước khi xác nhận',
  closedDesc: 'Kiểm tra danh sách, check-in thủ công cho người đến muộn, rồi xác nhận danh sách tham gia.',
  manual: 'Check-in thủ công',
  /** Nut tren tung dong — nhan ngan cho vua cot; ten day du o aria-label. */
  manualShort: 'Check-in',
  manualHint: 'Người đến muộn sau khi kết thúc phiên',
  manualStudentPlaceholder: 'Chọn người đang vắng',
  confirm: 'Xác nhận danh sách',
  confirmTitle: 'Xác nhận danh sách tham gia?',
  confirmSummary: 'Kết quả sẽ được chốt:',
  confirmAfter: 'Sau khi xác nhận, mọi thay đổi đều bắt buộc có lý do và được lưu lịch sử (BR-19).',
  confirmFailTitle: 'Chưa xác nhận được danh sách',

  // --- Phien DA XAC NHAN ---
  confirmedTitle: (luc: string) => `Danh sách đã được xác nhận lúc ${luc}`,
  confirmedDesc: 'Mọi lần sửa đều bắt buộc có lý do, lưu người sửa và thời điểm (BR-19).',
  /** BR-18 — khong sua ban ghi cua chinh minh; nut an, may chu van chan. */
  selfLocked: 'Bản ghi của chính bạn — người quản lý không tự sửa (BR-18)',

  // --- Cot bang ---
  fullName: 'Họ và tên',
  organization: 'Đơn vị',
  studentCode: 'MSSV',
  status: 'Trạng thái',
  source: 'Nguồn',
  recordedAt: 'Ghi nhận lúc',
  actions: '',
  edit: 'Sửa',
  history: 'Lịch sử',
  corrected: 'Đã sửa',
  notRecorded: 'Chưa ghi nhận',

  // --- Modal sua ---
  editTitle: (ten: string) => `Sửa kết quả · ${ten}`,
  editHint: 'Danh sách đã xác nhận. Lý do, người sửa và thời điểm sẽ được lưu vào lịch sử (BR-19).',
  editToManual:
    'Chuyển sang Có mặt: bản ghi sẽ mang nhãn "Thủ công" với nguyên nhân bạn chọn, như check-in thủ công (BR-17).',
  editManualReasonLabel: 'Nguyên nhân',
  editFaceHint:
    'Bản ghi này do hệ thống nhận diện ghi. Chọn vì sao sửa — "Hệ thống nhận nhầm người" được thống kê riêng là ca nhận nhầm.',
  editFaceKindLabel: 'Vì sao sửa?',
  editFaceKindPlaceholder: 'Chọn vì sao sửa',
  editNoChange: 'Chưa thay đổi trường nào.',
  editOk: 'Lưu thay đổi',
  editDone: 'Đã lưu thay đổi',
  editFailTitle: 'Chưa lưu được thay đổi',

  // --- Lich su ---
  historyTitle: (ten: string) => `Lịch sử thay đổi · ${ten}`,
  historyEmpty: 'Bản ghi này chưa được sửa lần nào.',
  historyError: 'Không tải được lịch sử thay đổi',
  historyBy: (ten: string) => `bởi ${ten}`,
  historyReason: 'Lý do',
  historyFaceKind: 'Vì sao sửa',
  fieldLabel: {
    status: 'Trạng thái',
    source: 'Nguồn',
    manualReason: 'Nguyên nhân',
  } as Record<string, string>,
  valueNone: 'Chưa check-in',
  valueYes: 'Có',
  valueNo: 'Không',

  empty: 'Sự kiện này chưa có ai đăng ký.',
  emptyHint: 'Người tham gia tự đăng ký ở trang sự kiện công khai.',
  noSessionTitle: 'Sự kiện chưa có phiên check-in',
  noSessionHint: 'Kết quả chỉ có sau khi mở phiên ở trang chi tiết sự kiện.',
  errorTitle: 'Không tải được kết quả check-in',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-25 — Thong ke va xuat danh sach (UC-18). */
export const REPORT_LABEL = {
  pageTitle: 'Thống kê & xuất danh sách',
  pageDescription: 'Kết quả tham gia từng sự kiện bạn quản lý',
  event: 'Sự kiện',
  eventPlaceholder: 'Chọn sự kiện',
  pickTitle: 'Chưa chọn sự kiện',
  pickHint: 'Chọn một sự kiện bạn quản lý để xem thống kê.',
  export: 'Xuất danh sách',
  exportFailed: 'Chưa xuất được file',

  registered: 'Đăng ký',
  presentLabel: 'Có mặt',
  manualRate: 'Tỷ lệ thủ công',
  manualRateHint: (m: number, t: number) => `${m} / ${t} người có mặt được check-in thủ công`,
  manualRateNote: '20% là tín hiệu cần phân tích, không tự kết luận.',
  falseAccept: 'Ca "nhận nhầm người" được phát hiện',
  falseAcceptHint: 'Chỉ đếm ca người quản lý phát hiện và sửa. Ca không ai phát hiện không nằm ở đây.',
  generatedAt: 'Tính lúc',
  tentative: 'Phiên chưa xác nhận — số liệu còn có thể thay đổi.',

  byReasonTitle: 'Nguyên nhân check-in thủ công',
  reason: 'Nguyên nhân',
  count: 'Số lượt',

  rowsTitle: 'Danh sách tham gia',
  fullName: 'Họ và tên',
  organization: 'Đơn vị',
  studentCode: 'MSSV',
  status: 'Trạng thái',
  source: 'Nguồn',
  recordedAt: 'Ghi nhận lúc',

  empty: 'Sự kiện này chưa có phiên check-in.',
  emptyHint: 'Số liệu chỉ có sau khi mở phiên check-in ở trang chi tiết sự kiện.',
  errorTitle: 'Không tải được thống kê',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-23 — khung "Cho xac minh" giay to tai su kien (UC-25, BR-36). */
export const VERIFY_LABEL = {
  title: (n: number) => `Chờ xác minh (${n})`,
  empty: 'Chưa có ai chờ xác minh giấy tờ.',
  hint: 'Người tải ảnh lên hoặc trùng hồ sơ: đối chiếu giấy tờ trước khi ghi nhận.',
  waitingSince: 'Chờ từ',
  modalTitle: 'Đối chiếu giấy tờ',
  fullName: 'Họ tên',
  organization: 'Đơn vị',
  modalGuide: 'Đối chiếu họ tên và đơn vị với giấy tờ của người đang đứng trước bạn (thẻ sinh viên, căn cước, thẻ cán bộ).',
  modalNote: 'Vòng nhận diện vẫn chạy cho người kế tiếp trong lúc bạn đối chiếu.',
  match: 'Giấy tờ khớp',
  mismatch: 'Không khớp',
  close: 'Để sau',
  matched: 'Đã xác minh — ghi nhận check-in bằng khuôn mặt',
  mismatchTitle: 'Giấy tờ không khớp',
  mismatchHint: 'Không ghi nhận check-in. Hồ sơ khuôn mặt của người này bị xóa, họ cần gửi lại. Nếu xác định đúng người, bạn vẫn check-in thủ công được.',
  mismatched: 'Đã ghi "Không khớp" — không ghi nhận check-in',
  errorTitle: 'Không tải được danh sách chờ xác minh',
  retry: 'Thử lại',
} as const;
