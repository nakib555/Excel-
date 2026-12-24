

export type CellId = string; // e.g., "A1", "B2"

export type NavigationDirection = 'up' | 'down' | 'left' | 'right';

export type MergeType = 'center' | 'across' | 'cells' | 'unmerge';

export interface MergeExecutionOptions {
  align?: 'left' | 'center' | 'right';
  verticalAlign?: 'top' | 'middle' | 'bottom';
  wrapText?: boolean;
  keepAllValues?: boolean;
  addBorder?: boolean;
  confirmDiscard?: boolean;
}

export interface CellBorder {
  style: 'thin' | 'medium' | 'thick' | 'dashed' | 'dotted' | 'double' | 'none';
  color: string;
}

export type FillPatternType =
  | 'none'
  | 'solid'
  | '75_gray'
  | '50_gray'
  | '25_gray'
  | 'horiz_stripe'
  | 'vert_stripe'
  | 'rev_diag_stripe'
  | 'diag_stripe'
  | 'diag_cross'
  | 'thick_diag_cross'
  | 'thin_horiz_stripe'
  | 'thin_vert_stripe'
  | 'thin_rev_diag_stripe'
  | 'thin_diag_stripe'
  | 'thin_horiz_cross'
  | 'thin_diag_cross';

export type NegativeNumberFormat = 'minus' | 'red' | 'parens' | 'redParens';
export type UnderlineStyle = 'none' | 'single' | 'double' | 'singleAccounting' | 'doubleAccounting';
export type FontScript = 'normal' | 'superscript' | 'subscript';

export type NumberFormatType =
  | 'general'
  | 'number'
  | 'currency'
  | 'accounting'
  | 'shortDate'
  | 'longDate'
  | 'monthDay'
  | 'isoDate'
  | 'dateTime'
  | 'time'
  | 'time24'
  | 'percent'
  | 'fraction'
  | 'scientific'
  | 'text'
  | 'comma'
  | 'custom';

export interface BorderRangeConfig {
  top?: CellBorder | null;
  bottom?: CellBorder | null;
  left?: CellBorder | null;
  right?: CellBorder | null;
  insideHorizontal?: CellBorder | null;
  insideVertical?: CellBorder | null;
  diagonalUp?: CellBorder | null;
  diagonalDown?: CellBorder | null;
  clearAll?: boolean;
}

export interface ApplyStyleOptions {
  borderRangeConfig?: BorderRangeConfig;
  mergeAction?: 'merge' | 'unmerge';
  resetAll?: boolean;
}

export interface CellStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  underlineStyle?: UnderlineStyle;
  strikethrough?: boolean;
  script?: FontScript;
  align?: 'general' | 'left' | 'center' | 'right' | 'justify' | 'fill' | 'centerAcross' | 'distributed';
  verticalAlign?: 'top' | 'middle' | 'bottom' | 'justify' | 'distributed';
  indent?: number; // Indentation level (0, 1, 2...)
  color?: string;
  bg?: string;
  fillPattern?: FillPatternType;
  fillPatternColor?: string;
  fontFamily?: string;
  fontSize?: number;
  wrapText?: boolean;
  shrinkToFit?: boolean; // Scales text down to fit cell width
  mergeCells?: boolean;
  textDirection?: 'context' | 'ltr' | 'rtl';
  format?: NumberFormatType;
  formatString?: string; // For custom formats
  currencySymbol?: string; // 'USD', 'EUR', 'GBP', 'CNY', '' (none), etc.
  decimalPlaces?: number;
  negativeFormat?: NegativeNumberFormat;
  locale?: string;
  fractionDigits?: number; // 1, 2, 3, or fixed denominator (2, 4, 8, 16, 10, 100)
  textRotation?: number; // -90 to 90
  verticalText?: boolean;
  borders?: {
    top?: CellBorder;
    bottom?: CellBorder;
    left?: CellBorder;
    right?: CellBorder;
    diagonalDown?: CellBorder;
    diagonalUp?: CellBorder;
  };
  protection?: {
    locked?: boolean;
    hidden?: boolean;
  };
}

export interface CellData {
  id: CellId;
  raw: string;      // The user input (e.g., "=SUM(A1:A5)" or "100")
  value: string;    // The computed display value (e.g., "500")
  styleId?: string; // Memory Optimization: Reference to a style in the Sheet's style registry
  isCheckbox?: boolean; // If true, renders as a checkbox
  filterButton?: boolean; // If true, renders a filter dropdown button
  link?: string;    // URL if the cell is a hyperlink
  comment?: string; // Comment text
  isSpill?: boolean; // True when populated by a neighboring dynamic array formula
  spillSource?: CellId; // Origin cell ID owning this spilled value
}

export interface NamedRange {
  name: string;
  ref: string;      // e.g. "A1:B10", "'Sheet 1'!$A$1:$B$10", or "=LAMBDA(x, x*2)"
  sheetId?: string; // Undefined means workbook-scoped
  comment?: string;
}

export type ValidationType = 'list' | 'whole' | 'decimal' | 'date' | 'time' | 'textLength' | 'custom';
export type ValidationOperator = 'between' | 'notBetween' | 'equal' | 'notEqual' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual';

