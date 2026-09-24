import { useCallback, useEffect, useRef, useState } from 'react';
import { createPreviewSlot } from '@/shared/utils/previewUrl';

/**
 * Boc `createPreviewSlot` cho React: giu URL trong state de ve `<img>`, va THU
 * HOI khi component unmount — duong "roi trang" trong bon duong bat buoc.
 *
 * Ba duong con lai (xac nhan, huy, chup lai) do noi goi goi `set`/`clear`.
 */
export function usePreviewUrl() {
  const oRef = useRef(createPreviewSlot());
  const [url, setUrl] = useState<string | null>(null);

  const set = useCallback((blob: Blob) => setUrl(oRef.current.set(blob)), []);
  const clear = useCallback(() => {
    oRef.current.clear();
    setUrl(null);
  }, []);

  useEffect(() => {
    const o = oRef.current;
    return () => o.clear();
  }, []);

  return { url, set, clear };
}
