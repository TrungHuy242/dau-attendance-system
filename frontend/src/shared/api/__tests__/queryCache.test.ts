import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ROLE } from '@/shared/constants/roles';
import type { Event, User } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { organizerKeys } from '@/features/organizer/api/queryKeys';
import { queryClient } from '../queryClient';

/**
 * CHONG RO CACHE GIUA HAI PHIEN.
 *
 * Loi that, phat hien ngay 21/09/2026 khi chup man hinh danh sach cua nguoi quan ly: dang
 * xuat nguoi A roi dang nhap nguoi B thi thanh tren ghi ten B nhung noi dung la
 * du lieu cua A. 112 test luc do khong bat duoc va se khong bao gio bat duoc,
 * vi day khong phai loi cua mot ham nao ca — no la hau qua cua viec `queryClient`
 * song lau hon phien dang nhap.
 *
 * Hai lop chan, moi lop mot test rieng, de pha lop nao la biet ngay lop do hong:
 *   (2) don cache khi user.id doi   -> CACHE-01, CACHE-02
 *   (3) gan user.id vao dau khoa    -> CACHE-03, CACHE-04
 */

const QL_A: User = {
  id: 'u-gv-01',
  fullName: 'Nguyễn Hữu Giảng',
  email: 'quanly.nguyen@dau.edu.vn',
  roles: [ROLE.PARTICIPANT, ROLE.ORGANIZER],
  organization: 'Khoa Kiến trúc',
  studentCode: null,
  emailVerified: true,
  isActive: true,
  mustChangePassword: false,
  hasPassword: true,
  isGuest: false,
  createdAt: '2026-08-01T08:05:00+07:00',
};

const QL_B: User = {
  id: 'u-gv-03',
  fullName: 'Võ Thị Mỹ Duyên',
  email: 'quanly.moi@dau.edu.vn',
  roles: [ROLE.PARTICIPANT, ROLE.ORGANIZER],
  organization: 'Khoa Kiến trúc',
  studentCode: null,
  emailVerified: true,
  isActive: true,
  mustChangePassword: false,
  hasPassword: true,
  isGuest: false,
  createdAt: '2026-09-15T08:00:00+07:00',
};

/** Su kien cua A — thu TUYET DOI khong duoc xuat hien khi B dang nhap. */
const SK_CUA_A = [
  {
    id: 'ev-01',
    code: 'SK-2026-001',
    name: 'Hội thảo Kiến trúc xanh',
    description: '',
    startsAt: '2026-10-04T08:00:00+07:00',
    endsAt: '2026-10-04T11:00:00+07:00',
    venueName: 'Hội trường A',
    venueType: 'INDOOR',
    capacity: null,
    registrationDeadline: '2026-10-04T08:00:00+07:00',
    audience: 'PUBLIC',
    status: 'ONGOING',
    publishedAt: '2026-09-20T08:00:00+07:00',
    organizerId: QL_A.id,
    organizerName: QL_A.fullName,
    registeredCount: 45,
    checkinSession: { id: 'ses-01', status: 'OPEN' },
    createdAt: '2026-09-15T08:00:00+07:00',
    myAccess: 'LEAD',
    hasGifts: false,
    giftQuantity: null,
    minPresencePercent: null,
    registrationForm: null,
  },
] satisfies Event[];

/** Su kien cua B — ket qua dung ma B phai nhan duoc. */
const SK_CUA_B = [] satisfies Event[];

const dangNhap = (user: User) =>
  useAuthStore.setState({ user, accessToken: `token-${user.id}`, isBootstrapping: false });

const dangXuat = () =>
  useAuthStore.setState({ user: null, accessToken: null, isBootstrapping: false });

/** Cho microtask chay het, de cac Promise dang treo kip settle. */
const nhuongVongLap = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  queryClient.clear();
  useAuthStore.setState({ user: null, accessToken: null, isBootstrapping: true });
});

afterEach(() => {
  queryClient.clear();
});

// ---------------------------------------------------------------------------

