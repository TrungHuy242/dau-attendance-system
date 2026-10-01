import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ROLE } from '@/shared/constants/roles';
import type { ClassSection, User } from '@/shared/schemas';
import { useAuthStore } from '@/shared/stores/authStore';
import { organizerKeys } from '@/features/organizer/api/queryKeys';
import { queryClient } from '../queryClient';

/**
 * CHONG RO CACHE GIUA HAI PHIEN.
 *
 * Loi that, phat hien ngay 21/09/2026 khi chup man hinh S-20: dang xuat giang
 * vien A roi dang nhap giang vien B thi thanh tren ghi ten B nhung noi dung la
 * du lieu cua A. 112 test luc do khong bat duoc va se khong bao gio bat duoc,
 * vi day khong phai loi cua mot ham nao ca — no la hau qua cua viec `queryClient`
 * song lau hon phien dang nhap.
 *
 * Hai lop chan, moi lop mot test rieng, de pha lop nao la biet ngay lop do hong:
 *   (2) don cache khi user.id doi   -> CACHE-01, CACHE-02
 *   (3) gan user.id vao dau khoa    -> CACHE-03, CACHE-04
 */

const GV_A: User = {
  id: 'u-gv-01',
  fullName: 'Nguyễn Hữu Giảng',
  email: 'gv.nguyen@dau.edu.vn',
  roles: [ROLE.PARTICIPANT, ROLE.ORGANIZER],
  isActive: true,
  mustChangePassword: false,
  createdAt: '2026-08-01T08:05:00+07:00',
};

const GV_B: User = {
  id: 'u-gv-03',
  fullName: 'Võ Thị Mỹ Duyên',
  email: 'gv.moi@dau.edu.vn',
  roles: [ROLE.PARTICIPANT, ROLE.ORGANIZER],
  isActive: true,
  mustChangePassword: false,
  createdAt: '2026-09-15T08:00:00+07:00',
};

/** Danh sach lop cua A — thu TUYET DOI khong duoc xuat hien khi B dang nhap. */
const LOP_CUA_A = [
  {
    id: 'cls-03',
    code: 'TTNT2026.01',
    name: 'Nhập môn Trí tuệ nhân tạo',
    credits: 3,
    lecturerId: GV_A.id,
    lecturerName: GV_A.fullName,
    studentCount: 40,
  },
] satisfies ClassSection[];

/** Lop cua B — ket qua dung ma B phai nhan duoc. */
const LOP_CUA_B = [] satisfies ClassSection[];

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
    dangNhap(GV_A);
    queryClient.setQueryData(organizerKeys.classSections(), LOP_CUA_A);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(1);

    dangXuat();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);

    dangNhap(GV_B);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  it('CACHE-02: doi thang sang nguoi khac, khong qua dang xuat -> van don', () => {
    dangNhap(GV_A);
    queryClient.setQueryData(organizerKeys.classSections(), LOP_CUA_A);

    // Khong goi clearSession(): chi thay doi tuong user. Moc phai bam vao
    // su thay doi user.id chu khong vao loi goi clearSession().
    dangNhap(GV_B);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  it('CACHE-06: dat loi nhan mot minh KHONG don cache (user.id khong doi)', () => {
    dangNhap(GV_A);
    queryClient.setQueryData(organizerKeys.classSections(), LOP_CUA_A);

    useAuthStore.getState().setNotice('Mật khẩu đã được đổi, vui lòng đăng nhập lại');

    expect(queryClient.getQueryData(organizerKeys.classSections())).toEqual(LOP_CUA_A);
  });

  it('CACHE-07: dung chuoi cua S-02 (dat loi nhan -> don phien) van don sach cache', () => {
    dangNhap(GV_A);
    queryClient.setQueryData(organizerKeys.classSections(), LOP_CUA_A);

    // Y het `ChangePasswordPage.onSuccess`.
    useAuthStore.getState().setNotice('Mật khẩu đã được đổi, vui lòng đăng nhập lại');
    useAuthStore.getState().clearSession();

    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    // Loi nhan phai SONG SOT qua `clearSession`, neu khong trang dang nhap khong
    // giai thich duoc vi sao nguoi dung bi day ra day.
    expect(useAuthStore.getState().notice).toBeTruthy();
  });

  it('CACHE-02b: cung mot nguoi dung, cache KHONG bi don oan', () => {
    dangNhap(GV_A);
    queryClient.setQueryData(organizerKeys.classSections(), LOP_CUA_A);

    // Lam moi access token (interceptor refresh) — nguoi dung khong doi.
    useAuthStore.setState({ accessToken: 'token-moi-sau-refresh' });

    expect(queryClient.getQueryData(organizerKeys.classSections())).toEqual(LOP_CUA_A);
  });
});

describe('Lop 2 — khoa cache gan user.id', () => {
  it('CACHE-03: du lieu cua A con sot lai cung khong lot sang khoa cua B', () => {
    dangNhap(GV_A);
    const khoaA = organizerKeys.classSections();

    dangNhap(GV_B);
    const khoaB = organizerKeys.classSections();

    // Gia dinh xau nhat: lop chan thu nhat hong, du lieu cua A van nam trong cache.
    queryClient.setQueryData(khoaA, LOP_CUA_A);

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

    dangNhap(GV_A);
    const khoaA = organizerKeys.classSections();

    let thaKetQuaCuaA!: (v: ClassSection[]) => void;
    const requestCuaA = new Promise<ClassSection[]>((resolve) => {
      thaKetQuaCuaA = resolve;
    });
    const cuaA = cacheTran
      .fetchQuery({ queryKey: khoaA, queryFn: () => requestCuaA })
      .catch(() => undefined);

    // Nguoi dung doi TRONG LUC request cua A con dang bay.
    dangNhap(GV_B);
    const khoaB = organizerKeys.classSections();
    const cuaB = cacheTran.fetchQuery({
      queryKey: khoaB,
      queryFn: () => Promise.resolve(LOP_CUA_B),
    });

    // Bay gio may chu moi tra ket qua cua A ve.
    thaKetQuaCuaA(LOP_CUA_A);

    const ketQuaB = await cuaB;
    await cuaA;
    await nhuongVongLap();

    expect(ketQuaB).not.toEqual(LOP_CUA_A);
    expect(ketQuaB).toEqual(LOP_CUA_B);
    expect(cacheTran.getQueryData(khoaB)).not.toEqual(LOP_CUA_A);

    cacheTran.clear();
  });

  it('CACHE-05: chua dang nhap co khoa rieng, khong trung voi phien nao', () => {
    const khoaKhach = organizerKeys.classSections();
    dangNhap(GV_A);
    const khoaA = organizerKeys.classSections();

    expect(khoaKhach).not.toEqual(khoaA);
    expect(khoaKhach).toContain('khach');
  });
});
