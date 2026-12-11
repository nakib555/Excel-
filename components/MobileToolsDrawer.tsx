import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';
import { CellStyle, Sheet, SheetChartType, SparklineType, Table } from '../types';
import { cn } from '../utils';
import { TABLE_STYLES } from './tabs/Home/Styles/tableData';

export type MobileDrawerTab = 'format' | 'insert' | 'data' | 'layout' | 'sheets' | 'table';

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
  onApplyBorder?: (placement: any, lineStyle: any, lineColor: string) => void;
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
  onApplyCFRule?: (ruleType: string) => void;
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
const CELL_STYLE_PRESETS: { name: string; previewClass: string; style: CellStyle }[] = [
  { name: 'Normal', previewClass: 'bg-white text-slate-800 border-slate-200', style: { bg: undefined, color: undefined, bold: false, italic: false, underline: false, borders: undefined, fontSize: 13, fontFamily: 'DM Sans' } },
  { name: 'Good', previewClass: 'bg-emerald-100 text-emerald-900 border-emerald-200', style: { bg: '#d1fae5', color: '#065f46' } },
  { name: 'Bad', previewClass: 'bg-rose-100 text-rose-900 border-rose-200', style: { bg: '#fee2e2', color: '#991b1b' } },
  { name: 'Neutral', previewClass: 'bg-amber-100 text-amber-900 border-amber-200', style: { bg: '#fef3c7', color: '#92400e' } },
  { name: 'Accent', previewClass: 'bg-blue-600 text-white border-blue-600', style: { bg: '#2563eb', color: '#ffffff', bold: true } },
  { name: 'Heading', previewClass: 'bg-slate-100 text-slate-900 border-slate-300 font-bold', style: { bold: true, fontSize: 14, color: '#0f172a', borders: { bottom: { style: 'thick', color: '#2563eb' } } } },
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
      'min-h-[40px] px-2.5 rounded-xl border text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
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
  <section className={cn('space-y-2', !first && 'pt-3 border-t border-slate-100')}>
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="text-blue-600 shrink-0">{icon}</span>
        <h3 className="text-xs font-semibold text-slate-700 truncate">{title}</h3>
      </div>
      {action}
    </div>
    {children}
  </section>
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

  useEffect(() => {
    if (isOpen) {
      if (initialTab === 'table' && !activeTable) {
        setTab('format');
      } else {
        setTab(initialTab);
      }
    }
  }, [isOpen, initialTab, activeTable]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const currentFontSize = currentStyle.fontSize || 13;
  const currentDecimals = typeof currentStyle.decimalPlaces === 'number' ? currentStyle.decimalPlaces : 2;
  const currentIndent = currentStyle.indent || 0;

  const tabs: { id: MobileDrawerTab; label: string; icon: React.ReactNode }[] = [
    { id: 'format', label: 'Format', icon: <Paintbrush size={13} /> },
    { id: 'insert', label: 'Insert', icon: <PlusCircle size={13} /> },
    { id: 'data', label: 'Data', icon: <Database size={13} /> },
    { id: 'layout', label: 'Sheet', icon: <LayoutGrid size={13} /> },
    { id: 'sheets', label: 'File', icon: <FolderOpen size={13} /> },
    ...(activeTable ? [{ id: 'table' as const, label: 'Table', icon: <Table2 size={13} /> }] : []),
  ];

  return (
    <section
      aria-label="Workspace tools"
      className={cn(
        'md:hidden w-full flex-shrink-0 bg-white border-t border-slate-200 shadow-[0_-6px_24px_rgba(15,23,42,0.08)] flex flex-col overflow-hidden z-40',
        isTall
          ? 'h-[54dvh] min-h-[300px] max-h-[460px]'
          : 'h-[40dvh] min-h-[244px] max-h-[340px]'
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

      {/* Icon-Led Mode Tabs */}
      <div className="px-2.5 py-1.5 bg-slate-50/80 border-b border-slate-200 flex items-center gap-1 overflow-x-auto no-scrollbar flex-shrink-0">
        {tabs.map((item) => {
          const isActive = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'min-h-[32px] flex-1 min-w-[66px] px-2.5 rounded-lg text-xs inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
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

      {/* Scrollable Sections Body (Whitespace & Hairline Dividers, Zero Nested Cards) */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-3.5 bg-white">
        {tab === 'format' && (
          <>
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
                <div className="grid grid-cols-3 gap-1.5">
                  <ActionBtn icon={<Clipboard size={13} />} label="Paste Values" onClick={() => onPasteSpecial('values')} />
                  <ActionBtn icon={<FunctionSquare size={13} />} label="Formulas" onClick={() => onPasteSpecial('formulas')} />
                  <ActionBtn icon={<Paintbrush size={13} />} label="Formats" onClick={() => onPasteSpecial('formats')} />
                </div>
              )}
            </ToolSection>

            <ToolSection icon={<Type size={13} />} title="Typography & Style">
              <div className="flex items-center gap-2">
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
                <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => onToggleStyle('fontSize', Math.max(8, currentFontSize - 2))}
                    className="h-8 w-8 rounded-md bg-white border border-slate-200 text-xs font-bold cursor-pointer"
                    aria-label="Decrease font size"
                  >
                    A-
                  </button>
                  <span className="px-2 text-xs font-mono font-semibold tabular-nums">{currentFontSize}</span>
                  <button
                    type="button"
                    onClick={() => onToggleStyle('fontSize', Math.min(72, currentFontSize + 2))}
                    className="h-8 w-8 rounded-md bg-white border border-slate-200 text-xs font-bold cursor-pointer"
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

            <ToolSection icon={<Palette size={13} />} title="Color & Fill">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-500 w-10 shrink-0">Text</span>
                  <div className="flex-1 grid grid-cols-8 gap-1.5">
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
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-500 w-10 shrink-0">Fill</span>
                  <div className="flex-1 grid grid-cols-8 gap-1.5">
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
                </div>
              </div>
            </ToolSection>

            <ToolSection icon={<AlignLeft size={13} />} title="Alignment & Merge">
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn icon={<AlignLeft size={14} />} label="Left" active={currentStyle.align === 'left'} onClick={() => onToggleStyle('align', 'left')} />
                <ActionBtn icon={<AlignCenter size={14} />} label="Center" active={currentStyle.align === 'center'} onClick={() => onToggleStyle('align', 'center')} />
                <ActionBtn icon={<AlignRight size={14} />} label="Right" active={currentStyle.align === 'right'} onClick={() => onToggleStyle('align', 'right')} />
                <ActionBtn icon={<AlignVerticalJustifyStart size={14} />} label="Top" active={currentStyle.verticalAlign === 'top'} onClick={() => onToggleStyle('verticalAlign', 'top')} />
                <ActionBtn icon={<AlignVerticalJustifyCenter size={14} />} label="Middle" active={currentStyle.verticalAlign === 'middle'} onClick={() => onToggleStyle('verticalAlign', 'middle')} />
                <ActionBtn icon={<AlignVerticalJustifyEnd size={14} />} label="Bottom" active={currentStyle.verticalAlign === 'bottom'} onClick={() => onToggleStyle('verticalAlign', 'bottom')} />
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                <ActionBtn icon={<IndentDecrease size={14} />} label="Indent -" onClick={() => onToggleStyle('indent', Math.max(0, currentIndent - 1))} />
                <ActionBtn icon={<IndentIncrease size={14} />} label="Indent +" onClick={() => onToggleStyle('indent', Math.min(8, currentIndent + 1))} />
                <ActionBtn icon={<Grid size={14} />} label="Merge" onClick={() => onMerge?.('center')} />
                <ActionBtn icon={<Square size={14} />} label="Unmerge" onClick={() => onMerge?.('unmerge')} />
              </div>

              <div className="flex items-center gap-2">
                <Compass size={14} className="text-slate-400 shrink-0" />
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
            </ToolSection>

            {onApplyBorder && (
              <ToolSection icon={<Grid3X3 size={13} />} title="Borders">
                <div className="grid grid-cols-5 gap-1.5">
                  <button type="button" onClick={() => onApplyBorder('all', 'thin', '#0f172a')} className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-700 active:bg-slate-100 cursor-pointer">All</button>
                  <button type="button" onClick={() => onApplyBorder('outer', 'thin', '#0f172a')} className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-700 active:bg-slate-100 cursor-pointer">Outer</button>
                  <button type="button" onClick={() => onApplyBorder('bottom', 'thin', '#0f172a')} className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-700 active:bg-slate-100 cursor-pointer">Bottom</button>
                  <button type="button" onClick={() => onApplyBorder('bottom', 'thick', '#0f172a')} className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-700 active:bg-slate-100 cursor-pointer">Thick</button>
                  <button type="button" onClick={() => onApplyBorder('none', 'thin', '#0f172a')} className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-rose-600 active:bg-rose-50 cursor-pointer">None</button>
                </div>
              </ToolSection>
            )}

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

            <ToolSection
              icon={<Sparkles size={13} />}
              title="Styles & Highlights"
              action={
                onMergeStyles && (
                  <button type="button" onClick={() => { onClose(); onMergeStyles(); }} className="text-[11px] font-semibold text-blue-600 cursor-pointer">
                    Merge Styles...
                  </button>
                )
              }
            >
              <div className="grid grid-cols-3 gap-1.5">
                {CELL_STYLE_PRESETS.map((preset) => (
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
              <div className="grid grid-cols-3 gap-1.5">
                <button type="button" onClick={() => onApplyCFRule?.('greaterThan')} className="min-h-[34px] rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs font-semibold cursor-pointer">Alert Red</button>
                <button type="button" onClick={() => onApplyCFRule?.('lessThan')} className="min-h-[34px] rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold cursor-pointer">Success Green</button>
                <button type="button" onClick={() => onApplyCFRule?.('databar')} className="min-h-[34px] rounded-lg bg-blue-50 text-blue-800 border border-blue-200 text-xs font-semibold cursor-pointer">Cobalt Tint</button>
              </div>
              {onClearRules && (
                <div className="grid grid-cols-2 gap-1.5">
                  <button type="button" onClick={() => onClearRules('selection')} className="min-h-[32px] rounded-lg border border-slate-200 text-[11px] font-medium text-slate-600 cursor-pointer">Clear Selection Rules</button>
                  <button type="button" onClick={() => onClearRules('sheet')} className="min-h-[32px] rounded-lg border border-slate-200 text-[11px] font-medium text-slate-600 cursor-pointer">Clear Sheet Rules</button>
                </div>
              )}
            </ToolSection>

            <ToolSection icon={<Eraser size={13} />} title="Clear Cell">
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn icon={<Eraser size={14} />} label="Values" onClick={() => onClear('contents')} />
                <ActionBtn icon={<Eraser size={14} />} label="Format" onClick={() => onClear('formats')} />
                <ActionBtn icon={<Trash2 size={14} />} label="Clear All" tone="danger" onClick={() => onClear('all')} />
              </div>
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
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                  {TABLE_STYLES.slice(0, 8).map((st) => (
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
            <ToolSection first icon={<Sparkles size={13} />} title="AI & Search">
              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn icon={<Sparkles size={15} />} label="Lattice AI Studio" tone="primary" onClick={() => { onClose(); onToggleAI(); }} />
                <ActionBtn icon={<Search size={15} />} label="Find" onClick={() => { onClose(); onFindReplace('find'); }} />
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

            <ToolSection icon={<Sigma size={13} />} title="Quick Calculations">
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
            </ToolSection>

            <ToolSection icon={<ArrowDown size={13} />} title="Fill Selection">
              <div className="grid grid-cols-4 gap-1.5">
                <ActionBtn icon={<ArrowDown size={14} />} label="Down" onClick={() => onFillDirection?.('down')} />
                <ActionBtn icon={<ArrowRight size={14} />} label="Right" onClick={() => onFillDirection?.('right')} />
                <ActionBtn icon={<ArrowUp size={14} />} label="Up" onClick={() => onFillDirection?.('up')} />
                <ActionBtn icon={<ArrowLeft size={14} />} label="Left" onClick={() => onFillDirection?.('left')} />
              </div>
            </ToolSection>

            <ToolSection icon={<CopyMinus size={13} />} title="Data Tools">
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn icon={<CopyMinus size={14} />} label="Deduplicate" onClick={() => onRemoveDuplicates?.()} />
                <ActionBtn icon={<SplitSquareHorizontal size={14} />} label="Text to Cols" onClick={() => onTextToColumns?.()} />
                <ActionBtn icon={<SlidersHorizontal size={14} />} label="Validate" onClick={() => { onClose(); onDataValidation(); }} />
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
          </>
        )}

        {tab === 'layout' && (
          <>
            <ToolSection first icon={<PlusCircle size={13} />} title="Insert & Delete">
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn icon={<Plus size={14} />} label="Ins Cells" onClick={() => onInsertCells?.()} />
                <ActionBtn icon={<Plus size={14} />} label="Ins Row" onClick={() => onInsertRow()} />
                <ActionBtn icon={<Plus size={14} />} label="Ins Col" onClick={() => onInsertColumn()} />
                <ActionBtn icon={<Trash2 size={14} />} label="Del Cells" tone="danger" onClick={() => onDeleteCells?.()} />
                <ActionBtn icon={<Trash2 size={14} />} label="Del Row" tone="danger" onClick={() => onDeleteRow()} />
                <ActionBtn icon={<Trash2 size={14} />} label="Del Col" tone="danger" onClick={() => onDeleteColumn()} />
              </div>
            </ToolSection>

            <ToolSection icon={<MoveHorizontal size={13} />} title="Row & Column Dimensions">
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

            <ToolSection icon={<Eye size={13} />} title="Visibility & View">
              <div className="grid grid-cols-3 gap-1.5">
                <ActionBtn icon={<EyeOff size={14} />} label="Hide Row" onClick={() => onHideRow?.()} />
                <ActionBtn icon={<EyeOff size={14} />} label="Hide Col" onClick={() => onHideCol?.()} />
                <ActionBtn icon={<Eye size={14} />} label="Unhide All" onClick={() => { onUnhideRow?.(); onUnhideCol?.(); }} />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <ActionBtn
                  icon={<Snowflake size={14} />}
                  label="Freeze Row 1"
                  active={freezeHeaderRow}
                  onClick={() => onToggleFreezeHeaderRow?.()}
                />
                <ActionBtn
                  icon={<FunctionSquare size={14} />}
                  label="Show Formulas"
                  active={showFormulas}
                  onClick={() => onToggleShowFormulas?.()}
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
                  <Grid3X3 size={14} className="text-blue-600" />
                  <span>Gridlines & Zoom ({Math.round(zoom * 100)}%)</span>
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={onToggleGridlines}
                    className={cn(
                      'h-8 px-2.5 rounded-lg border text-xs font-medium cursor-pointer',
                      showGridlines ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-white border-slate-200 text-slate-600'
                    )}
                  >
                    Lines
                  </button>
                  <button type="button" onClick={() => onZoomChange(Math.max(0.25, Number((zoom - 0.15).toFixed(2))))} className="h-8 w-8 rounded-lg border border-slate-200 bg-white font-bold cursor-pointer">-</button>
                  <button type="button" onClick={() => onZoomChange(1)} className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs font-mono cursor-pointer">100%</button>
                  <button type="button" onClick={() => onZoomChange(Math.min(4, Number((zoom + 0.15).toFixed(2))))} className="h-8 w-8 rounded-lg border border-slate-200 bg-white font-bold cursor-pointer">+</button>
                </div>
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
                      <Layers size={13} />
                      {s.name}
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
                {TABLE_STYLES.slice(0, 8).map((st) => (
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
