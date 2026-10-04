import { useSyncExternalStore } from 'react';

/**
 * Theo doi mot media query. Doc DONG BO ngay lan render dau — khac `Grid.useBreakpoint`
 * cua AntD (lan dau tra rong roi moi cap nhat trong effect): o man check-in, mot lan render
 * sai bo cuc la camera bi gan vao cay DOM khac roi bat lai.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (doi) => {
      const mq = window.matchMedia(query);
      mq.addEventListener('change', doi);
      return () => mq.removeEventListener('change', doi);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
