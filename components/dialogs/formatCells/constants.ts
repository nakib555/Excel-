import type { FillPatternType, NegativeNumberFormat, NumberFormatType, UnderlineStyle } from '../../../types';

export const THEME_COLORS: string[] = [
  '#FFFFFF', '#000000', '#E7E6E6', '#44546A', '#5B9BD5', '#ED7D31', '#A5A5A5', '#FFC000', '#4472C4', '#70AD47',
  '#F2F2F2', '#7F7F7F', '#D0CECE', '#D6DCE4', '#DDEBF7', '#FCE4D6', '#EDEDED', '#FFF2CC', '#D9E1F2', '#E2EFDA',
  '#D9D9D9', '#595959', '#AEAAAA', '#ADB9CA', '#BDD7EE', '#F8CBAD', '#DBDBDB', '#FFE699', '#B4C6E7', '#C6E0B4',
  '#BFBFBF', '#404040', '#767171', '#8497B0', '#9BC2E6', '#F4B084', '#C9C9C9', '#FFD966', '#8EA9DB', '#A9D08E',
  '#A6A6A6', '#262626', '#3A3838', '#333F4F', '#2F75B5', '#C65911', '#7B7B7B', '#BF8F00', '#305496', '#548235',
  '#808080', '#0D0D0D', '#161616', '#222B35', '#1F4E78', '#833C0C', '#525252', '#806000', '#203764', '#375623',
];

export const STANDARD_COLORS: string[] = [
  '#C00000', '#FF0000', '#FFC000', '#FFFF00', '#92D050', '#00B050', '#00B0F0', '#0070C0', '#002060', '#7030A0',
];

export const COLORS: string[] = [
  '#000000', '#FFFFFF', ...STANDARD_COLORS,
  '#1F4E78', '#2F75B5', '#BDD7EE', '#548235', '#E2EFDA', '#C65911', '#FCE4D6', '#BF8F00', '#FFF2CC',
  '#0F172A', '#334155', '#64748B', '#94A3B8', '#CBD5E1', '#E2E8F0', '#F1F5F9',
];

export const SPREADSHEET_FONTS: string[] = [
  'Calibri',
  'Arial',
  'DM Sans',
  'Plus Jakarta Sans',
  'Georgia',
  'Times New Roman',
  'Verdana',
  'Trebuchet MS',
  'JetBrains Mono',
  'Courier New',
];

export const FONT_SIZES: number[] = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];

export const UNDERLINE_STYLE_OPTIONS: { value: UnderlineStyle; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'single', label: 'Single' },
  { value: 'double', label: 'Double' },
  { value: 'singleAccounting', label: 'Single Accounting' },
  { value: 'doubleAccounting', label: 'Double Accounting' },
];

export const CURRENCY_OPTIONS: { value: string; label: string; symbol: string }[] = [
  { value: '__NONE__', label: 'None', symbol: '' },
  { value: 'USD', label: '$ English (United States)', symbol: '$' },
  { value: 'EUR', label: '€ Euro', symbol: '€' },
  { value: 'GBP', label: '£ English (United Kingdom)', symbol: '£' },
  { value: 'JPY', label: '¥ Japanese Yen', symbol: '¥' },
  { value: 'CNY', label: '¥ Chinese Yuan', symbol: '¥' },
  { value: 'CHF', label: 'CHF Swiss Franc', symbol: 'CHF' },
  { value: 'CAD', label: 'CA$ Canadian Dollar', symbol: 'CA$' },
  { value: 'AUD', label: 'A$ Australian Dollar', symbol: 'A$' },
  { value: 'INR', label: '₹ Indian Rupee', symbol: '₹' },
];

export const LOCALE_OPTIONS: { value: string; label: string }[] = [
  { value: 'en-US', label: 'English (United States)' },
  { value: 'en-GB', label: 'English (United Kingdom)' },
  { value: 'de-DE', label: 'German (Germany)' },
  { value: 'fr-FR', label: 'French (France)' },
  { value: 'ja-JP', label: 'Japanese (Japan)' },
  { value: 'zh-CN', label: 'Chinese (PRC)' },
];

export const NEGATIVE_FORMAT_OPTIONS: { value: NegativeNumberFormat; label: string; isRed: boolean }[] = [
  { value: 'minus', label: '-1,234.10', isRed: false },
  { value: 'red', label: '1,234.10', isRed: true },
  { value: 'parens', label: '(1,234.10)', isRed: false },
  { value: 'redParens', label: '(1,234.10)', isRed: true },
];

export const DATE_FORMAT_OPTIONS: { value: NumberFormatType; label: string }[] = [
  { value: 'shortDate', label: '3/14/2026' },
  { value: 'isoDate', label: '2026-03-14 (ISO)' },
  { value: 'longDate', label: 'Saturday, March 14, 2026' },
  { value: 'monthDay', label: '3/14' },
  { value: 'dateTime', label: '3/14/26 1:30 PM' },
];

export const TIME_FORMAT_OPTIONS: { value: NumberFormatType; label: string }[] = [
  { value: 'time', label: '1:30:55 PM' },
  { value: 'time24', label: '13:30 (24-hour)' },
  { value: 'dateTime', label: '3/14/26 1:30 PM' },
];

