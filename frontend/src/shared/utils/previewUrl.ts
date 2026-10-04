/**
 * Mot "o" giu DUNG MOT object URL cho anh xem truoc — MH-31 (BR-30), chot 24/09/2026.
 *
 * Vi sao co anh xem truoc: embedding tao tu KHUNG HINH DA CHUP, khong phai tu
 * hinh truc tiep. Bam xac nhan khi nhin hinh truc tiep la xac minh nguoi dang
 * dung do, chua xac minh thu di vao ho so. Ho so phai la dung khung nguoi gui da xem (BR-30).
 *
 * Rang buoc:
 * - Anh CHI nam trong bo nho duoi dang object URL. Khong localStorage, khong
 *   sessionStorage, khong gui lai len may chu.
 * - Moi luc chi mot URL. Dat URL moi (chup lai) la thu hoi URL cu truoc.
 * - Thu hoi ngay khi: xac nhan, huy, chup lai, roi trang.
 *
 * Nhan `create`/`revoke` qua tham so de test duoc ma khong can trinh duyet.
 */
export interface PreviewSlot {
  /** Dat anh moi, thu hoi anh cu (neu co). Tra URL moi. */
  set(blob: Blob): string;
  /** Thu hoi anh hien tai (neu co). Goi nhieu lan khong sao. */
  clear(): void;
  readonly current: string | null;
}

export interface ObjectUrlApi {
  create: (blob: Blob) => string;
  revoke: (url: string) => void;
}

const API_TRINH_DUYET: ObjectUrlApi = {
  create: (blob) => URL.createObjectURL(blob),
  revoke: (url) => URL.revokeObjectURL(url),
};

export function createPreviewSlot(api: ObjectUrlApi = API_TRINH_DUYET): PreviewSlot {
  let hienTai: string | null = null;

  return {
    set(blob) {
      if (hienTai) api.revoke(hienTai);
      hienTai = api.create(blob);
      return hienTai;
    },
    clear() {
      if (!hienTai) return;
      api.revoke(hienTai);
      hienTai = null;
    },
    get current() {
      return hienTai;
    },
  };
}
