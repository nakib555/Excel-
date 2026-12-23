import React, { useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Home,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  DollarSign,
  Percent,
  ArrowDownAZ,
  ArrowUpAZ,
  Filter,
  Plus,
  Minus,
  PlusCircle,
  Trash2,
  MoveHorizontal,
  MoveVertical,
  RotateCcw,
  Sparkles,
  Search,
  FileUp,
  FileDown,
  Clock,
  Keyboard,
  Layers,
  Copy,
  Clipboard,
  ClipboardList,
  Scissors,
  CheckSquare,
  MessageSquare,
  WrapText,
  Grid3X3,
  SlidersHorizontal,
  Save,
  BarChart3,
  BarChartHorizontal,
  LineChart,
  AreaChart,
  PieChart,
  ScatterChart,
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowLeft,
  Snowflake,
  FunctionSquare,
  CopyMinus,
  Paintbrush,
  PaintBucket,
  Link2,
  SplitSquareHorizontal,
  Table2,
  IndentDecrease,
  IndentIncrease,
  EyeOff,
  Eye,
  FilePlus,
  Printer,
  RefreshCw,
  Compass,
  Grid,
  Square,
  Eraser,
  Maximize2,
  Minimize2,
  Type,
  Palette,
  Hash,
  Database,
  LayoutGrid,
  FolderOpen,
  Sigma,
  FileSpreadsheet,
  MousePointerClick,
  ChevronDown,
  ChevronUp,
  Merge,
  ArrowLeftRight,
  Highlighter,
  BarChart,
  Shapes,
  ZoomIn,
  ZoomOut,
  ShieldCheck,
  Ban,
  Check,
  FlipHorizontal2,
  CopyCheck,
  StickyNote,
  Calculator,
  TrendingUp,
  TrendingDown,
  Equal,
  Calendar,
  Lock,
  Sun,
  Moon,
  Flame,
  Tag,
  GitBranch,
  GitMerge,
  AlertCircle,
  Zap,
  Target,
} from 'lucide-react';
import { CellStyle, Sheet, SheetChartType, SparklineType, Table } from '../types';
import { cn, useOverlayLayer, formatZoomPercent, stepZoom, ZOOM_MIN_PCT, ZOOM_MAX_PCT, ZOOM_STEP_PCT } from '../utils';
import { useTheme } from '../app/theme/ThemeProvider';
import { THEME_OPTIONS, WorkspaceTheme } from '../app/theme/themeConfig';
import ModernSelect from './dialogs/formatCells/ModernSelect';
import { TABLE_STYLES } from './tabs/Home/Styles/tableData';
import type { BorderPlacement, LineStyle } from './tabs/Home/Font/Borders';
import { SHEET_TAB_COLORS } from './SheetTabItem';
import ColorControlButton from './color/ColorControlButton';

export type MobileDrawerTab = 'format' | 'insert' | 'formulas' | 'data' | 'layout' | 'view' | 'sheets' | 'table';

interface MobileToolsDrawerProps {
  isOpen: boolean;
  initialTab?: MobileDrawerTab;
  onClose: () => void;
  activeCell: string | null;
  activeSheetName?: string;
  currentStyle: CellStyle;
  sheets: Sheet[];
  activeSheetId: string;
  zoom: number;
  showGridlines: boolean;
  showFormulas?: boolean;
  freezeHeaderRow?: boolean;
  isAutoSave?: boolean;
  isFormatPainterActive?: boolean;
  activeTable?: Table | null;
  onToggleStyle: (key: keyof CellStyle, val?: any) => void;
  onApplyStyle?: (style: CellStyle) => void;
  onApplyBorder?: (placement: BorderPlacement, lineStyle: LineStyle, lineColor: string) => void;
  onMerge?: (type: 'center' | 'across' | 'cells' | 'unmerge') => void;
  onMergeStyles?: () => void;
  onOpenFormatDialog: (tab?: string) => void;
  onClear: (type?: 'all' | 'formats' | 'contents') => void;
  onCopy?: () => void;
  onCut?: () => void;
  onPaste?: () => void;
  onPasteSpecial?: (mode: 'all' | 'formulas' | 'values' | 'formats' | 'transpose') => void;
  onFormatPainter?: () => void;
  onFillDirection?: (dir: 'down' | 'right' | 'up' | 'left') => void;
  onApplyCFRule?: (ruleType: string, customVal?: any) => void;
  onClearRules?: (scope: 'selection' | 'sheet') => void;
  onManageCFRules?: () => void;
  onOpenPivotBuilder?: () => void;
  onOpenSubtotalDialog?: () => void;
  onFormatAsTable?: (stylePreset: any) => void;
  onInsertTable?: () => void;
  onTableOptionChange?: (tableId: string, key: keyof Table, value: any) => void;
  onConvertToRange?: (tableId: string) => void;
  onSort: (dir: 'asc' | 'desc') => void;
  onToggleFilter: () => void;
  onAutoSum: (fn?: string) => void;
  onRemoveDuplicates?: () => void;
  onTextToColumns?: () => void;
  onDataValidation: () => void;
  onInsertComment: () => void;
  onDeleteComment?: () => void;
  onInsertLink?: () => void;
  onInsertCheckbox: () => void;
  onInsertChart?: (type: SheetChartType) => void;
  onInsertSparkline?: (type: SparklineType) => void;
  onToggleAI: () => void;
  onFindReplace: (mode: 'find' | 'replace' | 'goto') => void;
  onSelectSpecial?: (type: 'formulas' | 'comments' | 'constants' | 'validation' | 'conditional' | 'blanks' | 'errors') => void;
  onInsertCells?: () => void;
  onDeleteCells?: () => void;
  onInsertRow: () => void;
  onInsertColumn: () => void;
  onDeleteRow: () => void;
  onDeleteColumn: () => void;
  onFormatRowHeight?: () => void;
  onFormatColWidth?: () => void;
  onHideRow?: () => void;
  onHideCol?: () => void;
  onUnhideRow?: () => void;
  onUnhideCol?: () => void;
  onAutoFitCol: () => void;
  onAutoFitRow: () => void;
  onResizeRow: (delta: number) => void;
  onResizeCol: (delta: number) => void;
  onResetSize: () => void;
  onSwitchSheet: (id: string) => void;
  onAddSheet: () => void;
  onRenameSheet: () => void;
  onDuplicateSheet: () => void;
  onDeleteSheet: () => void;
  onMoveSheet?: (id: string, direction: 'left' | 'right') => void;
  onSetSheetColor?: (id: string, color?: string) => void;
  onNewWorkbook?: () => void;
  onImportCSV: () => void;
  onExport: () => void;
  onExportCSV?: () => void;
  onSave: () => void;
  onToggleAutoSave?: () => void;
  onToggleHistory: () => void;
  onOpenShortcuts: () => void;
  onOpenFunctions?: () => void;
  onZoomChange: (z: number) => void;
  onToggleGridlines: () => void;
  onToggleShowFormulas?: () => void;
  onToggleFreezeHeaderRow?: () => void;
  freezePanes?: { rows: number; cols: number };
  onSetFreezePanes?: (rows: number, cols: number) => void;
  onFreezeAtActiveCell?: () => void;
  onOpenNameManager?: () => void;
  onDefineName?: () => void;
  onEvaluateFormula?: () => void;
  onTracePrecedents?: () => void;
  onTraceDependents?: () => void;
  onRemoveAuditArrows?: () => void;
  onErrorChecking?: () => void;
  onRecalculateWorkbook?: () => void;
  hasAuditHighlight?: boolean;
  onFlashFill?: () => void;
  onOpenGoalSeek?: () => void;
  onOpenScenarios?: () => void;
  scenariosCount?: number;
  onToggleWatchWindow?: () => void;
  isWatchWindowOpen?: boolean;
  watchCount?: number;
}

const FILL_SWATCHES = ['transparent', '#ffffff', '#edf7f1', '#eff6ff', '#fef3c7', '#fee2e2', '#0f172a', '#107c41'];
const FONT_SWATCHES = ['#0f172a', '#475569', '#107c41', '#2563eb', '#d97706', '#dc2626', '#7c3aed', '#ffffff'];
const FONTS = ['DM Sans', 'Plus Jakarta Sans', 'JetBrains Mono', 'Arial', 'Georgia', 'Times New Roman', 'Courier New', 'Verdana'];
const FONT_SIZES = [8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 36];

const NUMBER_FORMATS: { id: NonNullable<CellStyle['format']>; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'number', label: 'Number (1,234.10)' },
  { id: 'currency', label: 'Currency ($)' },
  { id: 'accounting', label: 'Accounting' },
  { id: 'shortDate', label: 'Short Date' },
  { id: 'longDate', label: 'Long Date' },
  { id: 'time', label: 'Time' },
  { id: 'percent', label: 'Percentage (%)' },
  { id: 'fraction', label: 'Fraction' },
  { id: 'scientific', label: 'Scientific' },
  { id: 'text', label: 'Text' },
];

const BORDER_COLOR_SWATCHES = [
  '#0f172a', '#475569', '#dc2626', '#ea580c', '#d97706',
  '#107c41', '#0284c7', '#2563eb', '#7c3aed', '#db2777',
];

const BORDER_LINE_STYLES: { id: LineStyle; label: string }[] = [
  { id: 'thin', label: 'Thin' },
  { id: 'medium', label: 'Medium' },
  { id: 'thick', label: 'Thick' },
  { id: 'double', label: 'Double' },
  { id: 'dashed', label: 'Dashed' },
];

const BORDER_PLACEMENTS: { id: BorderPlacement; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'outside', label: 'Outer' },
  { id: 'thick-outside', label: 'Thick Box' },
  { id: 'bottom', label: 'Bottom' },
  { id: 'thick-bottom', label: 'Thick Btm' },
  { id: 'bottom-double', label: 'Dbl Btm' },
  { id: 'top', label: 'Top' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'top-bottom', label: 'Top & Btm' },
  { id: 'top-double-bottom', label: 'Top & Dbl' },
  { id: 'none', label: 'No Border' },
];

