import { Flex } from 'antd';
import logo from '@/assets/logo-dau.png';
import { LOGO_READABLE_ON_BLUE, SCHOOL_NAME } from '@/shared/constants/brand';
import { FONT_SIZE, PALETTE, SPACE } from '@/shared/theme/tokens';

/** Cao logo tren header — vua thanh 56px, khong phong to hon anh goc 52px. */
const LOGO_HEIGHT = 40;

/**
 * Nhan dien DAU tren header (design.md muc 2.0) — bo cuc giong cong truong: logo ben
 * trai, dat THANG tren nen xanh DAU, khong co tam nen sau logo.
 *
 * `neutral`: header trung tinh cua S-23. Logo chu trang se chim tren nen sang, nen chi
 * hien ten truong bang chu toi.
 * Dong chu ten truong tren nen xanh chi hien khi logo khong doc duoc tren xanh
 * (`LOGO_READABLE_ON_BLUE`) — logo da co ten truong, khong lap lai.
 */
export function BrandMark({ neutral = false }: { neutral?: boolean }) {
  if (neutral) {
    return <span style={{ color: PALETTE.textSecondary, fontSize: FONT_SIZE.sm, fontWeight: 600 }}>{SCHOOL_NAME}</span>;
  }
  return (
    <Flex gap={SPACE.md} align="center" style={{ minWidth: 0 }}>
      <img src={logo} alt={`Logo ${SCHOOL_NAME}`} height={LOGO_HEIGHT} style={{ display: 'block', width: 'auto' }} />
      {LOGO_READABLE_ON_BLUE ? null : (
        <span style={{ color: PALETTE.onDauBlue, fontSize: FONT_SIZE.base, fontWeight: 600, whiteSpace: 'nowrap' }}>
          {SCHOOL_NAME}
        </span>
      )}
    </Flex>
  );
}
