import { Flex } from 'antd';
import logo from '@/assets/logo-dau.png';
import { SCHOOL_NAME } from '@/shared/constants/brand';
import { FONT_SIZE, LINE_HEIGHT, PALETTE, RADIUS, SPACE } from '@/shared/theme/tokens';

interface Props {
  /** Be ngang anh logo (px). Anh goc 340×52, khong phong to hon kich thuoc goc. */
  logoWidth: number;
  /** Dong phu duoi ten truong, vd ten he thong. */
  subtitle?: string;
}

/**
 * Nhan dien DAU (design.md muc 2.0). Dat TREN nen do DAU — noi goi lo nen do.
 *
 * Logo la anh chu DO tren nen TRONG SUOT: dat thang len nen do se chim mat. Nen logo
 * luon nam tren mot tam nen sang (bgContainer, bo goc). Khong ve lai, khong to mau lai
 * logo — chi dung file anh chinh thuc `src/assets/logo-dau.png`.
 */
export function BrandMark({ logoWidth, subtitle }: Props) {
  return (
    <Flex vertical gap={SPACE.sm} align="flex-start">
      <div style={{ background: PALETTE.bgContainer, borderRadius: RADIUS.base, padding: SPACE.sm, lineHeight: 0 }}>
        <img src={logo} alt={`Logo ${SCHOOL_NAME}`} width={logoWidth} style={{ display: 'block', height: 'auto' }} />
      </div>
      <span style={{ color: PALETTE.onDauRed, fontSize: FONT_SIZE.sm, fontWeight: 600, lineHeight: LINE_HEIGHT.heading }}>
        {SCHOOL_NAME}
      </span>
      {subtitle ? <span style={{ color: PALETTE.onDauRed, fontSize: FONT_SIZE.xs }}>{subtitle}</span> : null}
    </Flex>
  );
}
