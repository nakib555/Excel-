import React, { useState, useEffect, useRef } from 'react';
import {
  X,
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
  Merge,
  ArrowLeftRight,
  Highlighter,
  BarChart,
  Shapes,
  ZoomIn,
  ZoomOut,
  ShieldCheck,
  Ban,
} from 'lucide-react';
import { CellStyle, Sheet, SheetChartType, SparklineType, Table } from '../types';
import { cn, useOverlayLayer } from '../utils';
import { TABLE_STYLES } from './tabs/Home/Styles/tableData';
import type { BorderPlacement, LineStyle } from './tabs/Home/Font/Borders';
import { SHEET_TAB_COLORS } from './SheetTabItem';

export type MobileDrawerTab = 'format' | 'insert' | 'data' | 'layout' | 'view' | 'sheets' | 'table';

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
  onSelectSpecial?: (type: 'formulas' | 'comments' | 'constants' | 'validation' | 'conditional' | 'blanks') => void;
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
}

const FILL_SWATCHES = ['transparent', '#ffffff', '#eff6ff', '#ecfdf5', '#fef3c7', '#fee2e2', '#0f172a', '#2563eb'];
const FONT_SWATCHES = ['#0f172a', '#475569', '#2563eb', '#059669', '#d97706', '#dc2626', '#7c3aed', '#ffffff'];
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
  '#16a34a', '#0284c7', '#2563eb', '#7c3aed', '#db2777',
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
  { id: 'thick-outside', label: 'Thick Outer' },
  { id: 'bottom', label: 'Bottom' },
  { id: 'thick-bottom', label: 'Thick Btm' },
  { id: 'bottom-double', label: 'Double Btm' },
  { id: 'top', label: 'Top' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'top-bottom', label: 'Top & Btm' },
  { id: 'top-double-bottom', label: 'Top & Dbl' },
  { id: 'none', label: 'None' },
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

const CF_BAR_COLORS = ['#2563eb', '#10b981', '#ef4444', '#f59e0b', '#06b6d4', '#8b5cf6'];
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

interface ActionBtnProps {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  onClick: () => void;
  tone?: 'default' | 'primary' | 'danger';
}

const ActionBtn: React.FC<ActionBtnProps> = ({
  icon,
  label,
  active,
  onClick,
  tone = 'default',
}) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      'min-h-[38px] px-2 rounded-xl border text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
      active
        ? 'bg-blue-50 border-blue-300 text-blue-700 font-semibold'
        : tone === 'primary'
        ? 'bg-blue-600 border-blue-600 text-white font-semibold'
        : tone === 'danger'
        ? 'bg-rose-50 border-rose-200 text-rose-700'
        : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100 active:bg-slate-100'
    )}
  >
    <span className="shrink-0">{icon}</span>
    {label && <span className="truncate">{label}</span>}
  </button>
);

const ToolSection: React.FC<{
  icon: React.ReactNode;
  title: string;
  action?: React.ReactNode;
  first?: boolean;
  children: React.ReactNode;
}> = ({ icon, title, action, first = false, children }) => (
  <section className={cn('space-y-2.5', !first && 'pt-3 border-t border-slate-100')}>
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="text-blue-600 shrink-0">{icon}</span>
        <h3 className="text-xs font-semibold text-slate-800 truncate">{title}</h3>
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
      {icon && <span className="text-slate-400">{icon}</span>}
      <span>{label}</span>
    </div>
    {children}
  </div>
);

