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
 * Dong chu ten truong tren nen xanh chi hien khi logo khong doc duoc tren xanh
 * (`LOGO_READABLE_ON_BLUE`) — logo da co ten truong, khong lap lai.
 */
export function BrandMark() {
  return (
    <Flex gap={SPACE.md} align="center" style={{ minWidth: 0 }}>
      <img
        src={logo}
        alt={`Logo ${SCHOOL_NAME}`}
        height={LOGO_HEIGHT}
        // Man hep: logo CO LAI theo cho trong (giu ti le), khong day avatar ra ngoai header.
        style={{ display: 'block', width: 'auto', maxWidth: '100%', objectFit: 'contain', objectPosition: 'left center', minWidth: 0 }}
      />
      {LOGO_READABLE_ON_BLUE ? null : (
        <span style={{ color: PALETTE.onDauBlue, fontSize: FONT_SIZE.base, fontWeight: 600, whiteSpace: 'nowrap' }}>
          {SCHOOL_NAME}
        </span>
      )}
    </Flex>
  );
}
