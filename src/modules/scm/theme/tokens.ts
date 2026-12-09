/**
 * SCM module theme tokens.
 * Applied ONLY via the ConfigProvider wrapper in ScmThemeProvider —
 * the E-commerce app is untouched.
 *
 * NOTE: Exact hex values extracted from the K.Mikedem ERP screenshot.
 * Replace the REPLACE comments below once the exact values are confirmed.
 */
import type { ThemeConfig } from 'antd';

/** Primary deep royal/navy blue — from the ERP screenshot */
export const COLOR_PRIMARY = '#0B3C9E';

/** Page background light blue-grey */
export const COLOR_BG_PAGE = '#EEF2F8';

/** White container background */
export const COLOR_BG_CARD = '#FFFFFF';

/** Active nav pill background */
export const COLOR_NAV_PILL_BG = '#E6EDFC';

/** Active nav pill text */
export const COLOR_NAV_PILL_TEXT = '#0B3C9E';

/** Dark navy-grey for primary text */
export const COLOR_TEXT_PRIMARY = '#1A2340';

/** Secondary grey text */
export const COLOR_TEXT_SECONDARY = '#6B7A99';

/** Light border */
export const COLOR_BORDER = '#E4E8F0';

/** Font family — matches ERP; falls back safely */
export const FONT_FAMILY = "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif";

/** Semantic colour aliases used in component styles — import these instead of raw hex. */
export const C = {
  primary:   COLOR_PRIMARY,         // #0B3C9E
  bg:        COLOR_BG_PAGE,         // #EEF2F8
  card:      COLOR_BG_CARD,         // #FFFFFF
  pill:      COLOR_NAV_PILL_BG,     // #E6EDFC
  textMain:  COLOR_TEXT_PRIMARY,    // #1A2340
  textSub:   COLOR_TEXT_SECONDARY,  // #6B7A99
  border:    COLOR_BORDER,          // #E4E8F0
  success:   '#065F46',
  successBg: '#D1FAE5',
  warn:      '#92400E',
  warnBg:    '#FEF3C7',
  error:     '#991B1B',
  errorBg:   '#FEE2E2',
  info:      '#1E40AF',
  infoBg:    '#DBEAFE',
  muted:     '#6B7A99',
  mutedBg:   '#F3F4F6',
} as const;

export const scmTheme: ThemeConfig = {
  token: {
    colorPrimary: COLOR_PRIMARY,
    colorBgLayout: COLOR_BG_PAGE,
    colorBgContainer: COLOR_BG_CARD,
    colorText: COLOR_TEXT_PRIMARY,
    colorTextSecondary: COLOR_TEXT_SECONDARY,
    colorBorder: COLOR_BORDER,
    fontFamily: FONT_FAMILY,
    fontSize: 13,
    borderRadius: 8,
    borderRadiusLG: 16,
    borderRadiusXS: 4,
    // Soft shadows
    boxShadow: '0 1px 4px rgba(11,60,158,0.06)',
    boxShadowSecondary: '0 2px 12px rgba(11,60,158,0.08)',
  },
  components: {
    Layout: {
      headerBg: '#FFFFFF',
      headerHeight: 76,
      siderBg: '#FFFFFF',
      bodyBg: COLOR_BG_PAGE,
    },
    Card: {
      borderRadius: 16,
      boxShadow: '0 1px 4px rgba(11,60,158,0.06)',
      paddingLG: 20,
    },
    Table: {
      borderRadius: 16,
      headerBg: '#F5F7FC',
      rowHoverBg: '#F0F4FF',
      headerSortActiveBg: '#EBF0FA',
    },
    Button: {
      borderRadius: 8,
      primaryShadow: 'none',
      defaultShadow: 'none',
    },
    Input: { borderRadius: 8 },
    Select: { borderRadius: 8 },
    Tag: { borderRadius: 6 },
    Tabs: {
      inkBarColor: COLOR_PRIMARY,
      itemActiveColor: COLOR_PRIMARY,
      itemSelectedColor: COLOR_PRIMARY,
      itemHoverColor: COLOR_PRIMARY,
    },
    Menu: {
      itemBorderRadius: 0,
      itemSelectedBg: 'transparent',
      itemSelectedColor: COLOR_PRIMARY,
      itemActiveBg: '#F0F4FF',
      activeBarBorderWidth: 2,
      activeBarWidth: 2,
    },
    Modal: { borderRadius: 16 },
    Drawer: { borderRadius: 16 },
    Badge: { borderRadius: 999 },
    Tooltip: { borderRadius: 8 },
  },
};