export const MobileToolsDrawer: React.FC<MobileToolsDrawerProps> = ({
  isOpen,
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
}) => {
  const [tab, setTab] = useState<MobileDrawerTab>(initialTab);
  const [isTall, setIsTall] = useState(false);

  // Micro-section interactive state for full desktop parity
  const [borderLineStyle, setBorderLineStyle] = useState<LineStyle>('thin');
  const [borderLineColor, setBorderLineColor] = useState('#0f172a');
  const [showAllBorders, setShowAllBorders] = useState(false);
  const [showStyleGallery, setShowStyleGallery] = useState(false);
  const [cfSubSection, setCfSubSection] = useState<'highlight' | 'topbottom' | 'databars' | 'scales' | 'icons' | null>(null);
  const wasOpenRef = useRef(false);
  const prevInitialTabRef = useRef<MobileDrawerTab>(initialTab);

  useEffect(() => {
    const newlyOpened = isOpen && !wasOpenRef.current;
    const initialTabChanged = initialTab !== prevInitialTabRef.current;
    wasOpenRef.current = isOpen;
    prevInitialTabRef.current = initialTab;

    if (isOpen && (newlyOpened || initialTabChanged)) {
      setTab(initialTab === 'table' && !activeTable ? 'format' : initialTab);
      if (newlyOpened) {
        setShowAllBorders(false);
        setShowStyleGallery(false);
        setCfSubSection(null);
      }
    }
  }, [isOpen, initialTab, activeTable]);

  useEffect(() => {
    if (isOpen && tab === 'table' && !activeTable) {
      setTab('format');
    }
  }, [isOpen, tab, activeTable]);

  useOverlayLayer({
    isOpen,
    onClose,
    trapFocus: false,
    restoreFocus: false,
  });

  if (!isOpen) return null;

  const currentFontSize = currentStyle.fontSize || 13;
  const currentDecimals = typeof currentStyle.decimalPlaces === 'number' ? currentStyle.decimalPlaces : 2;
  const currentIndent = currentStyle.indent || 0;

  const tabs: { id: MobileDrawerTab; label: string; icon: React.ReactNode }[] = [
    { id: 'format', label: 'Format', icon: <Paintbrush size={13} /> },
    { id: 'insert', label: 'Insert', icon: <PlusCircle size={13} /> },
    { id: 'data', label: 'Data', icon: <Database size={13} /> },
    { id: 'layout', label: 'Sheet', icon: <LayoutGrid size={13} /> },
    { id: 'view', label: 'View', icon: <Eye size={13} /> },
    { id: 'sheets', label: 'File', icon: <FolderOpen size={13} /> },
    ...(activeTable ? [{ id: 'table' as const, label: 'Table', icon: <Table2 size={13} /> }] : []),
  ];

  return (
    <section
      aria-label="Workspace tools"
      className={cn(
        'md:hidden w-full flex-shrink-0 bg-white border-t border-slate-200 shadow-[0_-6px_24px_rgba(15,23,42,0.08)] flex flex-col overflow-hidden z-40 pb-safe',
        isTall
          ? 'h-[62dvh] min-h-[320px] max-h-[540px]'
          : 'h-[46dvh] min-h-[260px] max-h-[390px]'
      )}
    >
      {/* Clean Header */}
      <div className="h-10 px-3 border-b border-slate-100 flex items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <SlidersHorizontal size={14} className="text-blue-600 shrink-0" />
          <span className="text-xs font-display font-bold text-slate-900">Tools</span>
          {(activeCell || activeSheetName) && (
            <span className="text-[11px] font-mono text-slate-500 tabular-nums truncate">
              {activeCell || 'A1'} · {activeSheetName || 'Sheet'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            type="button"
            onClick={() => setIsTall((prev) => !prev)}
            aria-label={isTall ? 'Compact tools panel' : 'Expand tools panel'}
            className="h-7 w-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            {isTall ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tools"
            className="h-7 w-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Icon-Led Mode Tabs (Desktop-Parity) */}
      <div className="px-2.5 py-1.5 bg-slate-50/80 border-b border-slate-200 flex items-center gap-1 overflow-x-auto no-scrollbar flex-shrink-0">
        {tabs.map((item) => {
          const isActive = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'min-h-[32px] px-2.5 rounded-lg text-xs inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
                isActive
                  ? 'bg-white text-blue-700 font-semibold shadow-2xs ring-1 ring-slate-200/80'
                  : item.id === 'table'
                  ? 'text-blue-600 font-medium hover:bg-white/60'
                  : 'text-slate-600 font-medium hover:bg-white/60'
              )}
            >
              <span className={isActive ? 'text-blue-600' : 'text-slate-400'}>{item.icon}</span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Sections -> Subsections -> Micro-Sections */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-3.5 bg-white">
        {tab === 'format' && (
          <>
            {/* SECTION 1: CLIPBOARD & PAINTER */}
            <ToolSection first icon={<Scissors size={13} />} title="Clipboard & Painter">
              <div className="grid grid-cols-4 gap-1.5">
                <ActionBtn icon={<Scissors size={14} />} label="Cut" onClick={() => onCut?.()} />
                <ActionBtn icon={<Copy size={14} />} label="Copy" onClick={() => onCopy?.()} />
                <ActionBtn icon={<Clipboard size={14} />} label="Paste" onClick={() => onPaste?.()} />
                <ActionBtn
                  icon={<Paintbrush size={14} />}
                  label="Painter"
                  active={isFormatPainterActive}
                  onClick={() => onFormatPainter?.()}
                />
              </div>
              {onPasteSpecial && (
                <SubSection label="Paste Special" icon={<ArrowLeftRight size={11} />}>
                  <div className="grid grid-cols-5 gap-1">
                    <button type="button" onClick={() => onPasteSpecial('all')} className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-700 active:bg-slate-100 cursor-pointer">All</button>
                    <button type="button" onClick={() => onPasteSpecial('values')} className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-700 active:bg-slate-100 cursor-pointer">Values</button>
                    <button type="button" onClick={() => onPasteSpecial('formulas')} className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-700 active:bg-slate-100 cursor-pointer">Formulas</button>
                    <button type="button" onClick={() => onPasteSpecial('formats')} className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-700 active:bg-slate-100 cursor-pointer">Formats</button>
                    <button type="button" onClick={() => onPasteSpecial('transpose')} className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-700 active:bg-slate-100 cursor-pointer">Transpose</button>
                  </div>
                </SubSection>
              )}
            </ToolSection>

            {/* SECTION 2: TYPOGRAPHY & STYLE */}
            <ToolSection icon={<Type size={13} />} title="Typography & Style">
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Font Family"
                  value={currentStyle.fontFamily || 'DM Sans'}
                  onChange={(e) => onToggleStyle('fontFamily', e.target.value)}
                  className="flex-1 h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-800 outline-none focus:border-blue-600"
                >
                  {FONTS.map((font) => (
                    <option key={font} value={font}>{font}</option>
                  ))}
                </select>
                <select
                  aria-label="Font Size"
                  value={FONT_SIZES.includes(currentFontSize) ? String(currentFontSize) : String(currentFontSize)}
                  onChange={(e) => onToggleStyle('fontSize', Number(e.target.value))}
                  className="w-16 h-9 px-1.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-mono font-semibold text-slate-800 outline-none focus:border-blue-600"
                >
                  {!FONT_SIZES.includes(currentFontSize) && (
                    <option value={currentFontSize}>{currentFontSize}</option>
                  )}
                  {FONT_SIZES.map((sz) => (
                    <option key={sz} value={sz}>{sz}pt</option>
                  ))}
                </select>
                <div className="flex items-center gap-0.5 bg-slate-50 border border-slate-200 rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => onToggleStyle('fontSize', Math.max(8, currentFontSize - 2))}
                    className="h-7 w-7 rounded-md bg-white border border-slate-200 text-[11px] font-bold cursor-pointer"
                    aria-label="Decrease font size"
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleStyle('fontSize', Math.min(72, currentFontSize + 2))}
                    className="h-7 w-7 rounded-md bg-white border border-slate-200 text-[11px] font-bold cursor-pointer"
                    aria-label="Increase font size"
                  >
                    A+
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                <ActionBtn icon={<Bold size={14} />} label="Bold" active={!!currentStyle.bold} onClick={() => onToggleStyle('bold', !currentStyle.bold)} />
                <ActionBtn icon={<Italic size={14} />} label="Italic" active={!!currentStyle.italic} onClick={() => onToggleStyle('italic', !currentStyle.italic)} />
                <ActionBtn icon={<Underline size={14} />} label="Under" active={!!currentStyle.underline} onClick={() => onToggleStyle('underline', !currentStyle.underline)} />
                <ActionBtn icon={<WrapText size={14} />} label="Wrap" active={!!currentStyle.wrapText} onClick={() => onToggleStyle('wrapText', !currentStyle.wrapText)} />
              </div>
            </ToolSection>

            {/* SECTION 3: COLOR & FILL */}
            <ToolSection icon={<Palette size={13} />} title="Color & Fill">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-500 w-9 shrink-0">Text</span>
                  <div className="flex-1 grid grid-cols-8 gap-1">
                    {FONT_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onToggleStyle('color', c)}
                        className={cn(
                          'h-7 rounded-lg border flex items-center justify-center text-[11px] font-bold cursor-pointer',
                          currentStyle.color === c ? 'ring-2 ring-blue-600 border-blue-600' : 'border-slate-200'
                        )}
                        style={{ backgroundColor: c, color: c === '#ffffff' || c === '#d97706' ? '#0f172a' : '#ffffff' }}
                        aria-label={`Font color ${c}`}
                      >
                        A
                      </button>
                    ))}
                  </div>
                  <label className="h-7 w-7 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-[10px] font-semibold text-slate-600 cursor-pointer shrink-0 overflow-hidden relative" title="Custom font color">
                    <span className="pointer-events-none">+</span>
                    <input
                      type="color"
                      aria-label="Custom font color"
                      value={currentStyle.color || '#0f172a'}
                      onChange={(e) => onToggleStyle('color', e.target.value)}
                      className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                    />
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-500 w-9 shrink-0">Fill</span>
                  <div className="flex-1 grid grid-cols-8 gap-1">
                    {FILL_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onToggleStyle('bg', c === 'transparent' ? undefined : c)}
                        className={cn(
                          'h-7 rounded-lg border relative overflow-hidden cursor-pointer',
                          (c === 'transparent' ? !currentStyle.bg : currentStyle.bg === c)
                            ? 'ring-2 ring-blue-600 border-blue-600'
                            : 'border-slate-200'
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
                  <label className="h-7 w-7 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-[10px] font-semibold text-slate-600 cursor-pointer shrink-0 overflow-hidden relative" title="Custom fill color">
                    <span className="pointer-events-none">+</span>
                    <input
                      type="color"
                      aria-label="Custom fill color"
                      value={currentStyle.bg || '#ffffff'}
                      onChange={(e) => onToggleStyle('bg', e.target.value)}
                      className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            </ToolSection>

            {/* SECTION 4: ALIGNMENT, ORIENTATION & MERGE */}
            <ToolSection icon={<AlignLeft size={13} />} title="Alignment & Merge">
              <SubSection label="Horizontal & Vertical Alignment">
                <div className="grid grid-cols-3 gap-1.5">
                  <ActionBtn icon={<AlignLeft size={14} />} label="Left" active={currentStyle.align === 'left'} onClick={() => onToggleStyle('align', 'left')} />
                  <ActionBtn icon={<AlignCenter size={14} />} label="Center" active={currentStyle.align === 'center'} onClick={() => onToggleStyle('align', 'center')} />
                  <ActionBtn icon={<AlignRight size={14} />} label="Right" active={currentStyle.align === 'right'} onClick={() => onToggleStyle('align', 'right')} />
                  <ActionBtn icon={<AlignVerticalJustifyStart size={14} />} label="Top" active={currentStyle.verticalAlign === 'top'} onClick={() => onToggleStyle('verticalAlign', 'top')} />
                  <ActionBtn icon={<AlignVerticalJustifyCenter size={14} />} label="Middle" active={currentStyle.verticalAlign === 'middle'} onClick={() => onToggleStyle('verticalAlign', 'middle')} />
                  <ActionBtn icon={<AlignVerticalJustifyEnd size={14} />} label="Bottom" active={currentStyle.verticalAlign === 'bottom'} onClick={() => onToggleStyle('verticalAlign', 'bottom')} />
                </div>
              </SubSection>

              <SubSection label="Indent & Text Orientation" icon={<Compass size={11} />}>
                <div className="flex items-center gap-1.5">
                  <ActionBtn icon={<IndentDecrease size={14} />} label="Ind -" onClick={() => onToggleStyle('indent', Math.max(0, currentIndent - 1))} />
                  <ActionBtn icon={<IndentIncrease size={14} />} label="Ind +" onClick={() => onToggleStyle('indent', Math.min(8, currentIndent + 1))} />
                  <select
                    aria-label="Text Orientation"
                    value={currentStyle.verticalText ? 'vertical' : String(currentStyle.textRotation || 0)}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'vertical') {
                        onApplyStyle?.({ textRotation: 0, verticalText: true });
                      } else {
                        onApplyStyle?.({ textRotation: Number(val), verticalText: false });
                      }
                    }}
                    className="flex-1 h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-700"
                  >
                    <option value="0">Horizontal (0°)</option>
                    <option value="45">Angle Counterclockwise (45°)</option>
                    <option value="-45">Angle Clockwise (-45°)</option>
                    <option value="90">Rotate Up (90°)</option>
                    <option value="-90">Rotate Down (-90°)</option>
                    <option value="vertical">Vertical Stack</option>
                  </select>
                </div>
              </SubSection>

              <SubSection label="Merge Options" icon={<Merge size={11} />}>
                <div className="grid grid-cols-4 gap-1.5">
                  <ActionBtn icon={<Merge size={13} />} label="Center" onClick={() => onMerge?.('center')} />
                  <ActionBtn icon={<ArrowRight size={13} />} label="Across" onClick={() => onMerge?.('across')} />
                  <ActionBtn icon={<Grid size={13} />} label="Cells" onClick={() => onMerge?.('cells')} />
                  <ActionBtn icon={<Square size={13} />} label="Unmerge" onClick={() => onMerge?.('unmerge')} />
                </div>
              </SubSection>
            </ToolSection>

            {/* SECTION 5: BORDERS (Placements + Line Style + Line Color) */}
            {onApplyBorder && (
              <ToolSection
                icon={<Grid3X3 size={13} />}
                title="Borders"
                action={
                  <button
                    type="button"
                    onClick={() => setShowAllBorders((prev) => !prev)}
                    className="text-[11px] font-semibold text-blue-600 inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>{showAllBorders ? 'Less' : 'Style & All 12'}</span>
                    <ChevronDown size={12} className={cn('transition-transform', showAllBorders && 'rotate-180')} />
                  </button>
                }
              >
                <div className="grid grid-cols-5 gap-1.5">
                  <button type="button" onClick={() => onApplyBorder('all', borderLineStyle, borderLineColor)} className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-700 active:bg-slate-100 cursor-pointer">All</button>
                  <button type="button" onClick={() => onApplyBorder('outside', borderLineStyle, borderLineColor)} className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-700 active:bg-slate-100 cursor-pointer">Outer</button>
                  <button type="button" onClick={() => onApplyBorder('bottom', borderLineStyle, borderLineColor)} className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-700 active:bg-slate-100 cursor-pointer">Bottom</button>
                  <button type="button" onClick={() => onApplyBorder('thick-bottom', 'thick', borderLineColor)} className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-700 active:bg-slate-100 cursor-pointer">Thick</button>
                  <button type="button" onClick={() => onApplyBorder('none', borderLineStyle, borderLineColor)} className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-rose-600 active:bg-rose-50 cursor-pointer">None</button>
                </div>

                {showAllBorders && (
                  <div className="space-y-2.5 pt-1">
                    <SubSection label="All Placements">
                      <div className="grid grid-cols-4 gap-1.5">
                        {BORDER_PLACEMENTS.map((bp) => (
                          <button
                            key={bp.id}
                            type="button"
                            onClick={() => onApplyBorder(bp.id, borderLineStyle, borderLineColor)}
                            className={cn(
                              'min-h-[34px] px-1.5 rounded-lg border text-[11px] font-medium cursor-pointer',
                              bp.id === 'none'
                                ? 'border-rose-200 bg-rose-50/60 text-rose-700'
                                : 'border-slate-200 bg-white text-slate-700 active:bg-blue-50'
                            )}
                          >
                            {bp.label}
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
                              'min-h-[32px] rounded-lg border text-[11px] font-medium cursor-pointer',
                              borderLineStyle === ls.id
                                ? 'bg-blue-50 border-blue-300 text-blue-700 font-semibold'
                                : 'bg-white border-slate-200 text-slate-600'
                            )}
                          >
                            {ls.label}
                          </button>
                        ))}
                      </div>
                    </SubSection>

                    <SubSection label="Line Color">
                      <div className="grid grid-cols-10 gap-1">
                        {BORDER_COLOR_SWATCHES.map((col) => (
                          <button
                            key={col}
                            type="button"
                            onClick={() => setBorderLineColor(col)}
                            className={cn(
                              'h-6 rounded-md border cursor-pointer',
                              borderLineColor === col ? 'ring-2 ring-blue-600 ring-offset-1 border-blue-600' : 'border-slate-200'
                            )}
                            style={{ backgroundColor: col }}
                            aria-label={`Border color ${col}`}
                          />
                        ))}
                      </div>
                    </SubSection>
                  </div>
                )}
              </ToolSection>
            )}

            {/* SECTION 6: NUMBER FORMATTING */}
            <ToolSection icon={<Hash size={13} />} title="Number Formatting">
              <div className="grid grid-cols-5 gap-1.5">
                <ActionBtn icon={<DollarSign size={14} />} label="$" active={currentStyle.format === 'currency'} onClick={() => onToggleStyle('format', 'currency')} />
                <ActionBtn icon={<Percent size={14} />} label="%" active={currentStyle.format === 'percent'} onClick={() => onToggleStyle('format', 'percent')} />
                <ActionBtn icon={<span className="font-mono font-bold">,</span>} label="1,000" active={currentStyle.format === 'comma'} onClick={() => onToggleStyle('format', 'comma')} />
                <ActionBtn icon={<span className="font-mono text-[11px] font-bold">.0+</span>} label="" onClick={() => onToggleStyle('decimalPlaces', Math.min(6, currentDecimals + 1))} />
                <ActionBtn icon={<span className="font-mono text-[11px] font-bold">.0-</span>} label="" onClick={() => onToggleStyle('decimalPlaces', Math.max(0, currentDecimals - 1))} />
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Number format preset"
                  value={currentStyle.format || 'general'}
                  onChange={(e) => onToggleStyle('format', e.target.value)}
                  className="flex-1 h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-800"
                >
                  {NUMBER_FORMATS.map((fmt) => (
                    <option key={fmt.id} value={fmt.id}>{fmt.label}</option>
                  ))}
                </select>
                <ActionBtn icon={<SlidersHorizontal size={14} />} label="More..." onClick={() => { onClose(); onOpenFormatDialog('Number'); }} />
              </div>
            </ToolSection>

            {/* SECTION 7: CELL STYLES GALLERY & CONDITIONAL FORMATTING */}
            <ToolSection
              icon={<Sparkles size={13} />}
              title="Styles & Conditional Formatting"
              action={
                onMergeStyles && (
                  <button type="button" onClick={() => { onClose(); onMergeStyles(); }} className="text-[11px] font-semibold text-blue-600 cursor-pointer">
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
                      onClick={() => onApplyStyle?.(preset.style)}
                      className={cn('min-h-[34px] rounded-lg border text-xs font-medium px-2 cursor-pointer', preset.previewClass)}
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowStyleGallery((prev) => !prev)}
                  className="text-[11px] font-semibold text-blue-600 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{showStyleGallery ? 'Hide full style gallery' : 'Browse Data, Heading & Accent styles'}</span>
                  <ChevronDown size={12} className={cn('transition-transform', showStyleGallery && 'rotate-180')} />
                </button>
                {showStyleGallery && (
                  <div className="space-y-2.5 pt-1">
                    {CELL_STYLE_CATEGORIES.slice(1).map((group) => (
                      <SubSection key={group.category} label={group.category}>
                        <div className="grid grid-cols-4 gap-1.5">
                          {group.items.map((preset) => (
                            <button
                              key={preset.name}
                              type="button"
                              onClick={() => onApplyStyle?.(preset.style)}
                              className={cn('min-h-[34px] rounded-lg border text-[11px] font-medium px-1.5 truncate cursor-pointer', preset.previewClass)}
                            >
                              {preset.name}
                            </button>
                          ))}
                        </div>
                      </SubSection>
                    ))}
                  </div>
                )}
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
                        'min-h-[34px] px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer',
                        cfSubSection === id
                          ? 'bg-blue-50 border-blue-300 text-blue-700 font-semibold'
                          : 'bg-slate-50/70 border-slate-200 text-slate-700'
                      )}
                    >
                      <Icon size={12} />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                {cfSubSection === 'highlight' && (
                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    <button type="button" onClick={() => onApplyCFRule?.('greaterThan')} className="min-h-[34px] rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-[11px] font-semibold cursor-pointer">Greater Than</button>
                    <button type="button" onClick={() => onApplyCFRule?.('lessThan')} className="min-h-[34px] rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold cursor-pointer">Less Than</button>
                    <button type="button" onClick={() => onApplyCFRule?.('between')} className="min-h-[34px] rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold cursor-pointer">Between</button>
                    <button type="button" onClick={() => onApplyCFRule?.('equal')} className="min-h-[34px] rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-[11px] font-semibold cursor-pointer">Equal To</button>
                    <button type="button" onClick={() => onApplyCFRule?.('between')} className="min-h-[34px] rounded-lg bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-semibold cursor-pointer">Text Contains</button>
                    <button type="button" onClick={() => onApplyCFRule?.('equal')} className="min-h-[34px] rounded-lg bg-sky-50 text-sky-800 border border-sky-200 text-[11px] font-semibold cursor-pointer">Date Occurring</button>
                    <button type="button" onClick={() => onApplyCFRule?.('duplicate')} className="min-h-[34px] rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-[11px] font-semibold cursor-pointer col-span-3">Duplicate Values</button>
                  </div>
                )}

                {cfSubSection === 'topbottom' && (
                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    <button type="button" onClick={() => onApplyCFRule?.('lessThan')} className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer">Top 10 Items</button>
                    <button type="button" onClick={() => onApplyCFRule?.('lessThan')} className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer">Top 10%</button>
                    <button type="button" onClick={() => onApplyCFRule?.('greaterThan')} className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer">Bottom 10</button>
                    <button type="button" onClick={() => onApplyCFRule?.('greaterThan')} className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer">Bottom 10%</button>
                    <button type="button" onClick={() => onApplyCFRule?.('colorscale')} className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer">Above Avg</button>
                    <button type="button" onClick={() => onApplyCFRule?.('between')} className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer">Below Avg</button>
                  </div>
                )}

                {cfSubSection === 'databars' && (
                  <div className="grid grid-cols-6 gap-1.5 pt-1">
                    {CF_BAR_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onApplyCFRule?.('databar', c)}
                        className="h-9 rounded-lg border border-slate-200 bg-white p-1.5 flex flex-col justify-center gap-1 cursor-pointer"
                        aria-label={`Data bar ${c}`}
                      >
                        <span className="h-1 w-full rounded-full" style={{ backgroundColor: c }} />
                        <span className="h-1 w-2/3 rounded-full opacity-75" style={{ backgroundColor: c }} />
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
                        className="h-8 rounded-lg border border-slate-200 overflow-hidden grid grid-cols-3 cursor-pointer"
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
                    <button type="button" onClick={() => onApplyCFRule?.('lessThan')} className="min-h-[34px] rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-emerald-700 cursor-pointer">▲ ● ▼</button>
                    <button type="button" onClick={() => onApplyCFRule?.('databar')} className="min-h-[34px] rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-blue-700 cursor-pointer">Signal Dots</button>
                    <button type="button" onClick={() => onApplyCFRule?.('between')} className="min-h-[34px] rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-amber-500 cursor-pointer">★ ★ ★</button>
                  </div>
                )}

                {onClearRules && (
                  <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                    <button type="button" onClick={() => onClearRules('selection')} className="min-h-[32px] rounded-lg border border-slate-200 text-[11px] font-medium text-slate-600 cursor-pointer">Clear Selection Rules</button>
                    <button type="button" onClick={() => onClearRules('sheet')} className="min-h-[32px] rounded-lg border border-slate-200 text-[11px] font-medium text-slate-600 cursor-pointer">Clear Sheet Rules</button>
                  </div>
                )}
              </SubSection>

              {onFormatAsTable && (
                <SubSection label="Format as Table Presets" icon={<Table2 size={11} />}>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                    {TABLE_STYLES.map((st) => (
                      <button
                        key={st.name}
                        type="button"
                        onClick={() => onFormatAsTable(st)}
                        className="h-8 w-10 rounded-lg border border-slate-200 overflow-hidden flex flex-col shrink-0 cursor-pointer"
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

            {/* SECTION 8: FORMAT CELLS DIALOG TABS & CLEAR */}
            <ToolSection icon={<SlidersHorizontal size={13} />} title="Format Dialog & Clear">
              <SubSection label="Open Format Cells Tab">
                <div className="grid grid-cols-3 gap-1.5">
                  {(['Number', 'Alignment', 'Font', 'Border', 'Fill', 'Protection'] as const).map((dlgTab) => (
                    <button
                      key={dlgTab}
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenFormatDialog(dlgTab);
                      }}
                      className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-700 active:bg-blue-50 cursor-pointer"
                    >
                      {dlgTab}
                    </button>
                  ))}
                </div>
              </SubSection>
              <SubSection label="Clear Selection" icon={<Eraser size={11} />}>
                <div className="grid grid-cols-3 gap-1.5">
                  <ActionBtn icon={<Eraser size={14} />} label="Values" onClick={() => onClear('contents')} />
                  <ActionBtn icon={<Eraser size={14} />} label="Format" onClick={() => onClear('formats')} />
                  <ActionBtn icon={<Trash2 size={14} />} label="Clear All" tone="danger" onClick={() => onClear('all')} />
                </div>
              </SubSection>
            </ToolSection>
          </>
        )}

        {tab === 'insert' && (
          <>
            {onOpenFunctions && (
              <ToolSection first icon={<FunctionSquare size={13} />} title="Formulas">
                <ActionBtn
                  icon={<FunctionSquare size={15} />}
                  label="Browse & Insert Excel Function (fx)"
                  tone="primary"
                  onClick={() => {
                    onClose();
                    onOpenFunctions();
                  }}
                />
              </ToolSection>
            )}

            <ToolSection first={!onOpenFunctions} icon={<Table2 size={13} />} title="Tables">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<Table2 size={14} className="text-blue-600" />} label="Create Table..." onClick={() => { onClose(); onInsertTable?.(); }} />
                <ActionBtn
                  icon={<Table2 size={14} className="text-indigo-600" />}
                  label="Quick Blue Table"
                  onClick={() => onFormatAsTable?.(TABLE_STYLES[0])}
                />
              </div>
              {onFormatAsTable && (
                <SubSection label="Table Style Gallery">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                    {TABLE_STYLES.map((st) => (
                      <button
                        key={st.name}
                        type="button"
                        onClick={() => onFormatAsTable(st)}
                        className="h-8 w-10 rounded-lg border border-slate-200 overflow-hidden flex flex-col shrink-0 cursor-pointer"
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
                <ActionBtn icon={<BarChart3 size={14} className="text-blue-600" />} label="Column Chart" onClick={() => onInsertChart?.('column')} />
                <ActionBtn icon={<BarChartHorizontal size={14} className="text-sky-600" />} label="Bar Chart" onClick={() => onInsertChart?.('bar')} />
                <ActionBtn icon={<LineChart size={14} className="text-indigo-600" />} label="Line Chart" onClick={() => onInsertChart?.('line')} />
                <ActionBtn icon={<AreaChart size={14} className="text-cyan-600" />} label="Area Chart" onClick={() => onInsertChart?.('area')} />
                <ActionBtn icon={<PieChart size={14} className="text-violet-600" />} label="Pie Chart" onClick={() => onInsertChart?.('pie')} />
                <ActionBtn icon={<ScatterChart size={14} className="text-rose-500" />} label="Scatter Chart" onClick={() => onInsertChart?.('scatter')} />
              </div>
            </ToolSection>

            <ToolSection icon={<Activity size={13} />} title="Sparklines">
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn icon={<Activity size={14} className="text-sky-600" />} label="Line" onClick={() => onInsertSparkline?.('line')} />
                <ActionBtn icon={<BarChart3 size={14} className="text-blue-600" />} label="Column" onClick={() => onInsertSparkline?.('column')} />
                <ActionBtn icon={<Activity size={14} className="text-emerald-600" />} label="Win/Loss" onClick={() => onInsertSparkline?.('winloss')} />
              </div>
            </ToolSection>

            <ToolSection icon={<CheckSquare size={13} />} title="Cell Elements">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<CheckSquare size={14} className="text-blue-600" />} label="Checkbox" onClick={() => onInsertCheckbox()} />
                <ActionBtn icon={<Link2 size={14} className="text-blue-600" />} label="Hyperlink" onClick={() => { onClose(); onInsertLink?.(); }} />
                <ActionBtn icon={<MessageSquare size={14} />} label="Add / Edit Note" onClick={() => { onClose(); onInsertComment(); }} />
                <ActionBtn icon={<Trash2 size={14} className="text-rose-600" />} label="Delete Note" tone="danger" onClick={() => onDeleteComment?.()} />
              </div>
            </ToolSection>
          </>
        )}

        {tab === 'data' && (
          <>
            <ToolSection first icon={<Sparkles size={13} />} title="AI & Find">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<Sparkles size={15} />} label="Lattice AI Studio" tone="primary" onClick={() => { onClose(); onToggleAI(); }} />
                <ActionBtn icon={<Search size={15} />} label="Find..." onClick={() => { onClose(); onFindReplace('find'); }} />
                <ActionBtn icon={<Search size={14} />} label="Replace..." onClick={() => { onClose(); onFindReplace('replace'); }} />
                <ActionBtn icon={<ArrowRight size={14} />} label="Go To Cell..." onClick={() => { onClose(); onFindReplace('goto'); }} />
              </div>
            </ToolSection>

            <ToolSection icon={<ArrowDownAZ size={13} />} title="Sort & Filter">
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn icon={<ArrowDownAZ size={14} />} label="Sort A–Z" onClick={() => onSort('asc')} />
                <ActionBtn icon={<ArrowUpAZ size={14} />} label="Sort Z–A" onClick={() => onSort('desc')} />
                <ActionBtn icon={<Filter size={14} />} label="Filter" onClick={() => onToggleFilter()} />
              </div>
            </ToolSection>

            <ToolSection icon={<Sigma size={13} />} title="AutoSum & Quick Fill">
              <SubSection label="AutoSum Formulas">
                <div className="grid grid-cols-5 gap-1.5">
                  {(['SUM', 'AVERAGE', 'COUNT', 'MAX', 'MIN'] as const).map((fn) => (
                    <button
                      key={fn}
                      type="button"
                      onClick={() => onAutoSum(fn)}
                      className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-mono font-bold text-blue-700 active:bg-blue-50 cursor-pointer"
                    >
                      {fn === 'AVERAGE' ? 'AVG' : fn}
                    </button>
                  ))}
                </div>
              </SubSection>

              <SubSection label="Fill Selection">
                <div className="grid grid-cols-4 gap-1.5">
                  <ActionBtn icon={<ArrowDown size={14} />} label="Down" onClick={() => onFillDirection?.('down')} />
                  <ActionBtn icon={<ArrowRight size={14} />} label="Right" onClick={() => onFillDirection?.('right')} />
                  <ActionBtn icon={<ArrowUp size={14} />} label="Up" onClick={() => onFillDirection?.('up')} />
                  <ActionBtn icon={<ArrowLeft size={14} />} label="Left" onClick={() => onFillDirection?.('left')} />
                </div>
              </SubSection>
            </ToolSection>

            <ToolSection icon={<CopyMinus size={13} />} title="Data Tools">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<CopyMinus size={14} />} label="Deduplicate" onClick={() => onRemoveDuplicates?.()} />
                <ActionBtn icon={<SplitSquareHorizontal size={14} />} label="Text to Cols" onClick={() => onTextToColumns?.()} />
                <ActionBtn icon={<ShieldCheck size={14} />} label="Validation" onClick={() => { onClose(); onDataValidation(); }} />
                <ActionBtn icon={<Table2 size={14} />} label="Create Table" onClick={() => { onClose(); onInsertTable?.(); }} />
              </div>
            </ToolSection>

            {onSelectSpecial && (
              <ToolSection icon={<MousePointerClick size={13} />} title="Select Special Cells">
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['formulas', 'Formulas'],
                      ['comments', 'Notes'],
                      ['conditional', 'Styled'],
                      ['constants', 'Constants'],
                      ['validation', 'Validated'],
                      ['blanks', 'Blanks'],
                    ] as const
                  ).map(([type, label]) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => onSelectSpecial(type)}
                      className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-700 active:bg-blue-50 cursor-pointer"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </ToolSection>
            )}

            <ToolSection icon={<FileUp size={13} />} title="Import & Export Data">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<FileUp size={14} />} label="Import CSV / XLSX" onClick={() => { onClose(); onImportCSV(); }} />
                {onExportCSV && (
                  <ActionBtn icon={<FileDown size={14} />} label="Export Sheet CSV" onClick={() => onExportCSV()} />
                )}
              </div>
            </ToolSection>
          </>
        )}

        {tab === 'layout' && (
          <>
            <ToolSection first icon={<PlusCircle size={13} />} title="Insert">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<Plus size={14} />} label="Insert Cells" onClick={() => onInsertCells?.()} />
                <ActionBtn icon={<Plus size={14} />} label="Insert Row" onClick={() => onInsertRow()} />
                <ActionBtn icon={<Plus size={14} />} label="Insert Column" onClick={() => onInsertColumn()} />
                <ActionBtn icon={<FilePlus size={14} />} label="New Sheet" onClick={() => onAddSheet()} />
              </div>
            </ToolSection>

            <ToolSection icon={<Trash2 size={13} />} title="Delete">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<Trash2 size={14} />} label="Delete Cells" tone="danger" onClick={() => onDeleteCells?.()} />
                <ActionBtn icon={<Trash2 size={14} />} label="Delete Row" tone="danger" onClick={() => onDeleteRow()} />
                <ActionBtn icon={<Trash2 size={14} />} label="Delete Column" tone="danger" onClick={() => onDeleteColumn()} />
                <ActionBtn icon={<Trash2 size={14} />} label="Delete Sheet" tone="danger" onClick={() => onDeleteSheet()} />
              </div>
            </ToolSection>

            <ToolSection icon={<MoveHorizontal size={13} />} title="Size & AutoFit">
              <div className="grid grid-cols-2 gap-1.5">
                <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl p-1">
                  <button type="button" onClick={() => onResizeCol(-12)} className="h-8 w-8 flex items-center justify-center rounded-lg bg-white border border-slate-200 font-bold cursor-pointer">-</button>
                  <span className="text-xs font-medium text-slate-600 flex items-center gap-1"><MoveHorizontal size={13} /> Width</span>
                  <button type="button" onClick={() => onResizeCol(12)} className="h-8 w-8 flex items-center justify-center rounded-lg bg-white border border-slate-200 font-bold cursor-pointer">+</button>
                </div>
                <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl p-1">
                  <button type="button" onClick={() => onResizeRow(-8)} className="h-8 w-8 flex items-center justify-center rounded-lg bg-white border border-slate-200 font-bold cursor-pointer">-</button>
                  <span className="text-xs font-medium text-slate-600 flex items-center gap-1"><MoveVertical size={13} /> Height</span>
                  <button type="button" onClick={() => onResizeRow(8)} className="h-8 w-8 flex items-center justify-center rounded-lg bg-white border border-slate-200 font-bold cursor-pointer">+</button>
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
                <ActionBtn icon={<Eraser size={14} />} label="Format" onClick={() => onClear('formats')} />
                <ActionBtn icon={<Trash2 size={14} />} label="Clear All" tone="danger" onClick={() => onClear('all')} />
              </div>
            </ToolSection>
          </>
        )}

        {tab === 'view' && (
          <>
            <ToolSection first icon={<Eye size={13} />} title="Sheet Display">
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn
                  icon={<Grid3X3 size={14} />}
                  label="Gridlines"
                  active={showGridlines}
                  onClick={onToggleGridlines}
                />
                <ActionBtn
                  icon={<Snowflake size={14} />}
                  label="Freeze Row 1"
                  active={freezeHeaderRow}
                  onClick={() => onToggleFreezeHeaderRow?.()}
                />
                <ActionBtn
                  icon={<FunctionSquare size={14} />}
                  label="Formulas"
                  active={showFormulas}
                  onClick={() => onToggleShowFormulas?.()}
                />
              </div>
            </ToolSection>

            <ToolSection icon={<ZoomIn size={13} />} title={`Zoom (${Math.round(zoom * 100)}%)`}>
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn icon={<ZoomOut size={14} />} label="Zoom Out" onClick={() => onZoomChange(Math.max(0.25, Number((zoom - 0.1).toFixed(2))))} />
                <ActionBtn icon={<Maximize2 size={14} />} label="Reset 100%" active={Math.round(zoom * 100) === 100} onClick={() => onZoomChange(1)} />
                <ActionBtn icon={<ZoomIn size={14} />} label="Zoom In" onClick={() => onZoomChange(Math.min(4, Number((zoom + 0.1).toFixed(2))))} />
              </div>
              <SubSection label="Quick Scale Presets">
                <div className="grid grid-cols-4 gap-1.5">
                  {[0.75, 1, 1.25, 1.5].map((presetZoom) => (
                    <button
                      key={presetZoom}
                      type="button"
                      onClick={() => onZoomChange(presetZoom)}
                      className={cn(
                        'min-h-[34px] rounded-lg border text-xs font-mono font-semibold cursor-pointer',
                        Math.round(zoom * 100) === Math.round(presetZoom * 100)
                          ? 'bg-blue-50 border-blue-300 text-blue-700'
                          : 'bg-slate-50/70 border-slate-200 text-slate-700'
                      )}
                    >
                      {Math.round(presetZoom * 100)}%
                    </button>
                  ))}
                </div>
              </SubSection>
            </ToolSection>

            <ToolSection icon={<Clock size={13} />} title="Workspace & Help">
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn icon={<RotateCcw size={14} />} label="Reset Size" onClick={onResetSize} />
                <ActionBtn icon={<Clock size={14} />} label="History" onClick={() => { onClose(); onToggleHistory(); }} />
                <ActionBtn icon={<Keyboard size={14} />} label="Shortcuts" onClick={() => { onClose(); onOpenShortcuts(); }} />
              </div>
            </ToolSection>
          </>
        )}

        {tab === 'sheets' && (
          <>
            <ToolSection
              first
              icon={<Layers size={13} />}
              title="Worksheets"
              action={
                <button
                  type="button"
                  onClick={onAddSheet}
                  className="h-7 px-2.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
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
                      'w-full min-h-[40px] px-3 flex items-center justify-between text-xs font-medium transition-colors cursor-pointer',
                      s.id === activeSheetId ? 'bg-blue-50/70 text-blue-700 font-semibold' : 'bg-white text-slate-700 hover:bg-slate-50'
                    )}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
                        style={{ backgroundColor: s.tabColor || (s.id === activeSheetId ? '#2563eb' : '#cbd5e1') }}
                      />
                      <span className="truncate">{s.name}</span>
                    </span>
                    {s.id === activeSheetId && <span className="text-[11px] font-medium text-blue-600">Active</span>}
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
                  <div className="flex items-center justify-between gap-1.5 p-2 rounded-xl border border-slate-200 bg-slate-50/70">
                    {(() => {
                      const activeColor = sheets.find((s) => s.id === activeSheetId)?.tabColor;
                      return (
                        <>
                          <button
                            type="button"
                            aria-label="Clear sheet tab color"
                            onClick={() => onSetSheetColor(activeSheetId, undefined)}
                            className={cn(
                              'w-7 h-7 rounded-full border flex items-center justify-center text-slate-500 bg-white cursor-pointer',
                              !activeColor ? 'ring-2 ring-blue-600 border-blue-600' : 'border-slate-300'
                            )}
                          >
                            <Ban size={12} />
                          </button>
                          {SHEET_TAB_COLORS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              aria-label={`Set sheet tab color ${c}`}
                              onClick={() => onSetSheetColor(activeSheetId, c)}
                              style={{ backgroundColor: c }}
                              className={cn(
                                'w-7 h-7 rounded-full cursor-pointer transition-transform active:scale-95',
                                activeColor === c ? 'ring-2 ring-slate-900 ring-offset-1' : 'ring-1 ring-black/10'
                              )}
                            />
                          ))}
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

        {tab === 'table' && activeTable && (
          <>
            <ToolSection first icon={<Table2 size={13} />} title="Table Name & Options">
              <input
                type="text"
                value={activeTable.name}
                onChange={(e) => onTableOptionChange?.(activeTable.id, 'name', e.target.value)}
                aria-label="Table name"
                className="w-full h-9 px-3 text-sm font-medium bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 outline-none"
              />
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['headerRow', 'Header Row'],
                    ['totalRow', 'Total Row'],
                    ['bandedRows', 'Banded Rows'],
                    ['firstColumn', 'First Column'],
                    ['lastColumn', 'Last Column'],
                    ['filterButton', 'Filter Buttons'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(activeTable[key])}
                      onChange={(e) => onTableOptionChange?.(activeTable.id, key, e.target.checked)}
                      className="w-4 h-4 accent-blue-600 rounded"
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
                      'h-9 rounded-lg border overflow-hidden flex flex-col cursor-pointer',
                      activeTable.style.name === st.name ? 'ring-2 ring-blue-600 border-blue-600' : 'border-slate-200'
                    )}
                    title={st.name}
                  >
                    <span className="h-3 w-full" style={{ backgroundColor: st.headerBg }} />
                    <span className="flex-1 w-full" style={{ backgroundColor: st.rowOddBg }} />
                  </button>
                ))}
              </div>

              <ActionBtn
                icon={<Table2 size={14} />}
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
    </section>
  );
};

export default MobileToolsDrawer;
