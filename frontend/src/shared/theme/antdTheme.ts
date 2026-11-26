import type { CSSProperties } from 'react';
import type { ThemeConfig } from 'antd';
import type { AlertConfig } from 'antd/es/config-provider/context';
import alertStyles from './alert.module.css';
import { FONT, FONT_SIZE, LINE_HEIGHT, PALETTE, RADIUS, SHADOW, SPACE, STROKE } from './tokens';

/**
 * Chieu cao thanh tieu de cua layout. Lo ra thanh hang so vi MH-23 can tinh "mot
 * khung nhin tru header" — chep so 56 sang do la hai noi phai nho cung doi.
 */
export const HEADER_HEIGHT = 56;

/**
 * Nạp token vào Ant Design v5. Nguồn chân lý là `design.md` cùng thư mục.
 * Component không được viết mã màu hay px rời — mọi giá trị đi qua đây.
 */
export const antdTheme: ThemeConfig = {
  token: {
    // Cobalt dieu chinh theo nhan dien DAU (30/09/2026): mau chinh la xanh DAU.
    colorPrimary: PALETTE.primary,
    colorSuccess: PALETTE.success,
    colorWarning: PALETTE.warning,
    colorError: PALETTE.error,
    // Mot mau xanh duy nhat (30/09/2026): info va lien ket deu la xanh DAU.
    colorInfo: PALETTE.primary,
    colorLink: PALETTE.primary,
    colorLinkHover: PALETTE.primaryHover,
    colorLinkActive: PALETTE.primaryActive,

    colorText: PALETTE.textPrimary,
    colorTextSecondary: PALETTE.textSecondary,
    colorTextTertiary: PALETTE.textTertiary,
    colorTextDescription: PALETTE.textTertiary,

    colorBgLayout: PALETTE.bgLayout,
    colorBgContainer: PALETTE.bgContainer,
    colorBgElevated: PALETTE.bgContainer,
    colorBorder: PALETTE.borderStrong,
    colorBorderSecondary: PALETTE.border,

    fontFamily: FONT.sans,
    fontFamilyCode: FONT.mono,
    fontSize: FONT_SIZE.base,
    fontSizeSM: FONT_SIZE.sm,
    fontSizeLG: FONT_SIZE.lg,
    fontSizeXL: FONT_SIZE.xl,
    fontSizeHeading1: FONT_SIZE.xxl,
    fontSizeHeading2: FONT_SIZE.xxl,
    fontSizeHeading3: FONT_SIZE.xl,
    fontSizeHeading4: FONT_SIZE.lg,
    fontSizeHeading5: FONT_SIZE.base,
    lineHeight: LINE_HEIGHT.body,
    lineHeightHeading3: LINE_HEIGHT.heading,
    lineHeightHeading4: LINE_HEIGHT.heading,

    borderRadius: RADIUS.base,
    borderRadiusSM: RADIUS.sm,
    borderRadiusLG: RADIUS.lg,

    // Cobalt cấm bóng tạo chiều sâu. Chiều sâu đến từ hairline 1px.
    boxShadow: SHADOW.subtle,
    boxShadowSecondary: SHADOW.overlay,
    boxShadowTertiary: SHADOW.subtle,

    padding: SPACE.base,
    paddingLG: SPACE.lg,
    paddingSM: SPACE.md,
    paddingXS: SPACE.sm,
    margin: SPACE.base,
    marginLG: SPACE.lg,
    marginSM: SPACE.md,
    marginXS: SPACE.sm,

    controlHeight: 34,
    wireframe: false,
  },

  components: {
    Layout: {
      bodyBg: PALETTE.bgLayout,
      // Header mang nhan dien DAU (design.md muc 2.0). MH-23 dung chung header.
      headerBg: PALETTE.dauBlue,
      siderBg: PALETTE.bgContainer,
      headerHeight: HEADER_HEIGHT,
      headerPadding: `0 ${SPACE.base}px`,
    },
    Menu: {
      itemBg: PALETTE.bgContainer,
      itemSelectedBg: PALETTE.primaryBg,
      itemSelectedColor: PALETTE.primary,
      itemHoverBg: PALETTE.bgHover,
      itemColor: PALETTE.textSecondary,
      itemBorderRadius: RADIUS.base,
      itemMarginInline: SPACE.sm,
    },
    Table: {
      headerBg: PALETTE.bgMuted,
      headerColor: PALETTE.textSecondary,
      headerSplitColor: PALETTE.border,
      borderColor: PALETTE.border,
      rowHoverBg: PALETTE.bgHover,
      cellPaddingBlock: SPACE.md,
      cellPaddingInline: SPACE.base,
    },
    Card: {
      colorBorderSecondary: PALETTE.border,
      headerBg: 'transparent',
      paddingLG: SPACE.lg,
    },
    Button: {
      primaryShadow: SHADOW.none,
      defaultShadow: SHADOW.none,
      dangerShadow: SHADOW.none,
      colorPrimaryHover: PALETTE.primaryHover,
      colorPrimaryActive: PALETTE.primaryActive,
      fontWeight: 500,
    },
    Input: {
      activeBorderColor: PALETTE.primary,
      hoverBorderColor: PALETTE.borderStrong,
      activeShadow: SHADOW.none,
    },
    Select: { optionSelectedBg: PALETTE.primaryBg },
    Tag: { defaultBg: PALETTE.slateBg, defaultColor: PALETTE.textSecondary },
    Modal: { contentBg: PALETTE.bgContainer, headerBg: PALETTE.bgContainer },
    Tooltip: { colorBgSpotlight: PALETTE.textPrimary },
    Statistic: { contentFontSize: FONT_SIZE.xxl },
    /**
     * Alert info: nen TRUNG TINH, vien hairline — khong to ca khoi bang mau chinh
     * (ngan sach mau chinh < 5%, design.md muc 2.3). Mau info chi con o icon va vach
     * trai, xem `alertConfig` ben duoi. Chot 25/09/2026 sau audit man ket qua.
     */
    Alert: {
      colorInfoBg: PALETTE.bgContainer,
      colorInfoBorder: PALETTE.border,
    },
  },
};

/**
 * Vach trai mau info cho Alert info — AntD khong co token cho vien mot canh, nen
 * gan class qua ConfigProvider (providers.tsx) va dua mau/do day vao bang bien CSS.
 * Class chi bat `.ant-alert-info`; success/warning/error giu nguyen.
 */
export const alertConfig: AlertConfig = {
  className: alertStyles.edge,
  style: {
    '--dau-alert-info-edge': PALETTE.dauBlue,
    '--dau-alert-edge-width': `${STROKE.edge}px`,
  } as CSSProperties,
};

/**
 * Cong tac chon trang thai (vd. Cua VAO / Cua RA o MH-23, docs/09): design.md muc 2 — "o chon / cong tac bat"
 * dung primary + primaryBg, KHONG do bong. Ap CUC BO qua ConfigProvider, khong doi Segmented toan app
 * (bo loc o MH-24 giu kieu cu).
 */
export const congTacTheme: ThemeConfig = {
  components: {
    Segmented: {
      itemSelectedBg: PALETTE.primaryBg,
      itemSelectedColor: PALETTE.primary,
      boxShadowTertiary: 'none',
    },
  },
};