export interface ValidationRule {
  type: ValidationType;
  operator?: ValidationOperator;
  value1: string; // Min, Value, Formula, or comma-separated options
  value2?: string; // Max
  allowBlank?: boolean;
  showErrorMessage?: boolean;
  errorTitle?: string;
  errorMessage?: string;
  // For backward compatibility during migration, we can treat 'options' as value1.split(',')
}

export interface TableStylePreset {
    name: string;
    headerBg: string;
    headerColor: string;
    rowEvenBg: string;
    rowOddBg: string;
    border?: string;
    category: 'Light' | 'Medium' | 'Dark';
}

export interface Table {
  id: string;
  name: string;
  range: string; // e.g. "A1:C5"
  headerRow: boolean;
  totalRow: boolean;
  bandedRows: boolean;
  firstColumn: boolean;
  lastColumn: boolean;
  bandedColumns: boolean;
  filterButton: boolean;
  style: TableStylePreset;
}

export interface SheetState {
  cells: Record<CellId, CellData>;
  selectedCell: CellId | null;
  selectionRange: CellId[] | null; // Array of CellIds in current selection
  activeCell: CellId | null;       // The cell currently being edited or primary focus
  columnWidths: Record<string, number>;
  rowHeights: Record<number, number>;
}

export type SheetChartType = 'column' | 'bar' | 'line' | 'area' | 'pie' | 'scatter';

export interface SheetChart {
  id: string;
  type: SheetChartType;
  title: string;
  range: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export type SparklineType = 'line' | 'column' | 'winloss';

export interface SparklineConfig {
  type: SparklineType;
  sourceRange: string;
}

export interface ColumnFilterCriteria {
  selectedValues: string[] | null; // null means all values visible
  condition?: {
    operator: 'equals' | 'notEquals' | 'contains' | 'greaterThan' | 'lessThan';
    value: string;
  };
}

export type ConditionalFormatRuleType =
  | 'greaterThan'
  | 'lessThan'
  | 'between'
  | 'equal'
  | 'containsText'
  | 'dateOccurring'
  | 'topN'
  | 'topPercent'
  | 'bottomN'
  | 'bottomPercent'
  | 'aboveAverage'
  | 'belowAverage'
  | 'duplicate'
  | 'unique'
  | 'databar'
  | 'colorscale'
  | 'iconset';

export type ConditionalFormatDatePreset =
  | 'today'
  | 'yesterday'
  | 'tomorrow'
  | 'last7Days'
  | 'thisMonth'
  | 'lastMonth';

export type ConditionalFormatIconStyle =
  | 'arrows'
  | 'trafficLights'
  | 'stars'
  | 'signalDots';

export interface ConditionalFormatRule {
  id: string;
  type: ConditionalFormatRuleType;
  range: string;
  enabled?: boolean;
  priority?: number;
  stopIfTrue?: boolean;
  value1?: string;
  value2?: string;
  rank?: number;
  datePreset?: ConditionalFormatDatePreset;
  barColor?: string;
  barGradient?: boolean;
  scaleColors?: string[];
  iconStyle?: ConditionalFormatIconStyle;
  style?: {
    bg?: string;
    color?: string;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
  };
}

export type PivotAggregationType =
  | 'SUM'
  | 'COUNT'
  | 'COUNTA'
  | 'AVERAGE'
  | 'MIN'
  | 'MAX'
  | 'COUNTDISTINCT';

export interface PivotSummaryMeta {
  id: string;
  title: string;
  sourceSheetName: string;
  sourceRange: string;
  targetRange: string;
  rowFields: string[];
  colField?: string;
  valueField: string;
  aggregation: PivotAggregationType;
  rowKeys: string[];
  colKeys: string[];
  grandTotalRowLabel?: string;
  grandTotalColLabel?: string;
  cornerHeader?: string;
}

export interface Sheet {
  id: string;
  name: string;
  cells: Record<CellId, CellData>;
  styles: Record<string, CellStyle>; // Registry of unique styles (Flyweight pattern)
  merges: string[]; // Array of range strings e.g. ["A1:B2"]
  validations: Record<CellId, ValidationRule>;
  dependentsMap: Record<CellId, CellId[]>; // Dependency Graph: Cell -> [Dependents]
  tables: Record<string, Table>; // Registry of tables
  activeCell: CellId | null;
  selectionAnchor: CellId | null; // Anchor for range selection (Shift+Click)
  selectionRange: CellId[] | null;
  columnWidths: Record<string, number>;
  rowHeights: Record<number, number>;
  hiddenRows?: number[];
  columnFilters?: Record<number, ColumnFilterCriteria>;
  sparklines?: Record<CellId, SparklineConfig>;
  conditionalFormats?: ConditionalFormatRule[];
  pivotMeta?: PivotSummaryMeta[];
  charts?: SheetChart[];
  tabColor?: string;
  isProtected?: boolean;
  freezePanes?: { rows: number; cols: number };
}

export interface Revision {
  id: string;
  name: string;
  timestamp: number;
  data: Sheet[]; // Snapshot of the entire workbook
  source?: 'Manual' | 'Auto'; // Track where this revision came from
}

export type GridSize = {
  rows: number;
  cols: number;
};

export interface WatchEntry {
  id: string;
  sheetId: string;
  cellId: CellId;
}

export interface ScenarioSnapshot {
  id: string;
  sheetId: string;
  name: string;
  note?: string;
  values: Record<CellId, string>;
  resultCells: CellId[];
  updatedAt: number;
}