describe('Lop 1 — don cache khi doi nguoi dung', () => {
  it('CACHE-01: dang xuat roi dang nhap nguoi khac -> cache rong sach', () => {
    dangNhap(QL_A);
    queryClient.setQueryData(organizerKeys.myEvents(), SK_CUA_A);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(1);

    dangXuat();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);

    dangNhap(QL_B);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  it('CACHE-02: doi thang sang nguoi khac, khong qua dang xuat -> van don', () => {
    dangNhap(QL_A);
    queryClient.setQueryData(organizerKeys.myEvents(), SK_CUA_A);

    // Khong goi clearSession(): chi thay doi tuong user. Moc phai bam vao
    // su thay doi user.id chu khong vao loi goi clearSession().
    dangNhap(QL_B);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  it('CACHE-06: dat loi nhan mot minh KHONG don cache (user.id khong doi)', () => {
    dangNhap(QL_A);
    queryClient.setQueryData(organizerKeys.myEvents(), SK_CUA_A);

    useAuthStore.getState().setNotice('Mật khẩu đã được đổi, vui lòng đăng nhập lại');

    expect(queryClient.getQueryData(organizerKeys.myEvents())).toEqual(SK_CUA_A);
  });

  it('CACHE-07: dung chuoi cua man doi mat khau MH-04 (dat loi nhan -> don phien) van don sach cache', () => {
    dangNhap(QL_A);
    queryClient.setQueryData(organizerKeys.myEvents(), SK_CUA_A);

    // Y het `ChangePasswordPage.onSuccess`.
    useAuthStore.getState().setNotice('Mật khẩu đã được đổi, vui lòng đăng nhập lại');
    useAuthStore.getState().clearSession();

    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    // Loi nhan phai SONG SOT qua `clearSession`, neu khong trang dang nhap khong
    // giai thich duoc vi sao nguoi dung bi day ra day.
    expect(useAuthStore.getState().notice).toBeTruthy();
  });

  it('CACHE-02b: cung mot nguoi dung, cache KHONG bi don oan', () => {
    dangNhap(QL_A);
    queryClient.setQueryData(organizerKeys.myEvents(), SK_CUA_A);

    // Lam moi access token (interceptor refresh) — nguoi dung khong doi.
    useAuthStore.setState({ accessToken: 'token-moi-sau-refresh' });

    expect(queryClient.getQueryData(organizerKeys.myEvents())).toEqual(SK_CUA_A);
  });
});

describe('Lop 2 — khoa cache gan user.id', () => {
  it('CACHE-03: du lieu cua A con sot lai cung khong lot sang khoa cua B', () => {
    dangNhap(QL_A);
    const khoaA = organizerKeys.myEvents();

    dangNhap(QL_B);
    const khoaB = organizerKeys.myEvents();

    // Gia dinh xau nhat: lop chan thu nhat hong, du lieu cua A van nam trong cache.
    queryClient.setQueryData(khoaA, SK_CUA_A);

    expect(khoaA).not.toEqual(khoaB);
    expect(queryClient.getQueryData(khoaB)).toBeUndefined();
  });

  it('CACHE-04 (ca dua): response dang bay cua A khong duoc tra cho B', async () => {
    /**
     * Test nay do RIENG lop chan thu hai. Dung mot QueryClient KHONG gan moc
     * don cache, vi neu de lop chan thu nhat chay thi no don sach cache va test
     * se xanh ke ca khi khoa quen gan user.id — tuc khong con do duoc gi.
     *
     * Co che ro ri that: TanStack Query gop request theo KHOA. Neu hai phien
     * sinh ra cung mot khoa, B goi fetch trong luc request cua A con dang bay
     * se duoc noi thang vao promise cua A va nhan ve du lieu cua A.
     */
    const cacheTran = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    dangNhap(QL_A);
    const khoaA = organizerKeys.myEvents();

    let thaKetQuaCuaA!: (v: Event[]) => void;
    const requestCuaA = new Promise<Event[]>((resolve) => {
      thaKetQuaCuaA = resolve;
    });
    const cuaA = cacheTran
      .fetchQuery({ queryKey: khoaA, queryFn: () => requestCuaA })
      .catch(() => undefined);

    // Nguoi dung doi TRONG LUC request cua A con dang bay.
    dangNhap(QL_B);
    const khoaB = organizerKeys.myEvents();
    const cuaB = cacheTran.fetchQuery({
      queryKey: khoaB,
      queryFn: () => Promise.resolve(SK_CUA_B),
    });

    // Bay gio may chu moi tra ket qua cua A ve.
    thaKetQuaCuaA(SK_CUA_A);

    const ketQuaB = await cuaB;
    await cuaA;
    await nhuongVongLap();

    expect(ketQuaB).not.toEqual(SK_CUA_A);
    expect(ketQuaB).toEqual(SK_CUA_B);
    expect(cacheTran.getQueryData(khoaB)).not.toEqual(SK_CUA_A);

    cacheTran.clear();
  });

  it('CACHE-05: chua dang nhap co khoa rieng, khong trung voi phien nao', () => {
    const khoaKhach = organizerKeys.myEvents();
    dangNhap(QL_A);
    const khoaA = organizerKeys.myEvents();

    expect(khoaKhach).not.toEqual(khoaA);
    expect(khoaKhach).toContain('khach');
  });
});