const CELL_STYLE_CATEGORIES: {
  category: string;
  items: { name: string; previewClass: string; style: CellStyle }[];
}[] = [
  {
    category: 'Good, Bad & Neutral',
    items: [
      { name: 'Normal', previewClass: 'bg-white text-slate-800 border-slate-200', style: { bg: undefined, color: undefined, bold: false, italic: false, underline: false, strikethrough: false, borders: {}, fontSize: 13, fontFamily: 'DM Sans' } },
      { name: 'Good', previewClass: 'bg-[#c6efce] text-[#006100] border-emerald-200', style: { bg: '#c6efce', color: '#006100' } },
      { name: 'Bad', previewClass: 'bg-[#ffc7ce] text-[#9c0006] border-rose-200', style: { bg: '#ffc7ce', color: '#9c0006' } },
      { name: 'Neutral', previewClass: 'bg-[#ffeb9c] text-[#9c5700] border-amber-200', style: { bg: '#ffeb9c', color: '#9c5700' } },
    ],
  },
  {
    category: 'Data & Model',
    items: [
      { name: 'Calculation', previewClass: 'bg-[#f2f2f2] text-[#fa7d00] border-[#7f7f7f]', style: { bg: '#f2f2f2', color: '#fa7d00', borders: { top: { style: 'thin', color: '#7f7f7f' }, bottom: { style: 'thin', color: '#7f7f7f' }, left: { style: 'thin', color: '#7f7f7f' }, right: { style: 'thin', color: '#7f7f7f' } } } },
      { name: 'Check Cell', previewClass: 'bg-[#a5a5a5] text-white border-double border-white font-bold', style: { bg: '#a5a5a5', color: '#ffffff', bold: true, borders: { top: { style: 'double', color: '#ffffff' }, bottom: { style: 'double', color: '#ffffff' }, left: { style: 'double', color: '#ffffff' }, right: { style: 'double', color: '#ffffff' } } } },
      { name: 'Explanatory', previewClass: 'bg-white text-[#7f7f7f] border-slate-200 italic', style: { color: '#7f7f7f', italic: true } },
      { name: 'Input', previewClass: 'bg-[#ffcc99] text-[#3f3f76] border-[#7f7f7f]', style: { bg: '#ffcc99', color: '#3f3f76', borders: { top: { style: 'thin', color: '#7f7f7f' }, bottom: { style: 'thin', color: '#7f7f7f' }, left: { style: 'thin', color: '#7f7f7f' }, right: { style: 'thin', color: '#7f7f7f' } } } },
      { name: 'Linked Cell', previewClass: 'bg-white text-[#fa7d00] border-slate-200 border-b-2 border-b-[#ff8001]', style: { color: '#fa7d00', borders: { bottom: { style: 'double', color: '#ff8001' } } } },
      { name: 'Note', previewClass: 'bg-[#ffffcc] text-slate-800 border-[#b2b2b2]', style: { bg: '#ffffcc', color: '#0f172a', borders: { top: { style: 'thin', color: '#b2b2b2' }, bottom: { style: 'thin', color: '#b2b2b2' }, left: { style: 'thin', color: '#b2b2b2' }, right: { style: 'thin', color: '#b2b2b2' } } } },
      { name: 'Output', previewClass: 'bg-[#f2f2f2] text-slate-900 border-[#3f3f3f] font-bold', style: { bg: '#f2f2f2', color: '#0f172a', bold: true, borders: { top: { style: 'thin', color: '#3f3f3f' }, bottom: { style: 'thin', color: '#3f3f3f' }, left: { style: 'thin', color: '#3f3f3f' }, right: { style: 'thin', color: '#3f3f3f' } } } },
      { name: 'Warning', previewClass: 'bg-white text-red-600 border-slate-200 font-medium', style: { color: '#ff0000' } },
    ],
  },
  {
    category: 'Titles & Headings',
    items: [
      { name: 'Title', previewClass: 'bg-white text-[#1f497d] border-slate-200 font-bold', style: { fontSize: 18, bold: true, color: '#1f497d' } },
      { name: 'Heading 1', previewClass: 'bg-white text-[#2f75b5] border-slate-200 border-b-2 border-b-[#2f75b5] font-bold', style: { fontSize: 15, bold: true, color: '#2f75b5', borders: { bottom: { style: 'medium', color: '#2f75b5' } } } },
      { name: 'Heading 2', previewClass: 'bg-white text-[#2f75b5] border-slate-200 border-b-2 border-b-[#a9d08e] font-bold', style: { fontSize: 13, bold: true, color: '#2f75b5', borders: { bottom: { style: 'medium', color: '#a9d08e' } } } },
      { name: 'Heading 3', previewClass: 'bg-white text-[#2f75b5] border-slate-200 border-b border-b-[#a9d08e] font-semibold', style: { fontSize: 11, bold: true, color: '#2f75b5', borders: { bottom: { style: 'thin', color: '#a9d08e' } } } },
      { name: 'Heading 4', previewClass: 'bg-white text-[#2f75b5] border-slate-200 font-semibold', style: { fontSize: 11, bold: true, color: '#2f75b5' } },
      { name: 'Total', previewClass: 'bg-white text-slate-900 border-t border-b-2 border-[#1f497d] font-bold', style: { bold: true, color: '#0f172a', borders: { top: { style: 'thin', color: '#1f497d' }, bottom: { style: 'double', color: '#1f497d' } } } },
    ],
  },
  {
    category: 'Themed Accents',
    items: [
      { name: '20% Acc1', previewClass: 'bg-[#d9e1f2] text-slate-900 border-slate-200', style: { bg: '#d9e1f2', color: '#0f172a' } },
      { name: '40% Acc1', previewClass: 'bg-[#b4c6e7] text-slate-900 border-slate-200', style: { bg: '#b4c6e7', color: '#0f172a' } },
      { name: '60% Acc1', previewClass: 'bg-[#8ea9db] text-white border-slate-200', style: { bg: '#8ea9db', color: '#ffffff' } },
      { name: 'Accent 1', previewClass: 'bg-[#4472c4] text-white border-[#4472c4] font-semibold', style: { bg: '#4472c4', color: '#ffffff' } },
      { name: '20% Acc2', previewClass: 'bg-[#fce4d6] text-slate-900 border-slate-200', style: { bg: '#fce4d6', color: '#0f172a' } },
      { name: '40% Acc2', previewClass: 'bg-[#f8cbad] text-slate-900 border-slate-200', style: { bg: '#f8cbad', color: '#0f172a' } },
      { name: '60% Acc2', previewClass: 'bg-[#f4b084] text-white border-slate-200', style: { bg: '#f4b084', color: '#ffffff' } },
      { name: 'Accent 2', previewClass: 'bg-[#ed7d31] text-white border-[#ed7d31] font-semibold', style: { bg: '#ed7d31', color: '#ffffff' } },
      { name: '20% Acc3', previewClass: 'bg-[#ededed] text-slate-900 border-slate-200', style: { bg: '#ededed', color: '#0f172a' } },
      { name: '40% Acc3', previewClass: 'bg-[#dbdbdb] text-slate-900 border-slate-200', style: { bg: '#dbdbdb', color: '#0f172a' } },
      { name: '60% Acc3', previewClass: 'bg-[#c9c9c9] text-white border-slate-200', style: { bg: '#c9c9c9', color: '#ffffff' } },
      { name: 'Accent 3', previewClass: 'bg-[#a5a5a5] text-white border-[#a5a5a5] font-semibold', style: { bg: '#a5a5a5', color: '#ffffff' } },
    ],
  },
  {
    category: 'Number Formats',
    items: [
      { name: 'Comma', previewClass: 'bg-slate-50 text-slate-800 border-slate-200 font-mono', style: { format: 'comma' } },
      { name: 'Comma [0]', previewClass: 'bg-slate-50 text-slate-800 border-slate-200 font-mono', style: { format: 'comma', decimalPlaces: 0 } },
      { name: 'Currency', previewClass: 'bg-slate-50 text-slate-800 border-slate-200 font-mono', style: { format: 'currency' } },
      { name: 'Curr [0]', previewClass: 'bg-slate-50 text-slate-800 border-slate-200 font-mono', style: { format: 'currency', decimalPlaces: 0 } },
      { name: 'Percent', previewClass: 'bg-slate-50 text-slate-800 border-slate-200 font-mono', style: { format: 'percent' } },
    ],
  },
];

const CF_BAR_COLORS = ['#107c41', '#2563eb', '#ef4444', '#f59e0b', '#06b6d4', '#8b5cf6'];
const CF_COLOR_SCALES = [
  ['#93c5fd', '#dbeafe', '#2563eb', '#ffffff'],
  ['#86efac', '#fef08a', '#fca5a5', '#ffffff'],
  ['#fca5a5', '#fef08a', '#86efac', '#ffffff'],
  ['#93c5fd', '#ffffff', '#fca5a5', '#ffffff'],
  ['#fca5a5', '#ffffff', '#93c5fd', '#ffffff'],
  ['#86efac', '#ffffff', '#ffffff', '#ffffff'],
  ['#ffffff', '#93c5fd', '#ffffff', '#ffffff'],
  ['#fef08a', '#86efac', '#ffffff', '#ffffff'],
];

