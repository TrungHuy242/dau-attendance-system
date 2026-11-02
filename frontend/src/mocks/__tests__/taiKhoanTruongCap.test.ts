import { describe, expect, it } from 'vitest';
import { authResponseSchema, paginatedSchema, userImportResultSchema, userSchema } from '@/shared/schemas';
import { ADMIN, QL_CHINH, SV, api, dungMayChu, goi, login } from './mayChu';

dungMayChu();

/** Tai khoan do nha truong cap (docs/06, BR-44..BR-48) — mock khop backend tests/test_tai_khoan_truong_cap.py. */

const dangNhap = (identifier: string, password: string) =>
  api('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier, password }) });
const trangUser = paginatedSchema(userSchema);
const LY_DO = 'Phòng đào tạo cấp tài khoản khóa 2022';
const dong = (them: Record<string, unknown> = {}) => ({
  fullName: 'Lê Văn An',
  email: 'an.le@dau.edu.vn',
  organization: 'Khoa Kiến trúc',
  studentCode: '2251220001',
  ...them,
});
const cau = async (r: Response) => ((await r.json()) as { message: string }).message;

describe('BR-47 — sinh vien CHI dang nhap bang MSSV', () => {
  it('MSSV vao duoc; email cua sinh vien, sai mat khau, MSSV khong co -> cung mot cau', async () => {
    const qtv = await login(ADMIN);
    const sv = trangUser.parse(await (await goi(qtv.accessToken, `/users?search=${SV}`)).json()).items[0]!;
    expect(sv.studentCode).toBeTruthy();

    const theoMssv = await dangNhap(sv.studentCode!, '123456');
    expect(theoMssv.status).toBe(200);
    expect(authResponseSchema.parse(await theoMssv.json()).user.id).toBe(sv.id);

    const bangEmail = await dangNhap(SV, '123456');
    const saiMk = await dangNhap(sv.studentCode!, 'sai-mat-khau');
    const khongCo = await dangNhap('2299999999', '123456');
    expect([bangEmail.status, saiMk.status, khongCo.status]).toEqual([401, 401, 401]);
    const c = await cau(bangEmail);
    expect(await cau(saiMk)).toBe(c);
    expect(await cau(khongCo)).toBe(c);
  });

  it('tai khoan khong co MSSV (quan tri, can bo) van dang nhap bang email', async () => {
    expect((await dangNhap(ADMIN, '123456')).status).toBe(200);
    expect((await dangNhap(QL_CHINH, '123456')).status).toBe(200);
  });
});

describe('BR-45, BR-46 — tao le', () => {
  it('co MSSV -> mat khau ban dau = MSSV, bat doi lan dau, chi dang nhap bang MSSV', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await goi(accessToken, '/users', 'POST', { ...dong({ email: 'binh.tran@dau.edu.vn', studentCode: '2251220002' }), roles: ['PARTICIPANT'], reason: LY_DO });
    expect(res.status).toBe(201);
    const tao = (await res.json()) as { studentCode: string; temporaryPassword: string; mustChangePassword: boolean };
    expect(tao.studentCode).toBe('2251220002');
    expect(tao.temporaryPassword).toBe('2251220002');
    expect(tao.mustChangePassword).toBe(true);

    const vao = authResponseSchema.parse(await (await dangNhap('2251220002', '2251220002')).json());
    expect((await goi(vao.accessToken, '/me/registrations')).status).toBe(403);
    expect((await dangNhap('binh.tran@dau.edu.vn', '2251220002')).status).toBe(401);
  });

  it('KHONG doan MSSV tu email; MSSV da co tai khoan -> 409', async () => {
    const { accessToken } = await login(ADMIN);
    const tao = (them: Record<string, unknown>) => goi(accessToken, '/users', 'POST', { ...dong(), roles: ['PARTICIPANT'], reason: LY_DO, ...them });
    const khongMssv = await tao({ email: 'giang_2251220003@dau.edu.vn', studentCode: undefined });
    expect(((await khongMssv.json()) as { studentCode: string | null }).studentCode).toBeNull();
    expect((await tao({})).status).toBe(201);
    expect((await tao({ email: 'khac@dau.edu.vn' })).status).toBe(409);
  });
});

describe('BR-48 — nhap danh sach CSV', () => {
  it('duong man hinh: nhap -> danh sach tim theo MSSV -> dong tu phan hoi -> dang nhap bang MSSV', async () => {
    const { accessToken } = await login(ADMIN);
    const res = await goi(accessToken, '/users/import', 'POST', {
      rows: [dong(), dong({ fullName: 'Phạm Cường', email: 'cuong.pham@dau.edu.vn', studentCode: '2251220003' })],
      reason: LY_DO,
    });
    expect(res.status).toBe(201);
    expect(userImportResultSchema.parse(await res.json())).toEqual({ created: 2, skipped: [] });

    const hang = trangUser.parse(await (await goi(accessToken, '/users?search=2251220003')).json()).items;
    expect(hang).toHaveLength(1);
    expect(hang[0]!.email).toBe('cuong.pham@dau.edu.vn');
    expect(hang[0]!.mustChangePassword).toBe(true);
    expect((await dangNhap(hang[0]!.studentCode!, '2251220003')).status).toBe(200);
  });

  it('mot dong sai -> 400 theo SO DONG, khong tao dong nao; nhap lai -> email da co bi bo qua', async () => {
    const { accessToken } = await login(ADMIN);
    const truoc = trangUser.parse(await (await goi(accessToken, '/users')).json()).total;
    const sai = await goi(accessToken, '/users/import', 'POST', {
      rows: [dong(), dong({ email: 'x@gmail.com', studentCode: '2251220005' }), dong({ email: 'y@dau.edu.vn', studentCode: null })],
      reason: LY_DO,
    });
    expect(sai.status).toBe(400);
    const loi = ((await sai.json()) as { details: Record<string, string> }).details;
    expect(loi).toEqual({ '3': 'Email phải thuộc @dau.edu.vn', '4': 'Thiếu MSSV' });
    expect(trangUser.parse(await (await goi(accessToken, '/users')).json()).total).toBe(truoc);

    expect((await goi(accessToken, '/users/import', 'POST', { rows: [dong()], reason: LY_DO })).status).toBe(201);
    const lan2 = await goi(accessToken, '/users/import', 'POST', {
      rows: [dong(), dong({ fullName: 'Mới', email: 'moi@dau.edu.vn', studentCode: '2251220010' })],
      reason: LY_DO,
    });
    expect(userImportResultSchema.parse(await lan2.json())).toEqual({ created: 1, skipped: [{ row: 2, email: 'an.le@dau.edu.vn' }] });
  });

  it('khong phai quan tri vien -> 403', async () => {
    const { accessToken } = await login(SV);
    expect((await goi(accessToken, '/users/import', 'POST', { rows: [dong()], reason: LY_DO })).status).toBe(403);
  });
});
