import { describe, expect, it } from 'vitest';
import { createPreviewSlot, type ObjectUrlApi } from '../previewUrl';

/** API gia: ghi lai moi URL da cap va da thu hoi. */
function taoApiGia() {
  let dem = 0;
  const daCap: string[] = [];
  const daThuHoi: string[] = [];
  const api: ObjectUrlApi = {
    create: () => {
      const url = `blob:gia-${(dem += 1)}`;
      daCap.push(url);
      return url;
    },
    revoke: (url) => daThuHoi.push(url),
  };
  /** URL da cap ma CHUA thu hoi — phai rong sau moi duong ket thuc. */
  const conSong = () => daCap.filter((u) => !daThuHoi.includes(u));
  return { api, daCap, daThuHoi, conSong };
}

const anh = () => new Blob(['x'], { type: 'image/jpeg' });

/**
 * Bon duong thu hoi object URL cua anh xem truoc MH-31 (BR-30).
 *
 * Phu: LOGIC cua o giu URL. KHONG phu: viec man gui khuon mat co goi dung ham o
 * dung duong hay khong — phan do do bang Playwright (boc URL.createObjectURL /
 * revokeObjectURL trong trinh duyet that).
 */
describe('Anh xem truoc MH-31 — object URL bi thu hoi o ca 4 duong', () => {
  it('duong 1 — CHUP LAI: dat anh moi thu hoi ngay anh cu', () => {
    const g = taoApiGia();
    const o = createPreviewSlot(g.api);
    const dau = o.set(anh());
    const sau = o.set(anh());

    expect(g.daThuHoi).toEqual([dau]);
    expect(o.current).toBe(sau);
    expect(g.conSong()).toEqual([sau]);
  });

  it('duong 2 — XAC NHAN: thu hoi, khong con URL nao song', () => {
    const g = taoApiGia();
    const o = createPreviewSlot(g.api);
    o.set(anh());
    o.clear();

    expect(o.current).toBeNull();
    expect(g.conSong()).toEqual([]);
  });

  it('duong 3 — HUY: chup nhieu lan roi huy, khong sot URL nao', () => {
    const g = taoApiGia();
    const o = createPreviewSlot(g.api);
    o.set(anh());
    o.set(anh());
    o.set(anh());
    o.clear();

    expect(g.daCap).toHaveLength(3);
    expect(g.conSong()).toEqual([]);
  });

  it('duong 4 — ROI TRANG: don dep khi chua chup lan nao khong goi revoke thua', () => {
    const g = taoApiGia();
    const o = createPreviewSlot(g.api);
    o.clear();

    expect(g.daThuHoi).toEqual([]);
  });

  it('thu hoi hai lan (vd. xac nhan xong roi unmount) khong revoke trung', () => {
    const g = taoApiGia();
    const o = createPreviewSlot(g.api);
    const url = o.set(anh());
    o.clear();
    o.clear();

    expect(g.daThuHoi).toEqual([url]);
  });
});