const BorderGlyph: React.FC<{ placement: BorderPlacement; color?: string }> = ({
  placement,
  color = '#1e293b',
}) => {
  const guide = '#cbd5e1';
  const active = placement === 'none' ? '#dc2626' : color;
  const thick = placement === 'thick-outside' || placement === 'thick-bottom' ? 2.4 : 1.5;

  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="14" height="14" stroke={guide} strokeWidth="1" strokeDasharray="1.5 1.5" />
      <line x1="9" y1="2" x2="9" y2="16" stroke={guide} strokeWidth="1" strokeDasharray="1.5 1.5" />
      <line x1="2" y1="9" x2="16" y2="9" stroke={guide} strokeWidth="1" strokeDasharray="1.5 1.5" />
      {(placement === 'all' || placement === 'outside' || placement === 'thick-outside') && (
        <rect x="2" y="2" width="14" height="14" stroke={active} strokeWidth={thick} />
      )}
      {placement === 'all' && (
        <>
          <line x1="9" y1="2" x2="9" y2="16" stroke={active} strokeWidth="1.25" />
          <line x1="2" y1="9" x2="16" y2="9" stroke={active} strokeWidth="1.25" />
        </>
      )}
      {(placement === 'bottom' || placement === 'thick-bottom' || placement === 'top-bottom') && (
        <line x1="2" y1="16" x2="16" y2="16" stroke={active} strokeWidth={thick} />
      )}
      {(placement === 'bottom-double' || placement === 'top-double-bottom') && (
        <>
          <line x1="2" y1="14" x2="16" y2="14" stroke={active} strokeWidth="1.1" />
          <line x1="2" y1="16.5" x2="16" y2="16.5" stroke={active} strokeWidth="1.1" />
        </>
      )}
      {(placement === 'top' || placement === 'top-bottom' || placement === 'top-double-bottom') && (
        <line x1="2" y1="2" x2="16" y2="2" stroke={active} strokeWidth="1.5" />
      )}
      {placement === 'left' && <line x1="2" y1="2" x2="2" y2="16" stroke={active} strokeWidth="1.6" />}
      {placement === 'right' && <line x1="16" y1="2" x2="16" y2="16" stroke={active} strokeWidth="1.6" />}
      {placement === 'none' && (
        <>
          <line x1="4" y1="4" x2="14" y2="14" stroke={active} strokeWidth="1.5" strokeLinecap="round" />
          <line x1="14" y1="4" x2="4" y2="14" stroke={active} strokeWidth="1.5" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
};

const LineStyleGlyph: React.FC<{ lineStyle: LineStyle }> = ({ lineStyle }) => (
  <svg width="24" height="10" viewBox="0 0 24 10" fill="none" aria-hidden="true">
    {lineStyle === 'double' ? (
      <>
        <line x1="1" y1="3.2" x2="23" y2="3.2" stroke="currentColor" strokeWidth="1.2" />
        <line x1="1" y1="6.8" x2="23" y2="6.8" stroke="currentColor" strokeWidth="1.2" />
      </>
    ) : (
      <line
        x1="1"
        y1="5"
        x2="23"
        y2="5"
        stroke="currentColor"
        strokeWidth={lineStyle === 'thick' ? 2.8 : lineStyle === 'medium' ? 1.8 : 1.1}
        strokeDasharray={lineStyle === 'dashed' ? '3.5 2' : undefined}
      />
    )}
  </svg>
);

const DecimalGlyph: React.FC<{ direction: 'increase' | 'decrease' }> = ({ direction }) => (
  <svg width="18" height="16" viewBox="0 0 18 16" fill="none" aria-hidden="true">
    <text x="1" y="8" fontSize="6.5" fontWeight="700" fontFamily="monospace" fill="currentColor">
      {direction === 'increase' ? '.00' : '.0'}
    </text>
    <path
      d={direction === 'increase' ? 'M3 12.5H13M13 12.5L10.5 10.5M13 12.5L10.5 14.5' : 'M15 12.5H5M5 12.5L7.5 10.5M5 12.5L7.5 14.5'}
      stroke="#107c41"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const SparklineGlyph: React.FC<{ kind: SparklineType }> = ({ kind }) => (
  <svg width="20" height="16" viewBox="0 0 20 16" fill="none" aria-hidden="true">
    {kind === 'line' && (
      <polyline points="2,12 6,7 10,10 14,4 18,6" stroke="#107c41" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    )}
    {kind === 'column' && (
      <>
        <rect x="2" y="9" width="3" height="5" rx="0.5" fill="#107c41" />
        <rect x="6.5" y="5" width="3" height="9" rx="0.5" fill="#107c41" />
        <rect x="11" y="7" width="3" height="7" rx="0.5" fill="#107c41" />
        <rect x="15.5" y="3" width="3" height="11" rx="0.5" fill="#107c41" />
      </>
    )}
    {kind === 'winloss' && (
      <>
        <line x1="1" y1="8" x2="19" y2="8" stroke="#94a3b8" strokeWidth="1" />
        <rect x="2" y="3" width="3" height="5" rx="0.5" fill="#107c41" />
        <rect x="6.5" y="8" width="3" height="5" rx="0.5" fill="#dc2626" />
        <rect x="11" y="3" width="3" height="5" rx="0.5" fill="#107c41" />
        <rect x="15.5" y="8" width="3" height="5" rx="0.5" fill="#dc2626" />
      </>
    )}
  </svg>
);

const IconSetGlyph: React.FC<{ kind: 'arrows' | 'dots' | 'stars' }> = ({ kind }) => {
  if (kind === 'arrows') {
    return (
      <svg width="26" height="12" viewBox="0 0 26 12" fill="none" aria-hidden="true">
        <path d="M4 2L7.5 9H0.5L4 2Z" fill="#107c41" />
        <circle cx="13" cy="6" r="3" fill="#f59e0b" />
        <path d="M22 10L18.5 3H25.5L22 10Z" fill="#dc2626" />
      </svg>
    );
  }
  if (kind === 'dots') {
    return (
      <svg width="26" height="12" viewBox="0 0 26 12" fill="none" aria-hidden="true">
        <circle cx="4" cy="6" r="3" fill="#107c41" />
        <circle cx="13" cy="6" r="3" fill="#f59e0b" />
        <circle cx="22" cy="6" r="3" fill="#dc2626" />
      </svg>
    );
  }
  return (
    <svg width="26" height="12" viewBox="0 0 26 12" fill="none" aria-hidden="true">
      <path d="M4 1.5L5.1 4.2L8 4.4L5.8 6.3L6.5 9.1L4 7.6L1.5 9.1L2.2 6.3L0 4.4L2.9 4.2L4 1.5Z" fill="#f59e0b" />
      <path d="M13 1.5L14.1 4.2L17 4.4L14.8 6.3L15.5 9.1L13 7.6L10.5 9.1L11.2 6.3L9 4.4L11.9 4.2L13 1.5Z" fill="#f59e0b" />
      <path d="M22 1.5L23.1 4.2L26 4.4L23.8 6.3L24.5 9.1L22 7.6L19.5 9.1L20.2 6.3L18 4.4L20.9 4.2L22 1.5Z" fill="#cbd5e1" />
    </svg>
  );
};

interface ActionBtnProps {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  tone?: 'default' | 'primary' | 'danger';
  layout?: 'row' | 'tile';
}

const ActionBtn: React.FC<ActionBtnProps> = ({
  icon,
  label,
  active,
  disabled = false,
  onClick,
  tone = 'default',
  layout = 'row',
}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={cn(
      'border transition-all active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lt-mobile-accent)] disabled:opacity-40 disabled:pointer-events-none',
      layout === 'tile'
        ? 'min-h-[54px] px-1.5 py-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium'
        : 'min-h-[40px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-medium',
      active
        ? 'bg-[#edf7f1] border-[#107c41]/55 text-[#0f5e32] font-semibold shadow-2xs'
        : tone === 'primary'
        ? 'bg-[#107c41] border-[#107c41] text-[var(--lt-accent-cta-text)] font-semibold hover:bg-[#0e6b38] shadow-2xs'
        : tone === 'danger'
        ? 'bg-rose-50/90 border-rose-200 text-rose-700 hover:bg-rose-100/70'
        : 'bg-white border-slate-200/90 text-slate-700 hover:bg-slate-50 active:bg-slate-100 shadow-2xs'
    )}
  >
    <span
      className={cn(
        'shrink-0',
        active ? 'text-[#107c41]' : tone === 'primary' ? 'text-[var(--lt-accent-cta-text)]' : tone === 'danger' ? 'text-rose-600' : 'text-slate-600'
      )}
    >
      {icon}
    </span>
    {label && <span className="truncate max-w-full leading-tight">{label}</span>}
  </button>
);

const ToolSection: React.FC<{
  icon: React.ReactNode;
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}> = ({ icon, title, action, children }) => (
  <section className="pt-3 border-t border-slate-200/80 first:pt-0 first:border-t-0 space-y-2.5">
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-6 h-6 rounded-md bg-[#edf7f1] text-[#107c41] flex items-center justify-center shrink-0">
          {icon}
        </span>
        <h3 className="text-xs font-semibold text-slate-800 truncate">
          {title}
        </h3>
      </div>
      {action}
    </div>
    {children}
  </section>
);

const SubSection: React.FC<{
  label: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}> = ({ label, icon, children }) => (
  <div className="space-y-1.5">
    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
      {icon && <span className="text-[#107c41]/80">{icon}</span>}
      <span>{label}</span>
    </div>
    {children}
  </div>
);

export const MobileToolsDrawer: React.FC<MobileToolsDrawerProps> = (props) => {
  if (!props.isOpen) return null;
  return <MobileToolsDrawerContent {...props} />;
};

const MobileToolsDrawerContent: React.FC<MobileToolsDrawerProps> = ({
  initialTab = 'format',
  onClose,
  activeCell,
  activeSheetName,
  currentStyle,
  sheets,
  activeSheetId,
  zoom,
  showGridlines,
  showFormulas = false,
  freezeHeaderRow = false,
  isAutoSave = true,
  isFormatPainterActive = false,
  activeTable = null,
  onToggleStyle,
  onApplyStyle,
  onApplyBorder,
  onMerge,
  onMergeStyles,
  onOpenFormatDialog,
  onClear,
  onCopy,
  onCut,
  onPaste,
  onPasteSpecial,
  onFormatPainter,
  onFillDirection,
  onApplyCFRule,
  onClearRules,
  onManageCFRules,
  onOpenPivotBuilder,
  onOpenSubtotalDialog,
  onFormatAsTable,
  onInsertTable,
  onTableOptionChange,
  onConvertToRange,
  onSort,
  onToggleFilter,
  onAutoSum,
  onRemoveDuplicates,
  onTextToColumns,
  onDataValidation,
  onInsertComment,
  onDeleteComment,
  onInsertLink,
  onInsertCheckbox,
  onInsertChart,
  onInsertSparkline,
  onToggleAI,
  onFindReplace,
  onSelectSpecial,
  onInsertCells,
  onDeleteCells,
  onInsertRow,
  onInsertColumn,
  onDeleteRow,
  onDeleteColumn,
  onFormatRowHeight,
  onFormatColWidth,
  onHideRow,
  onHideCol,
  onUnhideRow,
  onUnhideCol,
  onAutoFitCol,
  onAutoFitRow,
  onResizeRow,
  onResizeCol,
  onResetSize,
  onSwitchSheet,
  onAddSheet,
  onRenameSheet,
  onDuplicateSheet,
  onDeleteSheet,
  onMoveSheet,
  onSetSheetColor,
  onNewWorkbook,
  onImportCSV,
  onExport,
  onExportCSV,
  onSave,
  onToggleAutoSave,
  onToggleHistory,
  onOpenShortcuts,
  onOpenFunctions,
  onZoomChange,
  onToggleGridlines,
  onToggleShowFormulas,
  onToggleFreezeHeaderRow,
  freezePanes,
  onSetFreezePanes,
  onFreezeAtActiveCell,
  onOpenNameManager,
  onDefineName,
  onEvaluateFormula,
  onTracePrecedents,
  onTraceDependents,
  onRemoveAuditArrows,
  onErrorChecking,
  onRecalculateWorkbook,
  hasAuditHighlight = false,
  onFlashFill,
  onOpenGoalSeek,
  onOpenScenarios,
  scenariosCount = 0,
  onToggleWatchWindow,
  isWatchWindowOpen = false,
  watchCount = 0,
}) => {
  const { theme, setTheme } = useTheme();
  const [tab, setTab] = useState<MobileDrawerTab>(initialTab);
  const [prevInitialTab, setPrevInitialTab] = useState<MobileDrawerTab>(initialTab);
  const [isTall, setIsTall] = useState(false);

  const renderThemeIcon = (id: WorkspaceTheme) => {
    if (id === 'dark') return <Moon size={15} />;
    if (id === 'halloween') return <Flame size={15} />;
    return <Sun size={15} />;
  };

  const [borderLineStyle, setBorderLineStyle] = useState<LineStyle>('thin');
  const [borderLineColor, setBorderLineColor] = useState('#0f172a');
  const [showAllBorders, setShowAllBorders] = useState(false);
  const [showStyleGallery, setShowStyleGallery] = useState(false);
  const [cfSubSection, setCfSubSection] = useState<'highlight' | 'topbottom' | 'databars' | 'scales' | 'icons' | null>(null);

  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab);
    setTab(initialTab);
  }

  const activeTab: MobileDrawerTab = tab === 'table' && !activeTable ? 'format' : tab;

  useOverlayLayer({
    isOpen: true,
    onClose,
    trapFocus: false,
    restoreFocus: false,
  });

  const currentFontSize = currentStyle.fontSize || 13;
  const currentDecimals = typeof currentStyle.decimalPlaces === 'number' ? currentStyle.decimalPlaces : 2;
  const currentIndent = currentStyle.indent || 0;

  const tabs: { id: MobileDrawerTab; label: string; icon: React.ReactNode }[] = [
    { id: 'format', label: 'Home', icon: <Home size={14} /> },
    { id: 'insert', label: 'Insert', icon: <PlusCircle size={14} /> },
    { id: 'formulas', label: 'Formulas', icon: <FunctionSquare size={14} /> },
    { id: 'data', label: 'Data', icon: <Database size={14} /> },
    { id: 'layout', label: 'Sheet', icon: <LayoutGrid size={14} /> },
    { id: 'view', label: 'View', icon: <Eye size={14} /> },
    { id: 'sheets', label: 'File', icon: <FolderOpen size={14} /> },
    ...(activeTable ? [{ id: 'table' as const, label: 'Table', icon: <Table2 size={14} /> }] : []),
  ];

  const pasteSpecialItems: { mode: 'all' | 'values' | 'formulas' | 'formats' | 'transpose'; label: string; icon: React.ReactNode }[] = [
    { mode: 'all', label: 'All', icon: <ClipboardList size={13} /> },
    { mode: 'values', label: 'Values', icon: <Hash size={13} /> },
    { mode: 'formulas', label: 'Formulas', icon: <FunctionSquare size={13} /> },
    { mode: 'formats', label: 'Formats', icon: <Palette size={13} /> },
    { mode: 'transpose', label: 'Flip', icon: <FlipHorizontal2 size={13} /> },
  ];

  const formatDialogTabs: { id: 'Number' | 'Alignment' | 'Font' | 'Border' | 'Fill' | 'Protection'; icon: React.ReactNode }[] = [
    { id: 'Number', icon: <Hash size={13} /> },
    { id: 'Alignment', icon: <AlignLeft size={13} /> },
    { id: 'Font', icon: <Type size={13} /> },
    { id: 'Border', icon: <Grid3X3 size={13} /> },
    { id: 'Fill', icon: <PaintBucket size={13} /> },
    { id: 'Protection', icon: <Lock size={13} /> },
  ];

  const autoSumFns: { fn: 'SUM' | 'AVERAGE' | 'COUNT' | 'MAX' | 'MIN'; label: string; icon: React.ReactNode }[] = [
    { fn: 'SUM', label: 'SUM', icon: <Sigma size={13} /> },
    { fn: 'AVERAGE', label: 'AVG', icon: <Calculator size={13} /> },
    { fn: 'COUNT', label: 'COUNT', icon: <Hash size={13} /> },
    { fn: 'MAX', label: 'MAX', icon: <TrendingUp size={13} /> },
    { fn: 'MIN', label: 'MIN', icon: <TrendingDown size={13} /> },
  ];

  const selectSpecialItems: {
    type: 'formulas' | 'errors' | 'comments' | 'conditional' | 'constants' | 'validation' | 'blanks';
    label: string;
    icon: React.ReactNode;
  }[] = [
    { type: 'formulas', label: 'Formulas', icon: <FunctionSquare size={13} /> },
    { type: 'errors', label: 'Errors', icon: <AlertCircle size={13} /> },
    { type: 'comments', label: 'Notes', icon: <StickyNote size={13} /> },
    { type: 'conditional', label: 'Styled', icon: <Sparkles size={13} /> },
    { type: 'constants', label: 'Constants', icon: <Hash size={13} /> },
    { type: 'validation', label: 'Validated', icon: <ShieldCheck size={13} /> },
    { type: 'blanks', label: 'Blanks', icon: <Square size={13} /> },
  ];

  const grabStartYRef = useRef<number | null>(null);
  const grabStartTimeRef = useRef<number>(0);

  const handleGrabPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    grabStartYRef.current = e.clientY;
    grabStartTimeRef.current = performance.now();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if pointer capture is unavailable
    }
  };

  const handleGrabPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (grabStartYRef.current === null) return;
    const deltaY = e.clientY - grabStartYRef.current;
    const elapsedMs = Math.max(1, performance.now() - grabStartTimeRef.current);
    const velocityY = (deltaY / elapsedMs) * 1000;
    grabStartYRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (deltaY < -36 || velocityY < -420) {
      setIsTall(true);
    } else if (deltaY > 40 || velocityY > 420) {
      if (isTall) {
        setIsTall(false);
      } else {
        onClose();
      }
    }
  };

  return (
    <section
      aria-label="Workspace tools"
      className={cn(
        'md:hidden w-full flex-shrink-0 bg-[var(--lt-bg-surface)] text-[var(--lt-text-primary)] rounded-t-2xl border-t border-[var(--lt-border)] shadow-[0_-10px_30px_rgba(15,23,42,0.18)] flex flex-col overflow-hidden z-40 pb-safe animate-sheet-up transition-[height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
        isTall
          ? 'h-[60dvh] min-h-[320px] max-h-[500px]'
          : 'h-[44dvh] min-h-[250px] max-h-[370px]'
      )}
    >
      {/* Sheet Grab Handle & Excel Title Header */}
      <div className="bg-[var(--lt-bg-surface)] border-b border-[var(--lt-border)] flex-shrink-0">
        <div
          onPointerDown={handleGrabPointerDown}
          onPointerUp={handleGrabPointerUp}
          onPointerCancel={() => {
            grabStartYRef.current = null;
          }}
          className="pt-2 pb-1 flex justify-center touch-none cursor-grab active:cursor-grabbing"
          title="Drag up to expand or down to collapse"
        >
          <div className="w-10 h-1 rounded-full bg-[var(--lt-border-strong)]" aria-hidden="true" />
        </div>

        <div className="h-10 px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-md bg-[var(--lt-mobile-accent)] text-[var(--lt-accent-cta-text)] flex items-center justify-center shadow-2xs shrink-0">
              <FileSpreadsheet size={14} />
            </div>
            <span className="text-xs font-display font-bold text-[var(--lt-text-primary)] shrink-0">Ribbon</span>
            <span className="h-5 px-2 rounded border border-[var(--lt-mobile-accent)]/35 bg-[var(--lt-mobile-accent-soft)] text-[var(--lt-mobile-accent-text)] font-mono text-[11px] font-bold inline-flex items-center tabular-nums shrink-0">
              {activeCell || 'A1'}
            </span>
            {activeSheetName && (
              <span className="text-[11px] font-medium text-[var(--lt-text-muted)] truncate">
                {activeSheetName}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              onClick={() => setIsTall((prev) => !prev)}
              aria-label={isTall ? 'Compact tools panel' : 'Expand tools panel'}
              className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] transition-colors cursor-pointer"
            >
              {isTall ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close tools"
              className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Excel Ribbon Tab Strip */}
        <div
          role="tablist"
          aria-label="Ribbon tabs"
          className="px-2 bg-[var(--lt-ribbon-strip-bg)] border-t border-[var(--lt-border)] flex items-center gap-0.5 overflow-x-auto no-scrollbar"
        >
          {tabs.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setTab(item.id)}
                className={cn(
                  'relative min-h-[38px] px-2.5 text-xs inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lt-mobile-accent)]',
                  isActive
                    ? 'bg-[var(--lt-bg-surface)] text-[var(--lt-mobile-accent-text)] font-bold'
                    : item.id === 'table'
                    ? 'text-[var(--lt-mobile-accent-text)] font-semibold hover:bg-[var(--lt-bg-hover)]'
                    : 'text-[var(--lt-text-secondary)] font-medium hover:bg-[var(--lt-bg-hover)] hover:text-[var(--lt-text-primary)]'
                )}
              >
                <span className={isActive || item.id === 'table' ? 'text-[var(--lt-mobile-accent-text)]' : 'text-[var(--lt-text-muted)]'}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[var(--lt-mobile-accent)]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Excel Command Canvas */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 bg-[var(--lt-bg-surface)]">
        <div key={activeTab} className="space-y-3 animate-panel-enter">
        {activeTab === 'format' && (
          <>
            {/* SECTION 1: CLIPBOARD & PAINTER */}
            <ToolSection icon={<Scissors size={13} />} title="Clipboard">
              <div className="grid grid-cols-4 gap-1.5">
                <ActionBtn layout="tile" icon={<Scissors size={16} />} label="Cut" onClick={() => onCut?.()} />
                <ActionBtn layout="tile" icon={<Copy size={16} />} label="Copy" onClick={() => onCopy?.()} />
                <ActionBtn layout="tile" icon={<Clipboard size={16} />} label="Paste" onClick={() => onPaste?.()} />
                <ActionBtn
                  layout="tile"
                  icon={<Paintbrush size={16} />}
                  label="Painter"
                  active={isFormatPainterActive}
                  onClick={() => onFormatPainter?.()}
                />
              </div>
              {onPasteSpecial && (
                <SubSection label="Paste Special" icon={<ArrowLeftRight size={11} />}>
                  <div className="grid grid-cols-5 gap-1">
                    {pasteSpecialItems.map((item) => (
                      <button
                        key={item.mode}
                        type="button"
                        onClick={() => onPasteSpecial(item.mode)}
                        className="min-h-[44px] px-1 rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-[#edf7f1] hover:border-[#107c41]/40 text-[10px] font-medium text-slate-700 flex flex-col items-center justify-center gap-0.5 active:scale-[0.98] cursor-pointer"
                      >
                        <span className="text-[#107c41]">{item.icon}</span>
                        <span className="truncate max-w-full">{item.label}</span>
                      </button>
                    ))}
                  </div>
                </SubSection>
              )}
            </ToolSection>

            {/* SECTION 2: FONT & TEXT */}
            <ToolSection icon={<Type size={13} />} title="Font">
              <div className="flex items-center gap-1.5">
                <ModernSelect
                  ariaLabel="Font Family"
                  searchable
                  className="flex-1 min-w-0"
                  triggerClassName="h-10 rounded-xl bg-[var(--lt-bg-subtle)]"
                  value={currentStyle.fontFamily || 'DM Sans'}
                  onChange={(val) => onToggleStyle('fontFamily', val)}
                  options={FONTS.map((font) => ({
                    value: font,
                    label: <span style={{ fontFamily: font }}>{font}</span>,
                    searchTerms: font,
                  }))}
                />
                <ModernSelect
                  ariaLabel="Font Size"
                  className="w-[74px] shrink-0"
                  triggerClassName="h-10 px-2 rounded-xl bg-[var(--lt-bg-subtle)] font-mono font-semibold tabular-nums"
                  value={currentFontSize}
                  onChange={(val) => onToggleStyle('fontSize', Number(val))}
                  options={[
                    ...(!FONT_SIZES.includes(currentFontSize)
                      ? [{ value: currentFontSize, label: `${currentFontSize}pt`, searchTerms: String(currentFontSize) }]
                      : []),
                    ...FONT_SIZES.map((sz) => ({
                      value: sz,
                      label: `${sz}pt`,
                      searchTerms: `${sz} ${sz}pt`,
                    })),
                  ]}
                />
                <div className="flex items-center gap-0.5 bg-slate-50 border border-slate-200 rounded-lg p-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleStyle('fontSize', Math.max(8, currentFontSize - 2))}
                    className="h-8 w-8 rounded-md bg-white border border-slate-200 text-slate-700 inline-flex items-center justify-center hover:border-[#107c41] cursor-pointer"
                    aria-label="Decrease font size"
                  >
                    <span className="inline-flex items-center text-[11px] font-bold">
                      A<ChevronDown size={10} />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleStyle('fontSize', Math.min(72, currentFontSize + 2))}
                    className="h-8 w-8 rounded-md bg-white border border-slate-200 text-slate-700 inline-flex items-center justify-center hover:border-[#107c41] cursor-pointer"
                    aria-label="Increase font size"
                  >
                    <span className="inline-flex items-center text-[11px] font-bold">
                      A<ChevronUp size={10} />
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                <ActionBtn icon={<Bold size={15} />} label="Bold" active={!!currentStyle.bold} onClick={() => onToggleStyle('bold', !currentStyle.bold)} />
                <ActionBtn icon={<Italic size={15} />} label="Italic" active={!!currentStyle.italic} onClick={() => onToggleStyle('italic', !currentStyle.italic)} />
                <ActionBtn icon={<Underline size={15} />} label="Under" active={!!currentStyle.underline} onClick={() => onToggleStyle('underline', !currentStyle.underline)} />
                <ActionBtn icon={<WrapText size={15} />} label="Wrap" active={!!currentStyle.wrapText} onClick={() => onToggleStyle('wrapText', !currentStyle.wrapText)} />
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-2">
                  <span className="w-11 shrink-0 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--lt-text-secondary)]">
                    <span
                      className="text-xs font-extrabold leading-none border-b-2 px-0.5"
                      style={{ borderColor: currentStyle.color || 'var(--lt-mobile-accent)' }}
                    >
                      A
                    </span>
                    <span>Text</span>
                  </span>
                  <div className="flex-1 grid grid-cols-8 gap-1">
                    {FONT_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        data-preserve-fill="true"
                        data-swatch="true"
                        onClick={() => onToggleStyle('color', c)}
                        className={cn(
                          'h-8 rounded-lg border flex items-center justify-center text-[11px] font-bold cursor-pointer',
                          currentStyle.color === c ? 'ring-2 ring-[var(--lt-mobile-accent)] border-[var(--lt-mobile-accent)]' : 'border-[var(--lt-border)]'
                        )}
                        style={{ backgroundColor: c, color: c === '#ffffff' || c === '#d97706' ? '#0f172a' : '#ffffff' }}
                        aria-label={`Font color ${c}`}
                      >
                        A
                      </button>
                    ))}
                  </div>
                  <ColorControlButton
                    title="Font Color"
                    role="font"
                    currentColor={currentStyle.color || undefined}
                    referenceColor={currentStyle.bg && currentStyle.bg !== 'transparent' ? currentStyle.bg : '#FFFFFF'}
                    allowAutomatic
                    automaticLabel="Automatic"
                    onSelectColor={(c) => onToggleStyle('color', c)}
                    onResetAutomatic={() => onToggleStyle('color', '')}
                  >
                    {({ triggerRef, isPopoverOpen, togglePopover }) => (
                      <button
                        ref={triggerRef}
                        type="button"
                        onClick={togglePopover}
                        aria-label="More font colors"
                        aria-expanded={isPopoverOpen}
                        title="Font color palette & studio"
                        className={cn(
                          'h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer shrink-0 transition-colors',
                          isPopoverOpen
                            ? 'bg-[var(--lt-accent-soft)] border-[var(--lt-accent-border)] text-[var(--lt-accent-text)]'
                            : 'bg-[var(--lt-bg-subtle)] border-[var(--lt-border)] text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]'
                        )}
                      >
                        <Plus size={14} />
                      </button>
                    )}
                  </ColorControlButton>
                </div>

                <div className="flex items-center gap-2">
                  <span className="w-11 shrink-0 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--lt-text-secondary)]">
                    <PaintBucket size={13} className="text-[var(--lt-mobile-accent)]" />
                    <span>Fill</span>
                  </span>
                  <div className="flex-1 grid grid-cols-8 gap-1">
                    {FILL_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        data-preserve-fill="true"
                        data-swatch="true"
                        onClick={() => onToggleStyle('bg', c === 'transparent' ? undefined : c)}
                        className={cn(
                          'h-8 rounded-lg border relative overflow-hidden cursor-pointer',
                          (c === 'transparent' ? !currentStyle.bg || currentStyle.bg === 'transparent' : currentStyle.bg === c)
                            ? 'ring-2 ring-[var(--lt-mobile-accent)] border-[var(--lt-mobile-accent)]'
                            : 'border-[var(--lt-border)]'
                        )}
                        style={
                          c === 'transparent'
                            ? {
                                backgroundColor: '#ffffff',
                                backgroundImage:
                                  'linear-gradient(to top right, transparent calc(50% - 1px), #ef4444 calc(50% - 0.5px), #ef4444 calc(50% + 0.5px), transparent calc(50% + 1px))',
                              }
                            : { backgroundColor: c }
                        }
                        aria-label={c === 'transparent' ? 'No fill color' : `Fill color ${c}`}
                      />
                    ))}
                  </div>
                  <ColorControlButton
                    title="Fill Color"
                    role="fill"
                    currentColor={currentStyle.bg && currentStyle.bg !== 'transparent' ? currentStyle.bg : undefined}
                    referenceColor={currentStyle.color || '#0F172A'}
                    allowAutomatic
                    automaticLabel="No Fill Color"
                    onSelectColor={(c) => onToggleStyle('bg', c || 'transparent')}
                    onResetAutomatic={() => onToggleStyle('bg', 'transparent')}
                  >
                    {({ triggerRef, isPopoverOpen, togglePopover }) => (
                      <button
                        ref={triggerRef}
                        type="button"
                        onClick={togglePopover}
                        aria-label="More fill colors"
                        aria-expanded={isPopoverOpen}
                        title="Fill color palette & studio"
                        className={cn(
                          'h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer shrink-0 transition-colors',
                          isPopoverOpen
                            ? 'bg-[var(--lt-accent-soft)] border-[var(--lt-accent-border)] text-[var(--lt-accent-text)]'
                            : 'bg-[var(--lt-bg-subtle)] border-[var(--lt-border)] text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]'
                        )}
                      >
                        <Plus size={14} />
                      </button>
                    )}
                  </ColorControlButton>
                </div>
              </div>
            </ToolSection>

            {/* SECTION 3: BORDERS */}
            {onApplyBorder && (
              <ToolSection
                icon={<Grid3X3 size={13} />}
                title="Borders"
                action={
                  <button
                    type="button"
                    onClick={() => setShowAllBorders((prev) => !prev)}
                    className="text-[11px] font-semibold text-[#107c41] inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>{showAllBorders ? 'Less' : 'Style & All 12'}</span>
                    <ChevronDown size={13} className={cn('transition-transform', showAllBorders && 'rotate-180')} />
                  </button>
                }
              >
                <div className="grid grid-cols-5 gap-1.5">
                  {(
                    [
                      ['all', 'All', borderLineStyle],
                      ['outside', 'Outer', borderLineStyle],
                      ['bottom', 'Bottom', borderLineStyle],
                      ['thick-bottom', 'Thick', 'thick'],
                      ['none', 'None', borderLineStyle],
                    ] as const
                  ).map(([placement, label, styleOverride]) => (
                    <button
                      key={placement}
                      type="button"
                      onClick={() => onApplyBorder(placement, styleOverride, borderLineColor)}
                      className={cn(
                        'min-h-[48px] px-1 rounded-xl border flex flex-col items-center justify-center gap-1 text-[10px] font-semibold active:scale-[0.98] cursor-pointer',
                        placement === 'none'
                          ? 'border-rose-200 bg-rose-50/60 text-rose-700'
                          : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-[#edf7f1]'
                      )}
                    >
                      <BorderGlyph placement={placement} color={borderLineColor} />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                <AnimatePresence initial={false}>
                  {showAllBorders && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="space-y-2.5 pt-1">
                        <SubSection label="All Placements">
                          <div className="grid grid-cols-4 gap-1.5">
                            {BORDER_PLACEMENTS.map((bp) => (
                              <button
                                key={bp.id}
                                type="button"
                                onClick={() => onApplyBorder(bp.id, borderLineStyle, borderLineColor)}
                                className={cn(
                                  'min-h-[40px] px-1.5 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                                  bp.id === 'none'
                                    ? 'border-rose-200 bg-rose-50/60 text-rose-700'
                                    : 'border-slate-200 bg-white text-slate-700 active:bg-[#edf7f1]'
                                )}
                              >
                                <BorderGlyph placement={bp.id} color={borderLineColor} />
                                <span className="truncate">{bp.label}</span>
                              </button>
                            ))}
                          </div>
                        </SubSection>

                        <SubSection label="Line Style">
                          <div className="grid grid-cols-5 gap-1">
                            {BORDER_LINE_STYLES.map((ls) => (
                              <button
                                key={ls.id}
                                type="button"
                                onClick={() => setBorderLineStyle(ls.id)}
                                className={cn(
                                  'min-h-[42px] px-1 rounded-lg border text-[10px] font-medium flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer',
                                  borderLineStyle === ls.id
                                    ? 'bg-[#edf7f1] border-[#107c41]/50 text-[#0f5e32] font-semibold'
                                    : 'bg-white border-slate-200 text-slate-600'
                                )}
                              >
                                <LineStyleGlyph lineStyle={ls.id} />
                                <span>{ls.label}</span>
                              </button>
                            ))}
                          </div>
                        </SubSection>

                        <SubSection label="Line Color">
                          <div className="flex items-center gap-1.5">
                            <div className="flex-1 grid grid-cols-10 gap-1">
                              {BORDER_COLOR_SWATCHES.map((col) => (
                                <button
                                  key={col}
                                  type="button"
                                  data-preserve-fill="true"
                                  data-swatch="true"
                                  onClick={() => setBorderLineColor(col)}
                                  className={cn(
                                    'h-7 rounded-md border transition-transform active:scale-95 cursor-pointer',
                                    borderLineColor === col ? 'ring-2 ring-[var(--lt-mobile-accent)] ring-offset-1 border-[var(--lt-mobile-accent)]' : 'border-[var(--lt-border)]'
                                  )}
                                  style={{ backgroundColor: col }}
                                  aria-label={`Border color ${col}`}
                                />
                              ))}
                            </div>
                            <ColorControlButton
                              title="Border Line Color"
                              role="border"
                              currentColor={borderLineColor}
                              allowAutomatic={false}
                              onSelectColor={(c) => setBorderLineColor(c)}
                            >
                              {({ triggerRef, isPopoverOpen, togglePopover }) => (
                                <button
                                  ref={triggerRef}
                                  type="button"
                                  onClick={togglePopover}
                                  aria-label="More border line colors"
                                  aria-expanded={isPopoverOpen}
                                  title="Border color palette & studio"
                                  className={cn(
                                    'h-7 w-7 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors',
                                    isPopoverOpen
                                      ? 'bg-[var(--lt-accent-soft)] border-[var(--lt-accent-border)] text-[var(--lt-accent-text)]'
                                      : 'bg-[var(--lt-bg-subtle)] border-[var(--lt-border)] text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]'
                                  )}
                                >
                                  <Plus size={13} />
                                </button>
                              )}
                            </ColorControlButton>
                          </div>
                        </SubSection>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </ToolSection>
            )}

            {/* SECTION 4: ALIGNMENT & MERGE */}
            <ToolSection icon={<AlignLeft size={13} />} title="Alignment & Merge">
              <SubSection label="Horizontal & Vertical Alignment">
                <div className="grid grid-cols-3 gap-1.5">
                  <ActionBtn icon={<AlignLeft size={15} />} label="Left" active={currentStyle.align === 'left'} onClick={() => onToggleStyle('align', 'left')} />
                  <ActionBtn icon={<AlignCenter size={15} />} label="Center" active={currentStyle.align === 'center'} onClick={() => onToggleStyle('align', 'center')} />
                  <ActionBtn icon={<AlignRight size={15} />} label="Right" active={currentStyle.align === 'right'} onClick={() => onToggleStyle('align', 'right')} />
                  <ActionBtn icon={<AlignVerticalJustifyStart size={15} />} label="Top" active={currentStyle.verticalAlign === 'top'} onClick={() => onToggleStyle('verticalAlign', 'top')} />
                  <ActionBtn icon={<AlignVerticalJustifyCenter size={15} />} label="Middle" active={currentStyle.verticalAlign === 'middle'} onClick={() => onToggleStyle('verticalAlign', 'middle')} />
                  <ActionBtn icon={<AlignVerticalJustifyEnd size={15} />} label="Bottom" active={currentStyle.verticalAlign === 'bottom'} onClick={() => onToggleStyle('verticalAlign', 'bottom')} />
                </div>
              </SubSection>

              <SubSection label="Indent & Text Orientation" icon={<Compass size={11} />}>
                <div className="flex items-center gap-1.5">
                  <ActionBtn icon={<IndentDecrease size={15} />} label="Ind -" onClick={() => onToggleStyle('indent', Math.max(0, currentIndent - 1))} />
                  <ActionBtn icon={<IndentIncrease size={15} />} label="Ind +" onClick={() => onToggleStyle('indent', Math.min(8, currentIndent + 1))} />
                  <ModernSelect
                    ariaLabel="Text Orientation"
                    className="flex-1 min-w-0"
                    triggerClassName="h-10 rounded-xl bg-[var(--lt-bg-subtle)]"
                    value={currentStyle.verticalText ? 'vertical' : String(currentStyle.textRotation || 0)}
                    onChange={(val) => {
                      if (val === 'vertical') {
                        onApplyStyle?.({ textRotation: 0, verticalText: true });
                      } else {
                        onApplyStyle?.({ textRotation: Number(val), verticalText: false });
                      }
                    }}
                    options={[
                      { value: '0', label: 'Horizontal (0°)' },
                      { value: '45', label: 'Angle Counterclockwise (45°)' },
                      { value: '-45', label: 'Angle Clockwise (-45°)' },
                      { value: '90', label: 'Rotate Up (90°)' },
                      { value: '-90', label: 'Rotate Down (-90°)' },
                      { value: 'vertical', label: 'Vertical Stack' },
                    ]}
                  />
                </div>
              </SubSection>

              <SubSection label="Merge Options" icon={<Merge size={11} />}>
                <div className="grid grid-cols-4 gap-1.5">
                  <ActionBtn layout="tile" icon={<Merge size={15} />} label="Center" onClick={() => onMerge?.('center')} />
                  <ActionBtn layout="tile" icon={<ArrowRight size={15} />} label="Across" onClick={() => onMerge?.('across')} />
                  <ActionBtn layout="tile" icon={<Grid size={15} />} label="Cells" onClick={() => onMerge?.('cells')} />
                  <ActionBtn layout="tile" icon={<Square size={15} />} label="Unmerge" onClick={() => onMerge?.('unmerge')} />
                </div>
              </SubSection>
            </ToolSection>

            {/* SECTION 5: NUMBER FORMATTING */}
            <ToolSection icon={<Hash size={13} />} title="Number">
              <div className="grid grid-cols-5 gap-1.5">
                <ActionBtn layout="tile" icon={<DollarSign size={16} />} label="Currency" active={currentStyle.format === 'currency'} onClick={() => onToggleStyle('format', 'currency')} />
                <ActionBtn layout="tile" icon={<Percent size={16} />} label="Percent" active={currentStyle.format === 'percent'} onClick={() => onToggleStyle('format', 'percent')} />
                <ActionBtn layout="tile" icon={<span className="font-mono font-bold text-sm leading-none">,</span>} label="Comma" active={currentStyle.format === 'comma'} onClick={() => onToggleStyle('format', 'comma')} />
                <ActionBtn layout="tile" icon={<DecimalGlyph direction="increase" />} label="Add .0" onClick={() => onToggleStyle('decimalPlaces', Math.min(6, currentDecimals + 1))} />
                <ActionBtn layout="tile" icon={<DecimalGlyph direction="decrease" />} label="Less .0" onClick={() => onToggleStyle('decimalPlaces', Math.max(0, currentDecimals - 1))} />
              </div>
              <div className="flex items-center gap-2">
                <ModernSelect
                  ariaLabel="Number format preset"
                  searchable
                  className="flex-1 min-w-0"
                  triggerClassName="h-10 rounded-xl bg-[var(--lt-bg-subtle)]"
                  value={currentStyle.format || 'general'}
                  onChange={(val) => onToggleStyle('format', val)}
                  options={NUMBER_FORMATS.map((fmt) => ({
                    value: fmt.id,
                    label: fmt.label,
                    searchTerms: fmt.label,
                  }))}
                />
                <ActionBtn icon={<SlidersHorizontal size={14} />} label="More..." onClick={() => { onClose(); onOpenFormatDialog('Number'); }} />
              </div>
            </ToolSection>

            {/* SECTION 6: STYLES & CONDITIONAL FORMATTING */}
            <ToolSection
              icon={<Sparkles size={13} />}
              title="Styles & Rules"
              action={
                onMergeStyles && (
                  <button type="button" onClick={() => { onClose(); onMergeStyles(); }} className="text-[11px] font-semibold text-[#107c41] cursor-pointer">
                    Merge Styles...
                  </button>
                )
              }
            >
              <SubSection label="Cell Styles">
                <div className="grid grid-cols-4 gap-1.5">
                  {CELL_STYLE_CATEGORIES[0].items.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      data-preserve-fill="true"
                      onClick={() => onApplyStyle?.(preset.style)}
                      className={cn('min-h-[38px] rounded-lg border text-xs font-semibold px-2 cursor-pointer', preset.previewClass)}
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowStyleGallery((prev) => !prev)}
                  className="text-[11px] font-semibold text-[#107c41] inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{showStyleGallery ? 'Hide full style gallery' : 'Browse Data, Heading & Accent styles'}</span>
                  <ChevronDown size={12} className={cn('transition-transform', showStyleGallery && 'rotate-180')} />
                </button>
                <AnimatePresence initial={false}>
                  {showStyleGallery && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="space-y-2.5 pt-1">
                        {CELL_STYLE_CATEGORIES.slice(1).map((group) => (
                          <SubSection key={group.category} label={group.category}>
                            <div className="grid grid-cols-4 gap-1.5">
                              {group.items.map((preset) => (
                                <button
                                  key={preset.name}
                                  type="button"
                                  data-preserve-fill="true"
                                  onClick={() => onApplyStyle?.(preset.style)}
                                  className={cn('min-h-[36px] rounded-lg border text-[11px] font-medium px-1.5 truncate transition-transform active:scale-[0.98] cursor-pointer', preset.previewClass)}
                                >
                                  {preset.name}
                                </button>
                              ))}
                            </div>
                          </SubSection>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </SubSection>

              <SubSection label="Conditional Formatting Rules">
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
                  {(
                    [
                      ['highlight', 'Highlight', Highlighter],
                      ['topbottom', 'Top/Btm', Percent],
                      ['databars', 'Data Bars', BarChart],
                      ['scales', 'Scales', Palette],
                      ['icons', 'Icons', Shapes],
                    ] as const
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCfSubSection((prev) => (prev === id ? null : id))}
                      className={cn(
                        'min-h-[36px] px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer',
                        cfSubSection === id
                          ? 'bg-[#edf7f1] border-[#107c41]/50 text-[#0f5e32] font-semibold'
                          : 'bg-slate-50/70 border-slate-200 text-slate-700'
                      )}
                    >
                      <Icon size={13} className={cfSubSection === id ? 'text-[#107c41]' : 'text-slate-500'} />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                <AnimatePresence initial={false}>
                  {cfSubSection && (
                    <motion.div
                      key={cfSubSection}
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      {cfSubSection === 'highlight' && (
                        <div className="grid grid-cols-3 gap-1.5 pt-1">
                          <button type="button" onClick={() => onApplyCFRule?.('greaterThan')} className="min-h-[38px] px-2 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer">
                            <TrendingUp size={12} /> <span>Greater Than</span>
                          </button>
                          <button type="button" onClick={() => onApplyCFRule?.('lessThan')} className="min-h-[38px] px-2 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer">
                            <TrendingDown size={12} /> <span>Less Than</span>
                          </button>
                          <button type="button" onClick={() => onApplyCFRule?.('between')} className="min-h-[38px] px-2 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer">
                            <ArrowLeftRight size={12} /> <span>Between</span>
                          </button>
                          <button type="button" onClick={() => onApplyCFRule?.('equal')} className="min-h-[38px] px-2 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer">
                            <Equal size={12} /> <span>Equal To</span>
                          </button>
                          <button type="button" onClick={() => onApplyCFRule?.('containsText')} className="min-h-[38px] px-2 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer">
                            <Type size={12} /> <span>Text Contains</span>
                          </button>
                          <button type="button" onClick={() => onApplyCFRule?.('dateOccurring')} className="min-h-[38px] px-2 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer">
                            <Calendar size={12} /> <span>Date Occur</span>
                          </button>
                          <button type="button" onClick={() => onApplyCFRule?.('duplicate')} className="min-h-[38px] px-2 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer col-span-3">
                            <CopyCheck size={13} /> <span>Duplicate Values</span>
                          </button>
                        </div>
                      )}

                      {cfSubSection === 'topbottom' && (
                        <div className="grid grid-cols-3 gap-1.5 pt-1">
                          <button type="button" onClick={() => onApplyCFRule?.('topN')} className="min-h-[38px] px-2 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 inline-flex items-center justify-center gap-1 cursor-pointer">
                            <ArrowUp size={12} className="text-[#107c41]" /> <span>Top 10</span>
                          </button>
                          <button type="button" onClick={() => onApplyCFRule?.('topPercent')} className="min-h-[38px] px-2 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 inline-flex items-center justify-center gap-1 cursor-pointer">
                            <Percent size={12} className="text-[#107c41]" /> <span>Top 10%</span>
                          </button>
                          <button type="button" onClick={() => onApplyCFRule?.('bottomN')} className="min-h-[38px] px-2 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 inline-flex items-center justify-center gap-1 cursor-pointer">
                            <ArrowDown size={12} className="text-rose-600" /> <span>Btm 10</span>
                          </button>
                          <button type="button" onClick={() => onApplyCFRule?.('bottomPercent')} className="min-h-[38px] px-2 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 inline-flex items-center justify-center gap-1 cursor-pointer">
                            <Percent size={12} className="text-rose-600" /> <span>Btm 10%</span>
                          </button>
                          <button type="button" onClick={() => onApplyCFRule?.('aboveAverage')} className="min-h-[38px] px-2 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 inline-flex items-center justify-center gap-1 cursor-pointer">
                            <TrendingUp size={12} className="text-[#107c41]" /> <span>Above Avg</span>
                          </button>
                          <button type="button" onClick={() => onApplyCFRule?.('belowAverage')} className="min-h-[38px] px-2 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 inline-flex items-center justify-center gap-1 cursor-pointer">
                            <TrendingDown size={12} className="text-amber-600" /> <span>Below Avg</span>
                          </button>
                        </div>
                      )}

                      {cfSubSection === 'databars' && (
                        <div className="grid grid-cols-6 gap-1.5 pt-1">
                          {CF_BAR_COLORS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => onApplyCFRule?.('databar', c)}
                              className="h-10 rounded-lg border border-slate-200 bg-white p-1.5 flex flex-col justify-center gap-1 cursor-pointer"
                              aria-label={`Data bar ${c}`}
                            >
                              <span className="h-1.5 w-full rounded-sm" style={{ backgroundColor: c }} />
                              <span className="h-1.5 w-2/3 rounded-sm opacity-75" style={{ backgroundColor: c }} />
                            </button>
                          ))}
                        </div>
                      )}

                      {cfSubSection === 'scales' && (
                        <div className="grid grid-cols-4 gap-1.5 pt-1">
                          {CF_COLOR_SCALES.map((scale, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => onApplyCFRule?.('colorscale', scale)}
                              className="h-9 rounded-lg border border-slate-200 overflow-hidden grid grid-cols-3 cursor-pointer"
                              aria-label={`Color scale ${idx + 1}`}
                            >
                              <span style={{ backgroundColor: scale[0] }} />
                              <span style={{ backgroundColor: scale[1] }} />
                              <span style={{ backgroundColor: scale[2] }} />
                            </button>
                          ))}
                        </div>
                      )}

                      {cfSubSection === 'icons' && (
                        <div className="grid grid-cols-3 gap-1.5 pt-1">
                          <button type="button" onClick={() => onApplyCFRule?.('iconset', 'arrows')} className="min-h-[42px] px-2 rounded-lg border border-slate-200 bg-white text-[10px] font-semibold text-slate-700 flex flex-col items-center justify-center gap-1 cursor-pointer">
                            <IconSetGlyph kind="arrows" />
                            <span>Traffic Shapes</span>
                          </button>
                          <button type="button" onClick={() => onApplyCFRule?.('iconset', 'signalDots')} className="min-h-[42px] px-2 rounded-lg border border-slate-200 bg-white text-[10px] font-semibold text-slate-700 flex flex-col items-center justify-center gap-1 cursor-pointer">
                            <IconSetGlyph kind="dots" />
                            <span>Signal Dots</span>
                          </button>
                          <button type="button" onClick={() => onApplyCFRule?.('iconset', 'stars')} className="min-h-[42px] px-2 rounded-lg border border-slate-200 bg-white text-[10px] font-semibold text-slate-700 flex flex-col items-center justify-center gap-1 cursor-pointer">
                            <IconSetGlyph kind="stars" />
                            <span>Star Ratings</span>
                          </button>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                  {onManageCFRules && (
                    <ActionBtn icon={<SlidersHorizontal size={13} />} label="Manage Rules..." onClick={() => { onClose(); onManageCFRules(); }} />
                  )}
                  {onClearRules && (
                    <ActionBtn icon={<Eraser size={13} />} label="Clear Selection" onClick={() => onClearRules('selection')} />
                  )}
                </div>
                {onClearRules && (
                  <ActionBtn icon={<Trash2 size={13} />} label="Clear Sheet Rules" tone="danger" onClick={() => onClearRules('sheet')} />
                )}
              </SubSection>

              {onFormatAsTable && (
                <SubSection label="Format as Table Presets" icon={<Table2 size={11} />}>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                    {TABLE_STYLES.map((st) => (
                      <button
                        key={st.name}
                        type="button"
                        onClick={() => {
                          onClose();
                          onFormatAsTable(st);
                        }}
                        className="h-9 w-11 rounded-lg border border-slate-200 overflow-hidden flex flex-col shrink-0 cursor-pointer"
                        title={st.name}
                      >
                        <span className="h-3 w-full" style={{ backgroundColor: st.headerBg }} />
                        <span className="flex-1 w-full" style={{ backgroundColor: st.rowOddBg }} />
                      </button>
                    ))}
                  </div>
                </SubSection>
              )}
            </ToolSection>

            {/* SECTION 7: FORMAT DIALOG & CLEAR */}
            <ToolSection icon={<SlidersHorizontal size={13} />} title="Format Cells & Clear">
              <SubSection label="Open Format Cells Tab">
                <div className="grid grid-cols-3 gap-1.5">
                  {formatDialogTabs.map((dlgTab) => (
                    <button
                      key={dlgTab.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenFormatDialog(dlgTab.id);
                      }}
                      className="min-h-[38px] px-2 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-[#edf7f1] text-[11px] font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span className="text-[#107c41]">{dlgTab.icon}</span>
                      <span>{dlgTab.id}</span>
                    </button>
                  ))}
                </div>
              </SubSection>
              <SubSection label="Clear Selection" icon={<Eraser size={11} />}>
                <div className="grid grid-cols-3 gap-1.5">
                  <ActionBtn icon={<Eraser size={14} />} label="Values" onClick={() => onClear('contents')} />
                  <ActionBtn icon={<Paintbrush size={14} />} label="Format" onClick={() => onClear('formats')} />
                  <ActionBtn icon={<Trash2 size={14} />} label="Clear All" tone="danger" onClick={() => onClear('all')} />
                </div>
              </SubSection>
            </ToolSection>
          </>
        )}

        {activeTab === 'insert' && (
          <>
            {onOpenFunctions && (
              <ToolSection icon={<FunctionSquare size={13} />} title="Formulas">
                <ActionBtn
                  icon={<FunctionSquare size={16} />}
                  label="Browse & Insert Lattice Function (fx)"
                  tone="primary"
                  onClick={() => {
                    onClose();
                    onOpenFunctions();
                  }}
                />
              </ToolSection>
            )}

            <ToolSection icon={<Table2 size={13} />} title="Tables & Summaries">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<Table2 size={15} className="text-[#107c41]" />} label="Create Table..." onClick={() => { onClose(); onInsertTable?.(); }} />
                {onOpenPivotBuilder ? (
                  <ActionBtn icon={<Layers size={15} className="text-blue-600" />} label="Pivot Summary..." onClick={() => { onClose(); onOpenPivotBuilder(); }} />
                ) : (
                  <ActionBtn
                    icon={<Table2 size={15} className="text-[#107c41]" />}
                    label="Quick Styled Table"
                    onClick={() => {
                      onClose();
                      onFormatAsTable?.(TABLE_STYLES[0]);
                    }}
                  />
                )}
              </div>
              {onFormatAsTable && (
                <SubSection label="Table Style Gallery">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                    {TABLE_STYLES.map((st) => (
                      <button
                        key={st.name}
                        type="button"
                        onClick={() => {
                          onClose();
                          onFormatAsTable(st);
                        }}
                        className="h-9 w-11 rounded-lg border border-slate-200 overflow-hidden flex flex-col shrink-0 cursor-pointer"
                        title={st.name}
                      >
                        <span className="h-3 w-full" style={{ backgroundColor: st.headerBg }} />
                        <span className="flex-1 w-full" style={{ backgroundColor: st.rowOddBg }} />
                      </button>
                    ))}
                  </div>
                </SubSection>
              )}
            </ToolSection>

            <ToolSection icon={<BarChart3 size={13} />} title="Charts">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<BarChart3 size={15} className="text-[#107c41]" />} label="Column Chart" onClick={() => onInsertChart?.('column')} />
                <ActionBtn icon={<BarChartHorizontal size={15} className="text-sky-600" />} label="Bar Chart" onClick={() => onInsertChart?.('bar')} />
                <ActionBtn icon={<LineChart size={15} className="text-blue-600" />} label="Line Chart" onClick={() => onInsertChart?.('line')} />
                <ActionBtn icon={<AreaChart size={15} className="text-teal-600" />} label="Area Chart" onClick={() => onInsertChart?.('area')} />
                <ActionBtn icon={<PieChart size={15} className="text-amber-600" />} label="Pie Chart" onClick={() => onInsertChart?.('pie')} />
                <ActionBtn icon={<ScatterChart size={15} className="text-rose-500" />} label="Scatter Chart" onClick={() => onInsertChart?.('scatter')} />
              </div>
            </ToolSection>

            <ToolSection icon={<Activity size={13} />} title="Sparklines">
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn layout="tile" icon={<SparklineGlyph kind="line" />} label="Line" onClick={() => onInsertSparkline?.('line')} />
                <ActionBtn layout="tile" icon={<SparklineGlyph kind="column" />} label="Column" onClick={() => onInsertSparkline?.('column')} />
                <ActionBtn layout="tile" icon={<SparklineGlyph kind="winloss" />} label="Win/Loss" onClick={() => onInsertSparkline?.('winloss')} />
              </div>
            </ToolSection>

            <ToolSection icon={<CheckSquare size={13} />} title="Cell Elements">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<CheckSquare size={15} className="text-[#107c41]" />} label="Checkbox" onClick={() => onInsertCheckbox()} />
                <ActionBtn icon={<Link2 size={15} className="text-blue-600" />} label="Hyperlink" onClick={() => { onClose(); onInsertLink?.(); }} />
                <ActionBtn icon={<MessageSquare size={15} className="text-amber-600" />} label="Add / Edit Note" onClick={() => { onClose(); onInsertComment(); }} />
                <ActionBtn icon={<Trash2 size={15} />} label="Delete Note" tone="danger" onClick={() => onDeleteComment?.()} />
              </div>
            </ToolSection>
          </>
        )}

        {activeTab === 'formulas' && (
          <>
            <ToolSection icon={<FunctionSquare size={13} />} title="Function Library">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn
                  icon={<FunctionSquare size={15} className="text-[#107c41]" />}
                  label="Insert Function"
                  tone="primary"
                  onClick={() => { onClose(); onOpenFunctions?.(); }}
                />
                <ActionBtn
                  icon={<RefreshCw size={15} />}
                  label="Calculate Now"
                  onClick={() => onRecalculateWorkbook?.()}
                />
              </div>
              <SubSection label="Quick AutoSum">
                <div className="grid grid-cols-5 gap-1">
                  {autoSumFns.map((item) => (
                    <button
                      key={item.fn}
                      type="button"
                      onClick={() => onAutoSum(item.fn)}
                      className="min-h-[46px] px-1 rounded-xl border border-slate-200 bg-slate-50/80 hover:bg-[#edf7f1] text-[10px] font-mono font-bold text-[#0f5e32] flex flex-col items-center justify-center gap-0.5 active:scale-[0.98] cursor-pointer"
                    >
                      <span className="text-[#107c41]">{item.icon}</span>
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </SubSection>
            </ToolSection>

            <ToolSection icon={<Tag size={13} />} title="Defined Names & LAMBDA">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn
                  icon={<Tag size={15} className="text-blue-600" />}
                  label="Name Manager"
                  onClick={() => { onClose(); onOpenNameManager?.(); }}
                />
                <ActionBtn
                  icon={<Plus size={15} className="text-[#107c41]" />}
                  label="Define Name"
                  onClick={() => { onClose(); onDefineName?.(); }}
                />
              </div>
            </ToolSection>

            <ToolSection icon={<GitBranch size={13} />} title="Formula Auditing">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<GitBranch size={15} className="text-blue-600" />} label="Trace Precedents" onClick={() => onTracePrecedents?.()} />
                <ActionBtn icon={<GitMerge size={15} className="text-emerald-600" />} label="Trace Dependents" onClick={() => onTraceDependents?.()} />
                <ActionBtn
                  icon={<Ban size={15} />}
                  label="Remove Arrows"
                  tone="danger"
                  disabled={!hasAuditHighlight}
                  onClick={() => onRemoveAuditArrows?.()}
                />
                <ActionBtn icon={<AlertCircle size={15} className="text-amber-600" />} label="Error Checking" onClick={() => onErrorChecking?.()} />
                <ActionBtn
                  icon={<Calculator size={15} className="text-indigo-600" />}
                  label="Evaluate Formula"
                  onClick={() => { onClose(); onEvaluateFormula?.(); }}
                />
                <ActionBtn
                  icon={<Eye size={15} className="text-teal-600" />}
                  label={watchCount > 0 ? `Watch Window (${watchCount})` : 'Watch Window'}
                  active={isWatchWindowOpen}
                  onClick={() => { onClose(); onToggleWatchWindow?.(); }}
                />
                <ActionBtn
                  icon={<Eye size={15} />}
                  label="Show Formulas"
                  active={showFormulas}
                  onClick={() => onToggleShowFormulas?.()}
                />
              </div>
            </ToolSection>
          </>
        )}

        {activeTab === 'data' && (
          <>
            <ToolSection icon={<Sparkles size={13} />} title="AI & Find">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<Sparkles size={15} />} label="AI Studio" tone="primary" onClick={() => { onClose(); onToggleAI(); }} />
                <ActionBtn icon={<Search size={15} />} label="Find..." onClick={() => { onClose(); onFindReplace('find'); }} />
                <ActionBtn icon={<ArrowLeftRight size={15} />} label="Replace..." onClick={() => { onClose(); onFindReplace('replace'); }} />
                <ActionBtn icon={<MousePointerClick size={15} />} label="Go To Cell..." onClick={() => { onClose(); onFindReplace('goto'); }} />
              </div>
            </ToolSection>

            <ToolSection icon={<ArrowDownAZ size={13} />} title="Sort & Filter">
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn layout="tile" icon={<ArrowDownAZ size={16} />} label="Sort A–Z" onClick={() => onSort('asc')} />
                <ActionBtn layout="tile" icon={<ArrowUpAZ size={16} />} label="Sort Z–A" onClick={() => onSort('desc')} />
                <ActionBtn layout="tile" icon={<Filter size={16} />} label="Filter" onClick={() => onToggleFilter()} />
              </div>
            </ToolSection>

            <ToolSection icon={<Sigma size={13} />} title="AutoSum & Quick Fill">
              <SubSection label="AutoSum Formulas">
                <div className="grid grid-cols-5 gap-1">
                  {autoSumFns.map((item) => (
                    <button
                      key={item.fn}
                      type="button"
                      onClick={() => onAutoSum(item.fn)}
                      className="min-h-[46px] px-1 rounded-xl border border-slate-200 bg-slate-50/80 hover:bg-[#edf7f1] text-[10px] font-mono font-bold text-[#0f5e32] flex flex-col items-center justify-center gap-0.5 active:scale-[0.98] cursor-pointer"
                    >
                      <span className="text-[#107c41]">{item.icon}</span>
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </SubSection>

              <SubSection label="Fill Selection">
                <div className="grid grid-cols-4 gap-1.5">
                  <ActionBtn layout="tile" icon={<ArrowDown size={15} />} label="Down" onClick={() => onFillDirection?.('down')} />
                  <ActionBtn layout="tile" icon={<ArrowRight size={15} />} label="Right" onClick={() => onFillDirection?.('right')} />
                  <ActionBtn layout="tile" icon={<ArrowUp size={15} />} label="Up" onClick={() => onFillDirection?.('up')} />
                  <ActionBtn layout="tile" icon={<ArrowLeft size={15} />} label="Left" onClick={() => onFillDirection?.('left')} />
                </div>
              </SubSection>
            </ToolSection>

            <ToolSection icon={<CopyMinus size={13} />} title="Data Tools & What-If">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<Zap size={15} className="text-violet-600" />} label="Flash Fill" onClick={() => { onClose(); onFlashFill?.(); }} />
                <ActionBtn icon={<Target size={15} className="text-emerald-600" />} label="Goal Seek..." onClick={() => { onClose(); onOpenGoalSeek?.(); }} />
                <ActionBtn icon={<Layers size={15} className="text-indigo-600" />} label={scenariosCount > 0 ? `Scenarios (${scenariosCount})` : 'Scenarios...'} onClick={() => { onClose(); onOpenScenarios?.(); }} />
                <ActionBtn icon={<CopyMinus size={15} />} label="Deduplicate" onClick={() => onRemoveDuplicates?.()} />
                <ActionBtn icon={<SplitSquareHorizontal size={15} />} label="Text to Cols" onClick={() => { onClose(); onTextToColumns?.(); }} />
                {onOpenSubtotalDialog && (
                  <ActionBtn icon={<Calculator size={15} className="text-indigo-600" />} label="Subtotals..." onClick={() => { onClose(); onOpenSubtotalDialog(); }} />
                )}
                <ActionBtn icon={<ShieldCheck size={15} />} label="Validation" onClick={() => { onClose(); onDataValidation(); }} />
                <ActionBtn icon={<Table2 size={15} />} label="Create Table" onClick={() => { onClose(); onInsertTable?.(); }} />
              </div>
            </ToolSection>

            {onSelectSpecial && (
              <ToolSection icon={<MousePointerClick size={13} />} title="Select Special Cells">
                <div className="grid grid-cols-3 gap-1.5">
                  {selectSpecialItems.map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => onSelectSpecial(item.type)}
                      className="min-h-[40px] px-2 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-[#edf7f1] text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 active:scale-[0.98] cursor-pointer"
                    >
                      <span className="text-[#107c41]">{item.icon}</span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  ))}
                </div>
              </ToolSection>
            )}

            <ToolSection icon={<FileUp size={13} />} title="Import & Export Data">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<FileUp size={15} />} label="Import CSV / XLSX" onClick={() => { onClose(); onImportCSV(); }} />
                {onExportCSV && (
                  <ActionBtn icon={<FileDown size={15} />} label="Export Sheet CSV" onClick={() => onExportCSV()} />
                )}
              </div>
            </ToolSection>
          </>
        )}

        {activeTab === 'layout' && (
          <>
            <ToolSection icon={<PlusCircle size={13} />} title="Insert">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<Plus size={15} />} label="Insert Cells" onClick={() => onInsertCells?.()} />
                <ActionBtn icon={<Plus size={15} />} label="Insert Row" onClick={() => onInsertRow()} />
                <ActionBtn icon={<Plus size={15} />} label="Insert Column" onClick={() => onInsertColumn()} />
                <ActionBtn icon={<FilePlus size={15} />} label="New Sheet" onClick={() => onAddSheet()} />
              </div>
            </ToolSection>

            <ToolSection icon={<Trash2 size={13} />} title="Delete">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<Trash2 size={15} />} label="Delete Cells" tone="danger" onClick={() => onDeleteCells?.()} />
                <ActionBtn icon={<Trash2 size={15} />} label="Delete Row" tone="danger" onClick={() => onDeleteRow()} />
                <ActionBtn icon={<Trash2 size={15} />} label="Delete Column" tone="danger" onClick={() => onDeleteColumn()} />
                <ActionBtn icon={<Trash2 size={15} />} label="Delete Sheet" tone="danger" onClick={() => onDeleteSheet()} />
              </div>
            </ToolSection>

            <ToolSection icon={<MoveHorizontal size={13} />} title="Size & AutoFit">
              <div className="grid grid-cols-2 gap-1.5">
                <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl p-1">
                  <button
                    type="button"
                    aria-label="Decrease column width"
                    onClick={() => onResizeCol(-12)}
                    className="h-9 w-9 flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-[#107c41] cursor-pointer"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="text-xs font-medium text-slate-700 flex items-center gap-1">
                    <MoveHorizontal size={13} className="text-[#107c41]" /> Width
                  </span>
                  <button
                    type="button"
                    aria-label="Increase column width"
                    onClick={() => onResizeCol(12)}
                    className="h-9 w-9 flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-[#107c41] cursor-pointer"
                  >
                    <Plus size={14} />
                  </button>
                </div>
                <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl p-1">
                  <button
                    type="button"
                    aria-label="Decrease row height"
                    onClick={() => onResizeRow(-8)}
                    className="h-9 w-9 flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-[#107c41] cursor-pointer"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="text-xs font-medium text-slate-700 flex items-center gap-1">
                    <MoveVertical size={13} className="text-[#107c41]" /> Height
                  </span>
                  <button
                    type="button"
                    aria-label="Increase row height"
                    onClick={() => onResizeRow(8)}
                    className="h-9 w-9 flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-[#107c41] cursor-pointer"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<MoveHorizontal size={14} />} label="Set Col Width..." onClick={() => { onClose(); onFormatColWidth?.(); }} />
                <ActionBtn icon={<MoveVertical size={14} />} label="Set Row Height..." onClick={() => { onClose(); onFormatRowHeight?.(); }} />
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn icon={<MoveHorizontal size={14} />} label="Fit Col" onClick={onAutoFitCol} />
                <ActionBtn icon={<MoveVertical size={14} />} label="Fit Row" onClick={onAutoFitRow} />
                <ActionBtn icon={<RotateCcw size={14} />} label="Reset Size" onClick={onResetSize} />
              </div>
            </ToolSection>

            <ToolSection icon={<Eye size={13} />} title="Visibility & Organize">
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn icon={<EyeOff size={14} />} label="Hide Row" onClick={() => onHideRow?.()} />
                <ActionBtn icon={<EyeOff size={14} />} label="Hide Col" onClick={() => onHideCol?.()} />
                <ActionBtn icon={<Eye size={14} />} label="Unhide All" onClick={() => { onUnhideRow?.(); onUnhideCol?.(); }} />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<SlidersHorizontal size={14} />} label="Rename Sheet" onClick={() => { onClose(); onRenameSheet(); }} />
                <ActionBtn icon={<Copy size={14} />} label="Duplicate Sheet" onClick={() => onDuplicateSheet()} />
              </div>
            </ToolSection>

            <ToolSection icon={<Eraser size={13} />} title="Clear">
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn icon={<Eraser size={14} />} label="Values" onClick={() => onClear('contents')} />
                <ActionBtn icon={<Paintbrush size={14} />} label="Format" onClick={() => onClear('formats')} />
                <ActionBtn icon={<Trash2 size={14} />} label="Clear All" tone="danger" onClick={() => onClear('all')} />
              </div>
            </ToolSection>
          </>
        )}

        {activeTab === 'view' && (
          <>
            <ToolSection icon={<Palette size={13} />} title="Workspace Theme">
              <div className="grid grid-cols-3 gap-1.5">
                {THEME_OPTIONS.map((opt) => {
                  const active = theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-mobile-theme-option={opt.id}
                      aria-pressed={active}
                      onClick={(e) => setTheme(opt.id, e)}
                      className={cn(
                        'min-h-[66px] px-2 py-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 text-[11px] font-semibold transition-all active:scale-[0.98] cursor-pointer',
                        active
                          ? 'bg-[var(--lt-mobile-accent-soft)] border-[var(--lt-mobile-accent)] text-[var(--lt-mobile-accent-text)] shadow-2xs'
                          : 'bg-[var(--lt-bg-surface)] border-[var(--lt-border)] text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]'
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          data-theme-preview="true"
                          className="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: opt.preview.surface,
                            borderColor: opt.preview.accent,
                            color: opt.preview.accent,
                          }}
                        >
                          {renderThemeIcon(opt.id)}
                        </span>
                        <span
                          data-theme-preview="true"
                          className="w-2 h-2 rounded-full shrink-0 border border-black/15"
                          style={{ backgroundColor: opt.preview.secondary }}
                        />
                      </div>
                      <span className="truncate max-w-full leading-tight">{opt.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </ToolSection>

            <ToolSection icon={<Eye size={13} />} title="Sheet Display">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn
                  layout="tile"
                  icon={<Grid3X3 size={16} />}
                  label="Gridlines"
                  active={showGridlines}
                  onClick={onToggleGridlines}
                />
                <ActionBtn
                  layout="tile"
                  icon={<FunctionSquare size={16} />}
                  label="Formulas"
                  active={showFormulas}
                  onClick={() => onToggleShowFormulas?.()}
                />
              </div>
              <SubSection label="Freeze Panes" icon={<Snowflake size={12} />}>
                <div className="grid grid-cols-2 gap-1.5">
                  <ActionBtn
                    icon={<Snowflake size={14} />}
                    label="Freeze Active Cell"
                    active={(freezePanes?.rows ?? 0) > 0 && (freezePanes?.cols ?? 0) > 0}
                    onClick={() => onFreezeAtActiveCell?.()}
                  />
                  <ActionBtn
                    icon={<Snowflake size={14} />}
                    label="Freeze Top Row"
                    active={freezeHeaderRow || ((freezePanes?.rows ?? 0) === 1 && (freezePanes?.cols ?? 0) === 0)}
                    onClick={() => (onSetFreezePanes ? onSetFreezePanes(1, 0) : onToggleFreezeHeaderRow?.())}
                  />
                  <ActionBtn
                    icon={<Snowflake size={14} />}
                    label="Freeze First Col"
                    active={(freezePanes?.rows ?? 0) === 0 && (freezePanes?.cols ?? 0) === 1}
                    onClick={() => onSetFreezePanes?.(0, 1)}
                  />
                  <ActionBtn
                    icon={<Ban size={14} />}
                    label="Unfreeze Panes"
                    tone="danger"
                    disabled={!freezeHeaderRow && (freezePanes?.rows ?? 0) === 0 && (freezePanes?.cols ?? 0) === 0}
                    onClick={() => onSetFreezePanes?.(0, 0)}
                  />
                </div>
              </SubSection>
            </ToolSection>

            <ToolSection icon={<ZoomIn size={13} />} title={`Zoom (${formatZoomPercent(zoom)}%)`}>
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn
                  icon={<ZoomOut size={15} />}
                  label="Zoom Out"
                  disabled={formatZoomPercent(zoom) <= ZOOM_MIN_PCT}
                  onClick={() => onZoomChange(stepZoom(zoom, -ZOOM_STEP_PCT))}
                />
                <ActionBtn
                  icon={<Maximize2 size={15} />}
                  label="Reset 100%"
                  active={formatZoomPercent(zoom) === 100}
                  onClick={() => onZoomChange(1)}
                />
                <ActionBtn
                  icon={<ZoomIn size={15} />}
                  label="Zoom In"
                  disabled={formatZoomPercent(zoom) >= ZOOM_MAX_PCT}
                  onClick={() => onZoomChange(stepZoom(zoom, ZOOM_STEP_PCT))}
                />
              </div>
              <SubSection label="Quick Scale Presets">
                <div className="grid grid-cols-4 gap-1.5">
                  {[0.75, 1, 1.25, 1.5].map((presetZoom) => (
                    <button
                      key={presetZoom}
                      type="button"
                      onClick={() => onZoomChange(presetZoom)}
                      className={cn(
                        'min-h-[38px] rounded-xl border text-xs font-mono font-semibold tabular-nums inline-flex items-center justify-center gap-1 cursor-pointer',
                        formatZoomPercent(zoom) === formatZoomPercent(presetZoom)
                          ? 'bg-[#edf7f1] border-[#107c41]/55 text-[#0f5e32]'
                          : 'bg-slate-50/70 border-slate-200 text-slate-700'
                      )}
                    >
                      <ZoomIn size={11} className={formatZoomPercent(zoom) === formatZoomPercent(presetZoom) ? 'text-[#107c41]' : 'text-slate-400'} />
                      <span>{formatZoomPercent(presetZoom)}%</span>
                    </button>
                  ))}
                </div>
              </SubSection>
            </ToolSection>

            <ToolSection icon={<Clock size={13} />} title="Workspace & Help">
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn layout="tile" icon={<RotateCcw size={15} />} label="Reset Size" onClick={onResetSize} />
                <ActionBtn layout="tile" icon={<Clock size={15} />} label="History" onClick={() => { onClose(); onToggleHistory(); }} />
                <ActionBtn layout="tile" icon={<Keyboard size={15} />} label="Shortcuts" onClick={() => { onClose(); onOpenShortcuts(); }} />
              </div>
            </ToolSection>
          </>
        )}

        {activeTab === 'sheets' && (
          <>
            <ToolSection
              icon={<Layers size={13} />}
              title="Worksheets"
              action={
                <button
                  type="button"
                  onClick={onAddSheet}
                  className="h-7 px-2.5 rounded-lg bg-[#edf7f1] border border-[#107c41]/30 text-[#0f5e32] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={13} /> New Sheet
                </button>
              }
            >
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {sheets.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onSwitchSheet(s.id);
                      onClose();
                    }}
                    className={cn(
                      'w-full min-h-[42px] px-3 flex items-center justify-between text-xs font-medium transition-colors cursor-pointer',
                      s.id === activeSheetId ? 'bg-[#edf7f1] text-[#0f5e32] font-semibold' : 'bg-white text-slate-700 hover:bg-slate-50'
                    )}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <FileSpreadsheet
                        size={14}
                        style={{ color: s.tabColor || (s.id === activeSheetId ? 'var(--lt-mobile-accent)' : '#94a3b8') }}
                        className="shrink-0"
                      />
                      <span className="truncate">{s.name}</span>
                    </span>
                    {s.id === activeSheetId && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#107c41]">
                        <Check size={13} /> Active
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn icon={<SlidersHorizontal size={14} />} label="Rename" onClick={() => { onClose(); onRenameSheet(); }} />
                <ActionBtn icon={<Copy size={14} />} label="Duplicate" onClick={() => onDuplicateSheet()} />
                <ActionBtn icon={<Trash2 size={14} />} label="Delete" tone="danger" onClick={() => onDeleteSheet()} />
              </div>
              {onMoveSheet && (
                <div className="grid grid-cols-2 gap-1.5">
                  <ActionBtn
                    icon={<ArrowLeft size={14} />}
                    label="Move Left"
                    onClick={() => onMoveSheet(activeSheetId, 'left')}
                  />
                  <ActionBtn
                    icon={<ArrowRight size={14} />}
                    label="Move Right"
                    onClick={() => onMoveSheet(activeSheetId, 'right')}
                  />
                </div>
              )}
              {onSetSheetColor && (
                <SubSection label="Active Sheet Tab Color" icon={<Palette size={11} />}>
                  <div className="flex items-center justify-between gap-1.5 p-2 rounded-xl border border-[var(--lt-border)] bg-[var(--lt-bg-subtle)]">
                    {(() => {
                      const activeColor = sheets.find((s) => s.id === activeSheetId)?.tabColor;
                      return (
                        <>
                          <button
                            type="button"
                            aria-label="Clear sheet tab color"
                            onClick={() => onSetSheetColor(activeSheetId, undefined)}
                            className={cn(
                              'w-7 h-7 rounded-full border flex items-center justify-center text-[var(--lt-text-secondary)] bg-[var(--lt-bg-surface)] cursor-pointer',
                              !activeColor ? 'ring-2 ring-[var(--lt-mobile-accent)] border-[var(--lt-mobile-accent)]' : 'border-[var(--lt-border-strong)]'
                            )}
                          >
                            <Ban size={12} />
                          </button>
                          {SHEET_TAB_COLORS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              data-preserve-fill="true"
                              data-swatch="true"
                              aria-label={`Set sheet tab color ${c}`}
                              onClick={() => onSetSheetColor(activeSheetId, c)}
                              style={{ backgroundColor: c }}
                              className={cn(
                                'w-7 h-7 rounded-full cursor-pointer transition-transform active:scale-95',
                                activeColor === c ? 'ring-2 ring-[var(--lt-text-primary)] ring-offset-1' : 'ring-1 ring-black/15'
                              )}
                            />
                          ))}
                          <ColorControlButton
                            title="Sheet Tab Color"
                            role="general"
                            currentColor={activeColor}
                            allowAutomatic
                            automaticLabel="Default Tab Color"
                            onSelectColor={(c) => onSetSheetColor(activeSheetId, c)}
                            onResetAutomatic={() => onSetSheetColor(activeSheetId, undefined)}
                          >
                            {({ triggerRef, isPopoverOpen, togglePopover }) => (
                              <button
                                ref={triggerRef}
                                type="button"
                                onClick={togglePopover}
                                aria-label="Custom sheet tab color"
                                aria-expanded={isPopoverOpen}
                                title="Custom sheet tab color"
                                className={cn(
                                  'w-7 h-7 rounded-full border flex items-center justify-center cursor-pointer transition-colors',
                                  isPopoverOpen
                                    ? 'bg-[var(--lt-accent-soft)] border-[var(--lt-accent-border)] text-[var(--lt-accent-text)]'
                                    : 'bg-[var(--lt-bg-surface)] border-[var(--lt-border-strong)] text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]'
                                )}
                              >
                                <Plus size={12} />
                              </button>
                            )}
                          </ColorControlButton>
                        </>
                      );
                    })()}
                  </div>
                </SubSection>
              )}
            </ToolSection>

            <ToolSection icon={<Save size={13} />} title="Save & History">
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn icon={<Save size={14} />} label="Save Now" onClick={() => onSave()} />
                {onToggleAutoSave ? (
                  <ActionBtn
                    icon={<RefreshCw size={14} />}
                    label={`Auto: ${isAutoSave ? 'On' : 'Off'}`}
                    active={isAutoSave}
                    onClick={() => onToggleAutoSave()}
                  />
                ) : (
                  <ActionBtn icon={<Clock size={14} />} label="History" onClick={() => { onClose(); onToggleHistory(); }} />
                )}
                <ActionBtn icon={<Clock size={14} />} label="History" onClick={() => { onClose(); onToggleHistory(); }} />
              </div>
            </ToolSection>

            <ToolSection icon={<FileSpreadsheet size={13} />} title="Import & Export">
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn icon={<FileUp size={14} />} label="Import" onClick={() => { onClose(); onImportCSV(); }} />
                <ActionBtn icon={<FileDown size={14} />} label="Export .xlsx" tone="primary" onClick={() => onExport()} />
                {onExportCSV && (
                  <ActionBtn icon={<FileDown size={14} />} label="Export .csv" onClick={() => onExportCSV()} />
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {onNewWorkbook && (
                  <ActionBtn icon={<FilePlus size={14} />} label="New Blank" tone="danger" onClick={() => { onClose(); onNewWorkbook(); }} />
                )}
                <ActionBtn icon={<Printer size={14} />} label="Print" onClick={() => { onClose(); window.print(); }} />
                <ActionBtn icon={<Keyboard size={14} />} label="Shortcuts" onClick={() => { onClose(); onOpenShortcuts(); }} />
              </div>
            </ToolSection>
          </>
        )}

        {activeTab === 'table' && activeTable && (
          <>
            <ToolSection icon={<Table2 size={13} />} title="Table Name & Options">
              <input
                type="text"
                value={activeTable.name}
                onChange={(e) => onTableOptionChange?.(activeTable.id, 'name', e.target.value)}
                aria-label="Table name"
                className="w-full h-10 px-3 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-[#107c41] outline-none"
              />
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['headerRow', 'Header Row'],
                    ['totalRow', 'Total Row'],
                    ['bandedRows', 'Banded Rows'],
                    ['bandedColumns', 'Banded Columns'],
                    ['firstColumn', 'First Column'],
                    ['lastColumn', 'Last Column'],
                    ['filterButton', 'Filter Buttons'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(activeTable[key])}
                      onChange={(e) => onTableOptionChange?.(activeTable.id, key, e.target.checked)}
                      className="w-4 h-4 accent-[#107c41] rounded"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </ToolSection>

            <ToolSection icon={<Palette size={13} />} title="Table Styles">
              <div className="grid grid-cols-4 gap-1.5">
                {TABLE_STYLES.map((st) => (
                  <button
                    key={st.name}
                    type="button"
                    onClick={() => onTableOptionChange?.(activeTable.id, 'style', st)}
                    className={cn(
                      'h-10 rounded-lg border overflow-hidden flex flex-col cursor-pointer',
                      activeTable.style.name === st.name ? 'ring-2 ring-[#107c41] border-[#107c41]' : 'border-slate-200'
                    )}
                    title={st.name}
                  >
                    <span className="h-3.5 w-full" style={{ backgroundColor: st.headerBg }} />
                    <span className="flex-1 w-full" style={{ backgroundColor: st.rowOddBg }} />
                  </button>
                ))}
              </div>

              {onOpenPivotBuilder && (
                <ActionBtn
                  icon={<Layers size={15} />}
                  label="Summarize with Pivot..."
                  tone="primary"
                  onClick={() => {
                    onClose();
                    onOpenPivotBuilder();
                  }}
                />
              )}

              <ActionBtn
                icon={<Table2 size={15} />}
                label="Convert Table to Range"
                tone="danger"
                onClick={() => {
                  onConvertToRange?.(activeTable.id);
                  onClose();
                }}
              />
            </ToolSection>
          </>
        )}
        </div>
      </div>
    </section>
  );
};

export default MobileToolsDrawer;
