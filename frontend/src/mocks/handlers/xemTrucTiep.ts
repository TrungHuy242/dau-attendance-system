import { ws } from 'msw';
import { ACCESS_TOKEN_PREFIX } from '../session';
import { tramConHieuLuc } from './tram';

/**
 * Luong hinh xem truc tiep tram -> man quan ly (docs/09 muc 3.6, BR-78) — mock bang WebSocket cua MSW.
 *
 * Moi tab co CSDL mock rieng, nen e2e gia lap "dien thoai" NGAY TRONG TRANG (mo WebSocket toi duong tram, gui anh) —
 * luong that hai thiet bi da phu o pytest tests/test_xem_truc_tiep.py. Khop backend: tin dau la token, sai thi dong
 * 4403 / 4401; khung toi man quan ly = 36 byte ma tram + anh.
 */
const dauTram = ws.link(/\/api\/ws\/stations\/preview$/);
const dauQuanLy = ws.link(/\/api\/ws\/sessions\/[^/]+\/preview$/);

const docJson = (data: unknown): Record<string, unknown> | null => {
  if (typeof data !== 'string') return null;
  try {
    const v = JSON.parse(data) as unknown;
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

async function sangBuffer(data: unknown): Promise<ArrayBuffer | null> {
  if (data instanceof ArrayBuffer) return data;
  if (data instanceof Blob) return data.arrayBuffer();
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice().buffer;
  return null;
}

export const xemTrucTiepHandlers = [
  dauTram.addEventListener('connection', ({ client }) => {
    let tram: { id: string; sessionId: string } | undefined;
    client.addEventListener('message', (e) => {
      const tin = docJson(e.data);
      if (!tram) {
        tram = typeof tin?.stationToken === 'string' ? tramConHieuLuc(tin.stationToken) : undefined;
        if (!tram) client.close(4403, 'Trạm không hợp lệ');
        else client.send(JSON.stringify({ ok: true }));
        return;
      }
      const t = tram;
      void sangBuffer(e.data).then((anh) => {
        // N12: luon xac nhan tung khung (khop backend) — dien thoai cho "k" moi gui khung ke.
        client.send('k');
        if (!anh) return;
        const goi = new Uint8Array(36 + anh.byteLength);
        goi.set(new TextEncoder().encode(t.id.padEnd(36).slice(0, 36)), 0);
        goi.set(new Uint8Array(anh), 36);
        for (const c of dauQuanLy.clients) {
          if (c.url.pathname.includes(`/sessions/${t.sessionId}/`)) c.send(goi.buffer);
        }
      });
    });
  }),

  dauQuanLy.addEventListener('connection', ({ client }) => {
    let daXacThuc = false;
    client.addEventListener('message', (e) => {
      if (daXacThuc) return;
      const tin = docJson(e.data);
      if (typeof tin?.accessToken !== 'string' || !tin.accessToken.startsWith(ACCESS_TOKEN_PREFIX)) {
        client.close(4401, 'Phiên đăng nhập hết hạn');
        return;
      }
      daXacThuc = true;
      client.send(JSON.stringify({ ok: true }));
    });
  }),
];
