/** Chuoi tieng Viet cua khoi Nguoi quan ly su kien. Khong lam da ngon ngu (CLAUDE.md muc 4). */

/** MH-20 — Su kien toi quan ly. */
export const MY_EVENTS_LABEL = {
  pageTitle: 'Sự kiện tôi quản lý',
  create: 'Tạo sự kiện',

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
  errorTitle: 'Không tải được danh sách sự kiện',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-21 — Tao / sua su kien. */
export const EVENT_FORM_LABEL = {
  createTitle: 'Tạo sự kiện',
  editTitle: (code: string) => `Sửa sự kiện · ${code}`,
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
  capacityPlaceholder: 'Ví dụ: 100',
  capacityUnit: 'người',
  /** B10 — da mo phien check-in: gio bat dau khoa, gio ket thuc chi duoc keo dai. */
  startsLockedHint: 'Đã mở phiên check-in — không đổi được giờ bắt đầu. Giờ kết thúc chỉ được kéo dài.',
  unlimited: 'Không giới hạn',
  registrationDeadline: 'Hạn đăng ký',
  audience: 'Đối tượng',
  pickTime: 'Chọn ngày giờ',
  hasGifts: 'Có quà tặng',
  giftQuantity: 'Số lượng quà tặng',
  giftQuantityPlaceholder: 'Để trống nếu không giới hạn',
  giftQuantityHint: 'Để trống nghĩa là không giới hạn số lượng quà tặng.',
  giftQuantityUnit: 'phần quà',

  save: 'Lưu',
  create: 'Tạo bản nháp',
  cancel: 'Hủy',
  saved: 'Đã lưu sự kiện',
  created: 'Đã tạo bản nháp',
  saveFailTitle: 'Chưa lưu được sự kiện',

  reasonTitle: 'Vì sao đổi thời gian hoặc địa điểm?',
  reasonOk: 'Lưu thay đổi',

  endedTitle: 'Sự kiện đã kết thúc',
  endedDesc: 'Không sửa được nữa. Kết quả check-in xem ở trang chi tiết sự kiện.',
  errorTitle: 'Không tải được sự kiện',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-22 — Chi tiet su kien. */
export const EVENT_DETAIL_LABEL = {
  back: 'Sự kiện tôi quản lý',
  tabOverview: 'Tổng quan',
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
  /** Khop cau may chu tra khi cong bo ban nhap da qua gio bat dau. */
  publishPastStart: 'Giờ bắt đầu đã qua. Sửa thời gian trước khi công bố.',

  /** docs/04 muc 5.1 — CHI ban nhap xoa duoc; huy su kien da cong bo la [WON'T]. */
  deleteDraft: 'Xóa bản nháp',
  deleteTitle: 'Xóa bản nháp này?',
  deleteContent: 'Bản nháp bị xóa vĩnh viễn, không khôi phục được.',
  deleted: 'Đã xóa bản nháp',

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
  fullName: 'Họ và tên',
  organization: 'Đơn vị',
  studentCode: 'MSSV',
  email: 'Email',
  registeredAt: 'Đăng ký lúc',
  face: 'Hồ sơ khuôn mặt',
  colContactConsent: 'Nhận email',
  consentYes: 'Đồng ý',
  consentNo: 'Không',
  actionWithdrawConsent: 'Gỡ đồng ý',
  withdrawConsentModalTitle: 'Gỡ đồng ý nhận email',
  withdrawConsentReasonLabel: 'Lý do gỡ đồng ý (tối thiểu 5 ký tự)',
  withdrawConsentReasonPlaceholder: 'Nhập lý do gỡ đồng ý...',
  withdrawConsentConfirm: 'Gỡ đồng ý',
  withdrawConsentCancel: 'Hủy',
  withdrawConsentSuccess: 'Đã gỡ đồng ý nhận email',
  /** BR-36 — thay truoc ai "Cho xac minh" de chuan bi doi chieu giay to. */
  pendingVerifyTitle: (n: number) => `${n} người đăng ký đang "Chờ xác minh"`,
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
  /** Tram RA (docs/09). */
  bannerIdleOut: 'Ra về? Mời bạn đứng vào khung để check-out',
  bannerCheckedOut: 'Đã check-out — tạm biệt',
  bannerReentered: 'Đã vào lại — chào mừng quay lại',
  bannerAlreadyOut: (gio: string) => `đã check-out lúc ${gio}`,
  bannerNotCheckedIn: 'Chưa check-in — mời gặp ban tổ chức',
  bannerMultiple: 'Mỗi lượt một bạn thôi nhé',
  /** B4 (01/11/2026): nguoi chua dang ky cung nhan cau nay — chi so trong danh sach dang ky, khong kem danh tinh. */
  bannerLow: 'Chưa nhận ra — nếu chưa đăng ký sự kiện, mời gặp ban tổ chức',
  bannerGreeting: 'Chào',
  challengeBlink: 'hãy chớp mắt',
  challengeLeft: 'quay đầu sang trái',
  challengeRight: 'quay đầu sang phải',
  bannerLiveness: 'Chưa xác minh được. Thử lại nhé',
  bannerAccepted: 'Đã check-in',
  bannerAlready: (gio: string) => `đã check-in lúc ${gio}`,
  /** BR-36 — ghep sau "Chao {ho ten} —". */
  bannerNeedsVerification: 'mời gặp ban tổ chức để xác nhận',
  bannerPaused: 'Đang tạm dừng',
  bannerLocked: 'Phiên check-in đã kết thúc',
  bannerOffline: 'Mất kết nối, đang thử lại',

  recentTitle: '5 lượt gần nhất',
  recentEmpty: 'Chưa có ai',
  recentIn: 'Vào',
  recentOut: 'Ra',
  recentReenter: 'Vào lại',

  /** Tram camera (docs/09 muc 3). */
  stationLabel: 'Trạm này',
  stationIn: 'Cửa VÀO',
  stationOut: 'Cửa RA',
  stationsButton: 'Trạm điện thoại',
  stationOutOnly: (gio: string) => `Sự kiện đã kết thúc — trạm chỉ nhận check-out đến ${gio}.`,
  countIn: 'Đã vào',
  countInside: 'Đang trong hội trường',
  countOut: 'Đã ra',

  attended: 'Đã check-in',
  notYet: 'Chưa check-in',
  /** Nhan ben ten nguoi da ra (lot cuoi la RA) trong cot phai. */
  leftAt: (gio: string) => `Đã ra ${gio}`,
  pickToMoveOut: 'Bấm vào tên người đang trong hội trường để check-out thủ công',
  pickToMoveIn: 'Bấm vào tên người đã ra để ghi vào lại thủ công',
  sourceFace: 'Khuôn mặt',
  sourceManual: 'Thủ công',
  /** Bam vao mot nguoi chua check-in la mo luon modal thu cong. */
  pickToManual: 'Bấm vào tên để check-in thủ công',

  pause: 'Tạm dừng',
  resume: 'Tiếp tục',
  spaceHint: 'Phím Space',
  manual: 'Check-in thủ công',
  manualOut: 'Check-out thủ công',
  soundOn: 'Âm thanh: bật',
  soundOff: 'Âm thanh: tắt',
  end: 'Kết thúc phiên',

  manualTitle: 'Check-in thủ công',
  manualParticipant: 'Người tham gia',
  manualParticipantPlaceholder: 'Chọn người chưa check-in',
  manualReasonLabel: 'Nguyên nhân',
  manualOk: 'Ghi nhận',
  /** Hop ra / vao thu cong (BR-63). */
  movementOutTitle: 'Check-out thủ công',
  movementInTitle: 'Ghi vào lại thủ công',
  movementOutPlaceholder: 'Chọn người đang trong hội trường',
  movementInPlaceholder: 'Chọn người đã ra',

  endTitle: 'Kết thúc phiên check-in?',
  endContent:
    'Sau khi kết thúc, camera dừng nhận diện. Người đến muộn sẽ được check-in thủ công ở màn hình kết quả.',
  endOk: 'Kết thúc phiên',
  /** B10 (01/11/2026): bao truoc nguoi dang cho xac minh — ket thuc thi ho phai check-in thu cong. */
  endPending: (n: number) => `Còn ${n} người chờ xác minh — kết thúc phiên thì họ phải check-in thủ công.`,

  lockedHint: 'Phiên này không còn mở, camera không bật. Rà soát và xác nhận ở màn hình kết quả.',
  goReview: 'Sang màn hình kết quả',
  noSessionTitle: 'Sự kiện chưa có phiên check-in',
  noSessionHint: 'Mở phiên ở trang chi tiết sự kiện khi tới giờ.',
  backToEvent: 'Chi tiết sự kiện',
  forbiddenCheckinTitle: 'Không có quyền truy cập check-in',
  forbiddenCheckinDesc: 'Bạn thuộc Nhóm Mời khách nên không có quyền truy cập màn hình check-in của sự kiện này.',
  errorTitle: 'Không tải được phiên check-in',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-22 — Thẻ Ban tổ chức sự kiện. */
export const MEMBERS_TAB_LABEL = {
  tabTitle: 'Ban tổ chức',
  leadTitle: (name: string) => `Trưởng ban: ${name}`,
  colFullName: 'Họ và tên',
  colOrganization: 'Đơn vị',
  colTeam: 'Nhóm',
  colAddedAt: 'Thêm lúc',
  colActions: 'Thao tác',
  addMember: 'Thêm thành viên',
  addMemberTitle: 'Thêm thành viên ban tổ chức',
  candidatePlaceholder: 'Tìm kiếm theo tên, email, đơn vị...',
  teamPlaceholder: 'Chọn nhóm',
  addSuccess: 'Đã thêm thành viên vào ban tổ chức',
  updateSuccess: 'Đã cập nhật nhóm',
  removeSuccess: 'Đã bỏ thành viên khỏi ban tổ chức',
  removeConfirmTitle: 'Bỏ khỏi ban tổ chức?',
  removeConfirmContent: (name: string) =>
    `Bạn có chắc chắn muốn bỏ "${name}" khỏi ban tổ chức sự kiện này? Người này sẽ mất quyền truy cập sự kiện ngay lập tức.`,
  removeOk: 'Bỏ khỏi ban tổ chức',
  empty: 'Chưa có thành viên',
  errorTitle: 'Không tải được danh sách ban tổ chức',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
  endedLocked: 'Sự kiện đã kết thúc, không thể thay đổi ban tổ chức.',
  candidateError: 'Lỗi tải ứng viên',
  candidateEmpty: 'Không tìm thấy người quản lý nào',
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

  // --- Bo loc bang ket qua (ra soat 24/11/2026) ---
  filterAll: 'Tất cả',
  searchPlaceholder: 'Tìm theo họ tên hoặc MSSV',
  filterEmpty: 'Không có ai khớp bộ lọc',

  // --- Phien con MO ---
  openTitle: 'Phiên vẫn đang mở',
  openDesc: 'Kết thúc phiên check-in trước khi xác nhận. Bảng dưới đây là kết quả tạm thời.',
  goRecognition: 'Về màn hình check-in',
  end: 'Kết thúc phiên',

  // --- Phien DA DONG, chua xac nhan ---
  closedTitle: 'Rà soát trước khi xác nhận',
  manual: 'Check-in thủ công',
  /** Nut tren tung dong — nhan ngan cho vua cot; ten day du o aria-label. */
  manualShort: 'Check-in',
  manualStudentPlaceholder: 'Chọn người đang vắng',
  confirm: 'Xác nhận danh sách',
  confirmTitle: 'Xác nhận danh sách tham gia?',
  confirmSummary: 'Kết quả sẽ được chốt:',
  confirmAfter: 'Sau khi xác nhận, mọi thay đổi đều bắt buộc có lý do và được lưu lịch sử (BR-19).',
  confirmFailTitle: 'Chưa xác nhận được danh sách',

  // --- Phien DA XAC NHAN ---
  confirmedTitle: (luc: string) => `Danh sách đã được xác nhận lúc ${luc}`,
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
  editManualReasonLabel: 'Nguyên nhân',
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
  /* Ten truong + gia tri lich su: shared/utils/attendanceChange (dung chung voi Audit Log). */
  valueYes: 'Có',
  valueNo: 'Không',

  empty: 'Sự kiện này chưa có ai đăng ký.',
  noSessionTitle: 'Sự kiện chưa có phiên check-in',
  noSessionHint: 'Kết quả chỉ có sau khi mở phiên ở trang chi tiết sự kiện.',
  errorTitle: 'Không tải được kết quả check-in',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-25 — Thong ke va xuat danh sach (UC-18). */
export const REPORT_LABEL = {
  pageTitle: 'Thống kê & xuất danh sách',
  event: 'Sự kiện',
  eventPlaceholder: 'Chọn sự kiện',
  pickTitle: 'Chưa chọn sự kiện',
  export: 'Xuất danh sách',
  exportWithEmail: 'Xuất có email',
  exportContacts: 'Danh sách liên hệ',
  exportMovements: 'Xuất lượt ra vào',
  // --- Ra / vao (docs/09 muc 5) ---
  presenceTitle: 'Ra / vào',
  insideLabel: 'Đang trong hội trường',
  checkedOutLabel: 'Đã ra về',
  earlyLeaveLabel: 'Về sớm',
  earlyLeaveHint: (phut: number) => `Ra trước giờ kết thúc hơn ${phut} phút`,
  noCheckoutLabel: 'Không ghi giờ ra',
  noCheckoutHint: 'Phiên đã đóng mà lượt cuối vẫn là vào',
  avgPresenceLabel: 'Có mặt trung bình',
  enoughLabel: (pct: number) => `Đủ ${pct}% thời lượng`,
  enoughPending: 'Chưa kết luận khi phiên còn mở',
  flowInsideTitle: 'Đang trong hội trường theo thời gian',
  flowBarsTitle: (phut: number) => `Lượt vào / ra mỗi ${phut} phút`,
  flowIn: 'Vào',
  flowOut: 'Ra',
  flowEmpty: 'Chưa có lượt vào / ra nào.',
  flowTable: 'Bảng số liệu',
  flowAt: 'Từ',
  colLastOut: 'Giờ ra cuối',
  colPresence: 'Có mặt',
  colNotes: 'Ra / vào',
  estimated: 'ước tính',
  enoughYes: 'Đủ thời lượng',
  enoughNo: 'Chưa đủ thời lượng',
  viewMovements: 'Xem lượt',
  timelineTitle: (ten: string) => `Lượt ra / vào · ${ten}`,
  timelineEmpty: 'Người này chưa check-in.',
  timelineError: 'Không tải được lượt ra / vào',
  timelineFirst: 'Check-in',
  timelineBy: (ten: string) => `bởi ${ten}`,
  exportFailed: 'Chưa xuất được file',

  registered: 'Đăng ký',
  presentLabel: 'Có mặt',
  manualRate: 'Tỷ lệ thủ công',
  manualRateHint: (m: number, t: number) => `${m} / ${t} người có mặt được check-in thủ công`,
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
  errorTitle: 'Không tải được thống kê',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;

/** MH-23 — khung "Cho xac minh" giay to tai su kien (UC-25, BR-36). */
export const VERIFY_LABEL = {
  title: (n: number) => `Chờ xác minh (${n})`,
  empty: 'Chưa có ai chờ xác minh giấy tờ.',
  waitingSince: 'Chờ từ',
  modalTitle: 'Xác nhận đúng người',
  fullName: 'Họ tên',
  organization: 'Đơn vị',
  modalGuide: 'Đối chiếu họ tên và đơn vị với người đang đứng trước bạn: theo danh sách khách mời, nhận mặt, hoặc giấy tờ (thẻ sinh viên, căn cước, thẻ cán bộ).',
  match: 'Xác nhận đúng người',
  mismatch: 'Không đúng người',
  close: 'Để sau',
  matched: 'Đã xác nhận — ghi nhận check-in bằng khuôn mặt',
  mismatchTitle: 'Không đúng người',
  mismatchHint: 'Không ghi nhận check-in. Hồ sơ khuôn mặt của người này bị xóa, họ cần gửi lại. Nếu xác định đúng người, bạn vẫn check-in thủ công được.',
  mismatched: 'Đã ghi "Không đúng người" — không ghi nhận check-in',
  errorTitle: 'Không tải được danh sách chờ xác minh',
  retry: 'Thử lại',
} as const;

/** MH-22 — khoi "Link dang ky" + ma QR (docs/05, BR-37). Thay link Google Form truong dang dung. */
export const REG_LINK_LABEL = {
  title: 'Link đăng ký',
  copy: 'Sao chép link',
  copied: 'Đã sao chép link',
  copyFailed: 'Chưa sao chép được — chọn link và sao chép tay',
  downloadQr: 'Tải mã QR',
  openForm: 'Mở biểu mẫu',
  qrAlt: (code: string) => `Mã QR đăng ký sự kiện ${code}`,
} as const;

/** MH-22 — Thẻ Khách mời sự kiện (docs/08 mục 7, BR-54). */
export const INVITATIONS_TAB_LABEL = {
  tabTitle: 'Khách mời',
  importReadError: 'Không thể đọc tệp CSV.',
  importParsed: (n: number) => `Đã đọc được ${n} dòng từ tệp.`,
  importSkippedRow: (dong: number, email: string, lyDo: string) => `Dòng ${dong}: ${email || '(trống)'} — ${lyDo}`,
  add: 'Thêm khách mời',
  importCsv: 'Nhập danh sách',
  colFullName: 'Họ và tên',
  colEmail: 'Email',
  colOrganization: 'Đơn vị',
  colStatus: 'Trạng thái',
  colNote: 'Ghi chú',
  colActions: 'Thao tác',
  actionEdit: 'Sửa',
  actionDelete: 'Xóa',
  deleteConfirmTitle: 'Xóa khách mời?',
  deleteConfirmContent: (name: string) =>
    `Bạn có chắc muốn xóa khách mời "${name}" khỏi sự kiện này?`,
  deleteOk: 'Xóa khách mời',
  deleteSuccess: 'Đã xóa khách mời',
  modalAddTitle: 'Thêm khách mời',
  modalEditTitle: 'Sửa thông tin khách mời',
  fieldFullName: 'Họ và tên',
  fieldFullNamePlaceholder: 'Ví dụ: TS. Nguyễn Văn A',
  fieldEmail: 'Email',
  fieldEmailPlaceholder: 'nguyenvana@example.test',
  fieldOrganization: 'Đơn vị',
  fieldOrganizationPlaceholder: 'Ví dụ: Viện Nghiên cứu Đô thị',
  fieldNote: 'Ghi chú',
  fieldNotePlaceholder: 'Ghi chú thêm nếu có',
  btnSave: 'Lưu thay đổi',
  btnAdd: 'Thêm khách mời',
  btnCancel: 'Hủy',
  addSuccess: 'Đã thêm khách mời',
  editSuccess: 'Đã cập nhật thông tin khách mời',
  modalImportTitle: 'Nhập danh sách khách mời từ CSV',
  importGuide: 'Tệp CSV gồm các cột: Họ và tên, Email, Đơn vị, Ghi chú (tùy chọn). Tối đa 200 dòng.',
  importChooseFile: 'Chọn tệp CSV',
  importBtn: 'Tải lên danh sách',
  importMaxRowsError: 'Tệp có nhiều hơn 200 dòng. Vui lòng tách nhỏ tệp.',
  importResultSummary: (created: number, skipped: number) =>
    `Đã thêm thành công ${created} khách mời. Bỏ qua ${skipped} dòng.`,
  importSkippedTitle: 'Các dòng bị bỏ qua:',
  empty: 'Chưa có khách mời nào trong danh sách.',
  errorTitle: 'Không tải được danh sách khách mời',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
  statTotal: 'Tổng số khách mời',
  statInvited: 'Đã mời',
  statRegistered: 'Đã đăng ký',
  statAttended: 'Đã có mặt',
  statGiftReceived: 'Đã nhận quà',
} as const;

/** MH-22 — Thẻ Quà tặng sự kiện (docs/08 mục 7, BR-55). */
export const GIFTS_TAB_LABEL = {
  tabTitle: 'Quà tặng',
  statGiven: 'Đã phát',
  statRemaining: 'Còn lại',
  unlimited: 'Không giới hạn',
  searchPlaceholder: 'Tìm kiếm theo họ tên, đơn vị...',
  filterGuestOnly: 'Chỉ khách ngoài trường',
  colFullName: 'Họ và tên',
  colOrganization: 'Đơn vị',
  colType: 'Loại',
  colAttendance: 'Check-in',
  colGift: 'Quà tặng',
  colActions: 'Thao tác',
  typeGuest: 'Khách ngoài trường',
  typeInternal: 'Tài khoản trường',
  attPresent: 'Có mặt',
  attAbsent: 'Vắng',
  giftReceivedPrefix: 'Đã nhận lúc',
  giftReceivedBy: (nguoi: string) => `bởi ${nguoi}`,
  giftNotReceived: 'Chưa nhận',
  actionGive: 'Đánh dấu đã nhận',
  actionRevoke: 'Bỏ đánh dấu',
  giveSuccess: 'Đã đánh dấu phát quà',
  revokeSuccess: 'Đã bỏ đánh dấu phát quà',
  outOfGifts: 'Đã phát hết quà',
  notPresentLocked: 'Chưa check-in',
  selfLocked: 'Không thể tự phát quà cho mình',
  revokeModalTitle: 'Bỏ đánh dấu nhận quà',
  revokeReasonLabel: 'Lý do bỏ đánh dấu (tối thiểu 5 ký tự)',
  revokeReasonPlaceholder: 'Nhập lý do bỏ đánh dấu...',
  revokeConfirm: 'Bỏ đánh dấu',
  revokeCancel: 'Hủy',
  notEnabledTitle: 'Sự kiện chưa bật tính năng quà tặng',
  notEnabledDesc: 'Tính năng quà tặng chưa được kích hoạt cho sự kiện này.',
  empty: 'Không có người tham gia nào phù hợp.',
  errorTitle: 'Không tải được danh sách quà tặng',
  errorDescription: 'Chưa lấy được dữ liệu từ máy chủ. Bạn thử lại giúp nhé.',
} as const;


/** MH-23 (laptop) + MH-23b (dien thoai) — tram camera ghep bang ma QR (docs/09 muc 3). */
export const STATION_LABEL = {
  openButton: 'Trạm điện thoại',
  modalTitle: 'Trạm camera điện thoại',
  intro: 'Dùng điện thoại làm thêm một camera: chọn cửa, tạo mã, rồi quét mã bằng điện thoại. Điện thoại không cần đăng nhập.',
  directionLabel: 'Cửa',
  labelLabel: 'Tên trạm (không bắt buộc)',
  labelPlaceholder: 'Ví dụ: Cửa sau',
  create: 'Tạo mã QR',
  qrHint: (gio: string) => `Quét bằng camera điện thoại. Mã dùng một lần, hết hạn lúc ${gio}.`,
  qrExpired: 'Mã đã hết hạn — tạo mã mới.',
  listTitle: 'Các trạm của phiên này',
  empty: 'Chưa có trạm điện thoại nào.',
  online: 'Đang chạy',
  offline: 'Mất tín hiệu',
  revoke: 'Gỡ',
  revokeTitle: 'Gỡ trạm này?',
  revokeContent: 'Điện thoại đang chạy trạm sẽ dừng ngay. Muốn dùng lại thì tạo mã mới.',
  errorTitle: 'Không tải được danh sách trạm',

  // MH-23b — dien thoai
  pairing: 'Đang ghép trạm…',
  pairFailTitle: 'Không ghép được trạm',
  doorIn: 'CỬA VÀO',
  doorOut: 'CỬA RA',
  revokedTitle: 'Trạm đã bị gỡ',
  revokedDesc: 'Người quản lý đã gỡ trạm này. Muốn chạy tiếp thì nhờ ban tổ chức tạo mã mới.',
  endedTitle: 'Phiên check-in đã kết thúc',
  endedDesc: 'Camera đã dừng. Cảm ơn bạn đã hỗ trợ.',
  reloadHint: 'Mã trạm chỉ giữ trong trang này — tải lại trang thì phải quét mã mới.',
} as const;