export const FRACTION_OPTIONS: { value: number; label: string }[] = [
  { value: 1, label: 'Up to one digit (1/4)' },
  { value: 2, label: 'Up to two digits (21/25)' },
  { value: 3, label: 'Up to three digits (312/943)' },
  { value: 2, label: 'As halves (1/2)' },
  { value: 4, label: 'As quarters (2/4)' },
  { value: 8, label: 'As eighths (4/8)' },
  { value: 16, label: 'As sixteenths (8/16)' },
  { value: 10, label: 'As tenths (3/10)' },
  { value: 100, label: 'As hundredths (30/100)' },
];

// Clean distinct value keys for Fraction dropdown (fixed denominators vs max digits)
export const FRACTION_PRECISION_LIST: { id: string; digits: number; label: string }[] = [
  { id: 'd1', digits: 1, label: 'Up to one digit (1/4)' },
  { id: 'd2', digits: 2, label: 'Up to two digits (21/25)' },
  { id: 'd3', digits: 3, label: 'Up to three digits (312/943)' },
  { id: 'f4', digits: 4, label: 'As quarters (2/4)' },
  { id: 'f8', digits: 8, label: 'As eighths (4/8)' },
  { id: 'f16', digits: 16, label: 'As sixteenths (8/16)' },
  { id: 'f10', digits: 10, label: 'As tenths (3/10)' },
  { id: 'f100', digits: 100, label: 'As hundredths (30/100)' },
];

export const CUSTOM_FORMAT_PRESETS: { code: string; desc: string }[] = [
  { code: 'General', desc: 'General' },
  { code: '0', desc: 'Integer' },
  { code: '0.00', desc: 'Two decimals' },
  { code: '#,##0', desc: 'Thousands separator' },
  { code: '#,##0.00', desc: 'Thousands with decimals' },
  { code: '#,##0;(#,##0)', desc: 'Parentheses negatives' },
  { code: '#,##0.00;[Red](#,##0.00)', desc: 'Red parentheses negatives' },
  { code: '$#,##0.00;($#,##0.00)', desc: 'Currency' },
  { code: '$#,##0.00;[Red]($#,##0.00)', desc: 'Currency red negative' },
  { code: '0%', desc: 'Percentage integer' },
  { code: '0.00%', desc: 'Percentage two decimals' },
  { code: '0.00E+00', desc: 'Scientific' },
  { code: 'yyyy-mm-dd', desc: 'ISO Date' },
  { code: 'mmm dd, yyyy', desc: 'Month Date' },
  { code: 'h:mm AM/PM', desc: '12-hour Time' },
  { code: '@', desc: 'Text' },
];

export const HORIZONTAL_ALIGN_OPTIONS = [
  { value: 'general', label: 'General' },
  { value: 'left', label: 'Left (Indent)' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right (Indent)' },
  { value: 'fill', label: 'Fill' },
  { value: 'justify', label: 'Justify' },
  { value: 'centerAcross', label: 'Center Across Selection' },
  { value: 'distributed', label: 'Distributed (Indent)' },
];

export const VERTICAL_ALIGN_OPTIONS = [
  { value: 'top', label: 'Top' },
  { value: 'middle', label: 'Center' },
  { value: 'bottom', label: 'Bottom' },
  { value: 'justify', label: 'Justify' },
  { value: 'distributed', label: 'Distributed' },
];

export const FILL_PATTERN_OPTIONS: { value: FillPatternType; label: string }[] = [
  { value: 'none', label: 'None (Solid Background)' },
  { value: '75_gray', label: '75% Gray' },
  { value: '50_gray', label: '50% Gray' },
  { value: '25_gray', label: '25% Gray' },
  { value: 'horiz_stripe', label: 'Horizontal Stripe' },
  { value: 'vert_stripe', label: 'Vertical Stripe' },
  { value: 'rev_diag_stripe', label: 'Reverse Diagonal Stripe' },
  { value: 'diag_stripe', label: 'Diagonal Stripe' },
  { value: 'diag_cross', label: 'Diagonal Crosshatch' },
  { value: 'thick_diag_cross', label: 'Thick Diagonal Crosshatch' },
  { value: 'thin_horiz_stripe', label: 'Thin Horizontal Stripe' },
  { value: 'thin_vert_stripe', label: 'Thin Vertical Stripe' },
  { value: 'thin_rev_diag_stripe', label: 'Thin Reverse Diagonal Stripe' },
  { value: 'thin_diag_stripe', label: 'Thin Diagonal Stripe' },
  { value: 'thin_horiz_cross', label: 'Thin Horizontal Crosshatch' },
  { value: 'thin_diag_cross', label: 'Thin Diagonal Crosshatch' },
];

export const BORDER_LINE_STYLES = [
  { id: 'none', label: 'None' },
  { id: 'thin', label: 'Thin' },
  { id: 'medium', label: 'Medium' },
  { id: 'thick', label: 'Thick' },
  { id: 'dashed', label: 'Dashed' },
  { id: 'dotted', label: 'Dotted' },
  { id: 'double', label: 'Double' },
] as const;
