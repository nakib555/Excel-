import React, { useState, memo, useEffect, useRef, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  Undo2,
  Redo2,
  History,
  Download,
  Upload,
  Search,
  Bold as BoldIcon,
  Italic as ItalicIcon,
  Underline as UnderlineIcon,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  IndentIncrease,
  IndentDecrease,
  WrapText,
  Paintbrush,
  Scissors,
  Copy,
  DollarSign,
  Percent,
  ArrowDownAZ,
  ArrowUpZA,
  Filter,
  Sigma,
  ShieldCheck,
  Plus,
  Trash2,
  CheckSquare,
  Link2,
  MessageSquare,
  EyeOff,
  Eye,
  Grid3X3,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Save,
  RefreshCw,
  FilePlus,
  FileSpreadsheet,
  Printer,
  ChevronUp,
  ChevronDown,
  SlidersHorizontal,
  Table2,
  Columns3,
  Rows3,
  Maximize2,
  Keyboard,
  BarChart3,
  LineChart,
  PieChart,
  AreaChart,
  ScatterChart,
  BarChartHorizontal,
  Activity,
  CopyMinus,
  SplitSquareHorizontal,
  Layers,
  Snowflake,
  FunctionSquare,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowLeft,
  Eraser,
  Compass,
  AArrowUp,
  AArrowDown,
  PlusCircle,
  Database,
  LayoutGrid,
  FolderOpen,
  Lock,
  Unlock,
  ShieldAlert,
  Sun,
  Moon,
  Flame,
  Check,
  Tag,
  GitBranch,
  GitMerge,
  Ban,
  AlertCircle,
  Calculator,
  Zap,
  Target,
} from 'lucide-react';
import { TabProps, SmartDropdown, Tooltip } from './shared';
import { cn, formatZoomPercent, stepZoom, ZOOM_MIN_PCT, ZOOM_MAX_PCT, ZOOM_STEP_PCT } from '../utils';
import { useTheme } from '../app/theme/ThemeProvider';
import { THEME_OPTIONS, getThemeOption, WorkspaceTheme } from '../app/theme/themeConfig';
import FontSelector from './tabs/Home/Font/FontSelector';
import FontSizeSelector from './tabs/Home/Font/FontSizeSelector';
import Borders from './tabs/Home/Font/Borders';
import FillColor from './tabs/Home/Font/FillColor';
import FontColor from './tabs/Home/Font/FontColor';
import MergeCenter from './tabs/Home/Alignment/MergeCenter';
import NumberFormatSelector from './tabs/Home/Number/NumberFormatSelector';
import CellStyles from './tabs/Home/Styles/CellStyles';
import Paste from './tabs/Home/Clipboard/Paste';
import ConditionalFormatting from './tabs/Home/Styles/ConditionalFormatting';
import FormatAsTable from './tabs/Home/Styles/FormatAsTable';
import { TABLE_STYLES } from './tabs/Home/Styles/tableData';
import { DropdownGridSkeleton } from './Skeletons';

const TableStylesGallery = lazy(() => import('./tabs/Home/Styles/TableStylesGallery'));

type WorkspaceMode = 'Format' | 'Insert' | 'Formulas' | 'Data' | 'Sheet' | 'View' | 'File' | 'Table';

interface ToolbarProps extends TabProps {
  onToggleAI?: () => void;
  onToggleHistory?: () => void;
}

const ToolIconBtn: React.FC<{
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  ariaLabel?: string;
  children: React.ReactNode;
  className?: string;
}> = ({ onClick, active, disabled, title, ariaLabel, children, className }) => (
  <Tooltip content={title}>
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel || title}
      className={cn(
        'h-7 min-w-7 px-1.5 inline-flex items-center justify-center rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lt-accent)] cursor-pointer',
        active
          ? 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)] ring-1 ring-[var(--lt-accent-border)]'
          : 'text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)] hover:text-[var(--lt-text-primary)]',
        disabled && 'opacity-35 pointer-events-none',
        className
      )}
    >
      {children}
    </button>
  </Tooltip>
);

const StripDivider = () => <div className="h-5 w-px bg-[var(--lt-border)] mx-1 shrink-0" />;

const Toolbar: React.FC<ToolbarProps> = (props) => {
  const {
    currentStyle,
    onToggleStyle,
    onApplyStyle,
    onExport,
    onExportCSV,
    onImportCSV,
    onClear,
    onCopy,
    onCut,
    onPaste,
    onPasteSpecial,
    onFormatPainter,
    isFormatPainterActive,
    onAutoSum,
    onFillDirection,
    onInsertRow,
    onInsertColumn,
    onInsertCells,
    onInsertSheet,
    onDeleteRow,
    onDeleteColumn,
    onDeleteCells,
    onDeleteSheet,
    onFormatRowHeight,
    onFormatColWidth,
    onAutoFitRowHeight,
    onAutoFitColWidth,
    onHideRow,
    onHideCol,
    onUnhideRow,
    onUnhideCol,
    onRenameSheet,
    onMoveCopySheet,
    onSort,
    onMerge,
    onToggleFilter,
    onDataValidation,
    onRemoveDuplicates,
    onTextToColumns,
    onOpenFormatDialog,
    onToggleAI,
    onToggleHistory,
    onInsertTable,
    onInsertChart,
    onInsertSparkline,
    onInsertCheckbox,
    onInsertLink,
    onInsertComment,
    onDeleteComment,
    onFindReplace,
    onSelectSpecial,
    onMergeStyles,
    onApplyBorder,
    onApplyCFRule,
    onClearRules,
    onManageCFRules,
    onOpenPivotBuilder,
    onOpenSubtotalDialog,
    onFormatAsTable,
    activeTable,
    onTableOptionChange,
    onConvertToRange,
    onSave,
    onToggleAutoSave,
    isAutoSave,
    onUndo,
    onRedo,
    canUndo,
    canRedo,
    activeSheetName,
    saveStatusText,
    showGridlines = true,
    onToggleGridlines,
    showFormulas = false,
    onToggleShowFormulas,
    freezeHeaderRow = false,
    onToggleFreezeHeaderRow,
    freezePanes,
    onSetFreezePanes,
    onFreezeAtActiveCell,
    zoom = 1,
    onZoomChange,
    onNewWorkbook,
    onOpenShortcuts,
    onResetSize,
    onProtectSheet,
    onProtectWorkbook,
    onLockCell,
    isSheetProtected = false,
    isWorkbookProtected = false,
    isLiveEditing = false,
    onBlockedWhileEditing,
    onOpenFunctionBrowser,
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
  } = props;

  const { theme, setTheme } = useTheme();
  const currentThemeOption = getThemeOption(theme);

  const [mode, setMode] = useState<WorkspaceMode>('Format');
  const [stripCollapsed, setStripCollapsed] = useState(false);
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const [isTableGalleryOpen, setIsTableGalleryOpen] = useState(false);
  const [isAutoSumOpen, setIsAutoSumOpen] = useState(false);
  const [isFillOpen, setIsFillOpen] = useState(false);
  const [isOrientationOpen, setIsOrientationOpen] = useState(false);
  const [isFindMenuOpen, setIsFindMenuOpen] = useState(false);
  const [isSparklineOpen, setIsSparklineOpen] = useState(false);
  const [isSizeMenuOpen, setIsSizeMenuOpen] = useState(false);
  const [isClearMenuOpen, setIsClearMenuOpen] = useState(false);
  const [isFreezeMenuOpen, setIsFreezeMenuOpen] = useState(false);

  const renderThemeIcon = (id: WorkspaceTheme, size: number = 14) => {
    if (id === 'dark') return <Moon size={size} />;
    if (id === 'halloween') return <Flame size={size} />;
    return <Sun size={size} />;
  };

  const prevTableIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!activeTable && mode === 'Table') {
      setMode('Format');
    }
    if (activeTable && activeTable.id !== prevTableIdRef.current) {
      setMode('Table');
      setStripCollapsed(false);
    }
    prevTableIdRef.current = activeTable ? activeTable.id : null;
  }, [activeTable, mode]);

  const modeItems: { id: WorkspaceMode; icon: React.ReactNode }[] = [
    { id: 'Format', icon: <Paintbrush size={13} /> },
    { id: 'Insert', icon: <PlusCircle size={13} /> },
    { id: 'Formulas', icon: <FunctionSquare size={13} /> },
    { id: 'Data', icon: <Database size={13} /> },
    { id: 'Sheet', icon: <LayoutGrid size={13} /> },
    { id: 'View', icon: <Eye size={13} /> },
    { id: 'File', icon: <FolderOpen size={13} /> },
    ...(activeTable ? [{ id: 'Table' as const, icon: <Table2 size={13} /> }] : []),
  ];

  const isFreezeActive = Boolean(freezeHeaderRow || (freezePanes?.rows ?? 0) > 0 || (freezePanes?.cols ?? 0) > 0);

  const currentFontSize = currentStyle.fontSize || 13;
  const currentDecimals = typeof currentStyle.decimalPlaces === 'number' ? currentStyle.decimalPlaces : 2;
  const currentIndent = currentStyle.indent || 0;

  return (
    <header
      data-live-edit-guard="true"
      onMouseDownCapture={(e) => {
        if (isLiveEditing) {
          e.preventDefault();
        }
      }}
      onClickCapture={(e) => {
        if (isLiveEditing) {
          e.stopPropagation();
          e.preventDefault();
          onBlockedWhileEditing?.();
        }
      }}
      className="flex flex-col bg-[var(--lt-bg-surface)] z-40 select-none transition-colors duration-150"
    >
      {/* Tier 1: Workspace Header */}
      <div className="h-11 md:h-12 bg-[var(--lt-bg-surface)] border-b border-[var(--lt-border)] px-2.5 md:px-4 flex items-center justify-between gap-2">
        {/* Brand + Context */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-[var(--lt-accent-cta)] text-[var(--lt-accent-cta-text)] flex items-center justify-center shadow-xs shrink-0 transition-colors">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <rect x="4" y="4" width="16" height="16" rx="2" />
              <path d="M4 10h16M10 4v16" />
            </svg>
          </div>
          <h1 className="font-display font-bold text-base tracking-tight text-[var(--lt-text-primary)] whitespace-nowrap shrink-0">
            Lattice
          </h1>
          <span className="hidden xl:inline text-xs text-[var(--lt-text-muted)] font-medium truncate max-w-[200px]">
            {activeSheetName || 'Sheet1'} · {saveStatusText || (isAutoSave ? 'Auto-saved' : 'Local')}
          </span>
        </div>

        {/* Center Mode Switcher (Tablet & Desktop) */}
        <nav className="hidden md:flex items-center gap-0.5 lg:gap-1 h-full overflow-x-auto no-scrollbar" aria-label="Workspace modes">
          {modeItems.map(({ id: m, icon }) => {
            const isActive = mode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  if (isActive && stripCollapsed) {
                    setStripCollapsed(false);
                  } else {
                    setMode(m);
                    setStripCollapsed(false);
                  }
                }}
                className={cn(
                  'relative h-full px-2 lg:px-2.5 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:bg-[var(--lt-bg-subtle)]',
                  isActive
                    ? 'text-[var(--lt-accent-text)] font-semibold'
                    : 'text-[var(--lt-text-secondary)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-subtle)]',
                  m === 'Table' && !isActive && 'text-[var(--lt-accent-text)]'
                )}
              >
                <span className={cn('hidden lg:inline-flex', isActive ? 'text-[var(--lt-accent-text)]' : 'text-[var(--lt-text-muted)]')}>
                  {icon}
                </span>
                <span>{m}</span>
                {isActive && (
                  <motion.span
                    layoutId="desktopToolbarModeUnderline"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-[var(--lt-accent)]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-1 md:gap-1.5 shrink-0">
          <ToolIconBtn onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)" className="h-8 min-w-8">
            <Undo2 size={15} />
          </ToolIconBtn>
          <ToolIconBtn onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Y)" className="h-8 min-w-8">
            <Redo2 size={15} />
          </ToolIconBtn>

          <SmartDropdown
            open={isThemeMenuOpen}
            onToggle={() => setIsThemeMenuOpen((prev) => !prev)}
            contentWidth="w-60"
            trigger={
              <button
                type="button"
                data-theme-switcher-trigger="true"
                aria-label={`Workspace theme: ${currentThemeOption.label}`}
                aria-expanded={isThemeMenuOpen}
                title={`Theme: ${currentThemeOption.label}`}
                className={cn(
                  'h-8 px-2 sm:px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                  isThemeMenuOpen
                    ? 'bg-[var(--lt-accent-soft)] border-[var(--lt-accent-border)] text-[var(--lt-accent-text)]'
                    : 'bg-[var(--lt-bg-subtle)] border-[var(--lt-border)] text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)] hover:text-[var(--lt-text-primary)]'
                )}
              >
                <span className="text-[var(--lt-accent-text)]">{renderThemeIcon(theme, 14)}</span>
                <span className="hidden lg:inline">{currentThemeOption.shortLabel}</span>
                <ChevronDown size={11} className="opacity-65 hidden sm:inline" />
              </button>
            }
          >
            <div className="p-1.5 space-y-1">
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--lt-text-muted)]">
                Workspace Theme
              </div>
              {THEME_OPTIONS.map((opt) => {
                const isSelected = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-theme-option={opt.id}
                    onClick={(e) => {
                      setTheme(opt.id, e);
                      setIsThemeMenuOpen(false);
                    }}
                    className={cn(
                      'w-full px-2.5 py-2 rounded-lg text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)] ring-1 ring-[var(--lt-accent-border)]'
                        : 'text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)] hover:text-[var(--lt-text-primary)]'
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="inline-flex items-center gap-1.5 shrink-0">
                        <span
                          data-theme-preview="true"
                          className="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: opt.preview.surface,
                            borderColor: opt.preview.accent,
                            color: opt.preview.accent,
                          }}
                        >
                          {renderThemeIcon(opt.id, 13)}
                        </span>
                        <span
                          data-theme-preview="true"
                          className="w-2 h-2 rounded-full shrink-0 border border-black/15"
                          style={{ backgroundColor: opt.preview.secondary }}
                        />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold leading-tight truncate">{opt.label}</div>
                        <div className="text-[10px] text-[var(--lt-text-muted)] truncate">{opt.description}</div>
                      </div>
                    </div>
                    {isSelected && <Check size={14} className="text-[var(--lt-accent-text)] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </SmartDropdown>

          <button
            type="button"
            onClick={onToggleHistory}
            title="Version History"
            aria-label="Version History"
            className="inline-flex h-8 px-2 sm:px-2.5 items-center gap-1.5 rounded-lg text-xs font-medium text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)] hover:text-[var(--lt-text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <History size={14} />
            <span className="hidden lg:inline">History</span>
          </button>

          <button
            type="button"
            onClick={onToggleAI}
            aria-label="Open Lattice AI Studio"
            className="h-8 px-2.5 items-center gap-1.5 rounded-lg text-xs font-semibold bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)] hover:opacity-90 border border-[var(--lt-accent-border)] transition-colors inline-flex whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles size={14} />
            <span className="hidden lg:inline">AI Studio</span>
          </button>

          <button
            type="button"
            onClick={onExport}
            aria-label="Export workbook"
            className="h-8 px-2.5 md:px-3 items-center gap-1.5 rounded-lg text-xs font-semibold bg-[var(--lt-accent-cta)] hover:bg-[var(--lt-accent-cta-hover)] text-[var(--lt-accent-cta-text)] transition-colors inline-flex whitespace-nowrap shrink-0 shadow-xs cursor-pointer"
          >
            <Download size={14} />
            <span className="hidden lg:inline">Export</span>
          </button>

          <button
            type="button"
            onClick={() => setStripCollapsed((c) => !c)}
            title={stripCollapsed ? 'Show tool strip' : 'Collapse tool strip'}
            aria-label={stripCollapsed ? 'Show tool strip' : 'Collapse tool strip'}
            className="hidden md:inline-flex h-8 w-7 items-center justify-center rounded-md text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] transition-colors cursor-pointer"
          >
            {stripCollapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          </button>
        </div>
      </div>

      {/* Tier 2: Single-Row Contextual Tool Strip (Tablet & Desktop) */}
      <AnimatePresence initial={false}>
        {!stripCollapsed && (
          <motion.div
            key="desktop-toolbar-strip"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 48 }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="hidden md:block overflow-hidden bg-[var(--lt-bg-subtle)] border-b border-[var(--lt-border)]"
          >
            <div className="h-12 px-3 md:px-4 flex items-center overflow-x-auto no-scrollbar">
              <motion.div
                key={mode}
                initial={{ opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                className="flex items-center gap-1 flex-nowrap w-full"
              >
          {mode === 'Format' && (
            <>
              <ToolIconBtn onClick={onCut} title="Cut (Ctrl+X)">
                <Scissors size={14} />
              </ToolIconBtn>
              <ToolIconBtn onClick={onCopy} title="Copy (Ctrl+C)">
                <Copy size={14} />
              </ToolIconBtn>
              <Paste compact onPaste={onPaste} onPasteSpecial={onPasteSpecial} />
              <ToolIconBtn onClick={onFormatPainter} active={isFormatPainterActive} title="Format Painter">
                <Paintbrush size={14} />
              </ToolIconBtn>

              <StripDivider />

              <FontSelector currentStyle={currentStyle} onToggleStyle={onToggleStyle} />
              <FontSizeSelector currentStyle={currentStyle} onToggleStyle={onToggleStyle} />
              <ToolIconBtn
                onClick={() => onToggleStyle('fontSize', Math.min(72, currentFontSize + 2))}
                title="Increase Font Size"
              >
                <AArrowUp size={14} />
              </ToolIconBtn>
              <ToolIconBtn
                onClick={() => onToggleStyle('fontSize', Math.max(8, currentFontSize - 2))}
                title="Decrease Font Size"
              >
                <AArrowDown size={14} />
              </ToolIconBtn>

              <ToolIconBtn onClick={() => onToggleStyle('bold')} active={!!currentStyle.bold} title="Bold (Ctrl+B)">
                <BoldIcon size={14} />
              </ToolIconBtn>
              <ToolIconBtn onClick={() => onToggleStyle('italic')} active={!!currentStyle.italic} title="Italic (Ctrl+I)">
                <ItalicIcon size={14} />
              </ToolIconBtn>
              <ToolIconBtn onClick={() => onToggleStyle('underline')} active={!!currentStyle.underline} title="Underline (Ctrl+U)">
                <UnderlineIcon size={14} />
              </ToolIconBtn>

              <Borders onApplyBorder={onApplyBorder} />
              <FillColor currentStyle={currentStyle} onToggleStyle={onToggleStyle} />
              <FontColor currentStyle={currentStyle} onToggleStyle={onToggleStyle} />

              <StripDivider />

              <ToolIconBtn onClick={() => onToggleStyle('align', 'left')} active={currentStyle.align === 'left'} title="Align Left">
                <AlignLeft size={14} />
              </ToolIconBtn>
              <ToolIconBtn onClick={() => onToggleStyle('align', 'center')} active={currentStyle.align === 'center'} title="Align Center">
                <AlignCenter size={14} />
              </ToolIconBtn>
              <ToolIconBtn onClick={() => onToggleStyle('align', 'right')} active={currentStyle.align === 'right'} title="Align Right">
                <AlignRight size={14} />
              </ToolIconBtn>

              <ToolIconBtn onClick={() => onToggleStyle('verticalAlign', 'top')} active={currentStyle.verticalAlign === 'top'} title="Top Align">
                <AlignVerticalJustifyStart size={14} />
              </ToolIconBtn>
              <ToolIconBtn onClick={() => onToggleStyle('verticalAlign', 'middle')} active={currentStyle.verticalAlign === 'middle'} title="Middle Align">
                <AlignVerticalJustifyCenter size={14} />
              </ToolIconBtn>
              <ToolIconBtn onClick={() => onToggleStyle('verticalAlign', 'bottom')} active={currentStyle.verticalAlign === 'bottom'} title="Bottom Align">
                <AlignVerticalJustifyEnd size={14} />
              </ToolIconBtn>

              <ToolIconBtn
                onClick={() => onToggleStyle('indent', Math.max(0, currentIndent - 1))}
                title="Decrease Indent"
              >
                <IndentDecrease size={14} />
              </ToolIconBtn>
              <ToolIconBtn
                onClick={() => onToggleStyle('indent', Math.min(8, currentIndent + 1))}
                title="Increase Indent"
              >
                <IndentIncrease size={14} />
              </ToolIconBtn>

              <SmartDropdown
                open={isOrientationOpen}
                onToggle={() => setIsOrientationOpen(!isOrientationOpen)}
                contentWidth="w-48"
                triggerClassName="h-auto"
                trigger={
                  <Tooltip content="Text Orientation">
                    <button
                      type="button"
                      aria-label="Text Orientation"
                      className={cn(
                        'h-7 px-1.5 inline-flex items-center gap-0.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0',
                        currentStyle.textRotation || currentStyle.verticalText
                          ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                          : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                      )}
                    >
                      <Compass size={14} />
                      <ChevronDown size={10} className="opacity-60" />
                    </button>
                  </Tooltip>
                }
              >
                <div className="flex flex-col py-1">
                  {[
                    { label: 'Angle Counterclockwise (45°)', rot: 45, vert: false },
                    { label: 'Angle Clockwise (-45°)', rot: -45, vert: false },
                    { label: 'Rotate Text Up (90°)', rot: 90, vert: false },
                    { label: 'Rotate Text Down (-90°)', rot: -90, vert: false },
                    { label: 'Vertical Stack', rot: 0, vert: true },
                    { label: 'Reset Orientation (0°)', rot: 0, vert: false },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => {
                        onApplyStyle?.({ textRotation: opt.rot, verticalText: opt.vert });
                        setIsOrientationOpen(false);
                      }}
                      className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 text-left rounded transition-colors"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </SmartDropdown>

              <ToolIconBtn onClick={() => onToggleStyle('wrapText')} active={!!currentStyle.wrapText} title="Wrap Text">
                <WrapText size={14} />
              </ToolIconBtn>
              <MergeCenter onMerge={onMerge} />

              <StripDivider />

              <ToolIconBtn onClick={() => onToggleStyle('format', 'currency')} active={currentStyle.format === 'currency'} title="Currency Format">
                <DollarSign size={14} />
              </ToolIconBtn>
              <ToolIconBtn onClick={() => onToggleStyle('format', 'percent')} active={currentStyle.format === 'percent'} title="Percent Format">
                <Percent size={14} />
              </ToolIconBtn>
              <ToolIconBtn onClick={() => onToggleStyle('format', 'comma')} active={currentStyle.format === 'comma'} title="Comma Format (1,000)">
                <span className="font-mono font-bold text-xs leading-none">,</span>
              </ToolIconBtn>
              <ToolIconBtn
                onClick={() => onToggleStyle('decimalPlaces', Math.min(6, currentDecimals + 1))}
                title="Increase Decimal Places"
                ariaLabel=".0+ Increase Decimal Places"
              >
                <span className="font-mono text-[11px] font-semibold">.0+</span>
              </ToolIconBtn>
              <ToolIconBtn
                onClick={() => onToggleStyle('decimalPlaces', Math.max(0, currentDecimals - 1))}
                title="Decrease Decimal Places"
                ariaLabel=".0- Decrease Decimal Places"
              >
                <span className="font-mono text-[11px] font-semibold">.0-</span>
              </ToolIconBtn>
              <NumberFormatSelector
                currentStyle={currentStyle}
                onToggleStyle={onToggleStyle}
                onOpenFormatDialog={() => onOpenFormatDialog?.('Number')}
              />

              <StripDivider />

              <CellStyles onApplyStyle={onApplyStyle} onMergeStyles={onMergeStyles} />
              <ConditionalFormatting
                compact
                onApplyCFRule={onApplyCFRule}
                onClearRules={onClearRules}
                onManageCFRules={onManageCFRules}
              />
              <FormatAsTable compact onFormatAsTable={onFormatAsTable} />
              <ToolIconBtn
                onClick={() => onOpenFormatDialog?.('Number')}
                title="Format Cells Dialog (Ctrl+1)"
                ariaLabel="Open Format Cells Dialog"
              >
                <SlidersHorizontal size={14} />
                <span>Format Cells</span>
              </ToolIconBtn>
            </>
          )}

          {mode === 'Insert' && (
            <>
              <ToolIconBtn onClick={onInsertTable} title="Format Selection as Table">
                <Table2 size={14} className="text-blue-600" />
                <span>Table</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onOpenPivotBuilder} title="Create Cross-Tab Pivot Summary">
                <Layers size={14} className="text-emerald-600" />
                <span>Pivot Summary</span>
              </ToolIconBtn>
              <FormatAsTable compact onFormatAsTable={onFormatAsTable} />

              <StripDivider />

              <ToolIconBtn onClick={() => onInsertChart?.('column')} title="Insert Column Chart">
                <BarChart3 size={14} className="text-blue-600" />
                <span>Column</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={() => onInsertChart?.('bar')} title="Insert Bar Chart">
                <BarChartHorizontal size={14} className="text-sky-600" />
                <span>Bar</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={() => onInsertChart?.('line')} title="Insert Line Chart">
                <LineChart size={14} className="text-indigo-600" />
                <span>Line</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={() => onInsertChart?.('area')} title="Insert Area Chart">
                <AreaChart size={14} className="text-cyan-600" />
                <span>Area</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={() => onInsertChart?.('pie')} title="Insert Pie Chart">
                <PieChart size={14} className="text-violet-600" />
                <span>Pie</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={() => onInsertChart?.('scatter')} title="Insert Scatter Chart">
                <ScatterChart size={14} className="text-rose-500" />
                <span>Scatter</span>
              </ToolIconBtn>

              <StripDivider />

              <SmartDropdown
                open={isSparklineOpen}
                onToggle={() => setIsSparklineOpen(!isSparklineOpen)}
                contentWidth="w-48"
                triggerClassName="h-auto"
                trigger={
                  <button
                    type="button"
                    aria-label="Insert Sparkline"
                    className={cn(
                      'h-7 px-2 inline-flex items-center gap-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0',
                      isSparklineOpen
                        ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                        : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                    )}
                  >
                    <Activity size={14} className="text-blue-600" />
                    <span>Sparkline</span>
                    <ChevronDown size={11} className="opacity-60" />
                  </button>
                }
              >
                <div className="flex flex-col py-1">
                  <button
                    type="button"
                    onClick={() => {
                      onInsertSparkline?.('line');
                      setIsSparklineOpen(false);
                    }}
                    className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 text-left rounded"
                  >
                    Line Sparkline
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onInsertSparkline?.('column');
                      setIsSparklineOpen(false);
                    }}
                    className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 text-left rounded"
                  >
                    Column Sparkline
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onInsertSparkline?.('winloss');
                      setIsSparklineOpen(false);
                    }}
                    className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 text-left rounded"
                  >
                    Win / Loss Sparkline
                  </button>
                </div>
              </SmartDropdown>

              <StripDivider />

              <ToolIconBtn onClick={onInsertCheckbox} title="Insert Interactive Checkbox">
                <CheckSquare size={14} className="text-blue-600" />
                <span>Checkbox</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onInsertLink} title="Insert Hyperlink">
                <Link2 size={14} />
                <span>Link</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onInsertComment} title="Insert Cell Note">
                <MessageSquare size={14} />
                <span>Note</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onDeleteComment} title="Delete Note from Active Cell">
                <Trash2 size={14} className="text-slate-400" />
                <span>Del Note</span>
              </ToolIconBtn>
            </>
          )}

          {mode === 'Formulas' && (
            <>
              <ToolIconBtn onClick={onOpenFunctionBrowser} title="Insert Function (fx)">
                <FunctionSquare size={14} className="text-blue-600" />
                <span>Insert Function</span>
              </ToolIconBtn>

              <SmartDropdown
                open={isAutoSumOpen}
                onToggle={() => setIsAutoSumOpen(!isAutoSumOpen)}
                contentWidth="w-40"
                triggerClassName="h-auto"
                trigger={
                  <button
                    type="button"
                    aria-label="AutoSum Functions"
                    className="h-7 px-2 inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-200/70 transition-colors"
                  >
                    <Sigma size={14} className="text-blue-600" />
                    <span>AutoSum</span>
                    <ChevronDown size={11} />
                  </button>
                }
              >
                <div className="flex flex-col py-1">
                  {(['SUM', 'AVERAGE', 'COUNT', 'MAX', 'MIN'] as const).map((fn) => (
                    <button
                      key={fn}
                      type="button"
                      onClick={() => {
                        onAutoSum?.(fn);
                        setIsAutoSumOpen(false);
                      }}
                      className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 text-left rounded transition-colors"
                    >
                      {fn}
                    </button>
                  ))}
                </div>
              </SmartDropdown>

              <StripDivider />

              <ToolIconBtn onClick={onOpenNameManager} title="Open Name Manager (Ctrl+F3)">
                <Tag size={14} className="text-blue-600" />
                <span>Name Manager</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onDefineName} title="Define Name for Selection or LAMBDA">
                <Plus size={14} className="text-blue-600" />
                <span>Define Name</span>
              </ToolIconBtn>

              <StripDivider />

              <ToolIconBtn onClick={onTracePrecedents} title="Highlight Cells Referenced by Active Formula">
                <GitBranch size={14} className="text-blue-600" />
                <span>Trace Precedents</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onTraceDependents} title="Highlight Formulas Referencing Active Cell">
                <GitMerge size={14} className="text-emerald-600" />
                <span>Trace Dependents</span>
              </ToolIconBtn>
              <ToolIconBtn
                onClick={onRemoveAuditArrows}
                disabled={!hasAuditHighlight}
                title="Clear Precedent & Dependent Highlights"
              >
                <Ban size={14} className="text-rose-500" />
                <span>Remove Arrows</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onErrorChecking} title="Jump to Next Formula Error on Sheet">
                <AlertCircle size={14} className="text-amber-600" />
                <span>Error Checking</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onEvaluateFormula} title="Step Through Active Formula Evaluation">
                <Calculator size={14} className="text-indigo-600" />
                <span>Evaluate Formula</span>
              </ToolIconBtn>
              <ToolIconBtn
                onClick={onToggleWatchWindow}
                active={isWatchWindowOpen}
                title="Monitor Formula Cells Across Worksheets (Watch Window)"
              >
                <Eye size={14} className="text-teal-600" />
                <span>Watch Window</span>
                {watchCount > 0 && (
                  <span className="px-1 rounded text-[10px] font-mono bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)]">
                    {watchCount}
                  </span>
                )}
              </ToolIconBtn>

              <StripDivider />

              <ToolIconBtn onClick={onToggleShowFormulas} active={showFormulas} title="Toggle Formulas View (Ctrl+`)">
                <Eye size={14} />
                <span>Show Formulas</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onRecalculateWorkbook} title="Recalculate Workbook Formulas (F9)">
                <RefreshCw size={14} className="text-blue-600" />
                <span>Calculate Now</span>
              </ToolIconBtn>
            </>
          )}

          {mode === 'Data' && (
            <>
              <ToolIconBtn onClick={() => onSort?.('asc')} title="Sort A to Z">
                <ArrowDownAZ size={14} className="text-blue-600" />
                <span>Sort A–Z</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={() => onSort?.('desc')} title="Sort Z to A">
                <ArrowUpZA size={14} className="text-blue-600" />
                <span>Sort Z–A</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onToggleFilter} title="Toggle Filter Dropdowns">
                <Filter size={14} />
                <span>Filter</span>
              </ToolIconBtn>

              <StripDivider />

              <SmartDropdown
                open={isAutoSumOpen}
                onToggle={() => setIsAutoSumOpen(!isAutoSumOpen)}
                contentWidth="w-40"
                triggerClassName="h-auto"
                trigger={
                  <button
                    type="button"
                    aria-label="AutoSum Functions"
                    className="h-7 px-2 inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-200/70 transition-colors"
                  >
                    <Sigma size={14} className="text-blue-600" />
                    <span>AutoSum</span>
                    <ChevronDown size={11} />
                  </button>
                }
              >
                <div className="flex flex-col py-1">
                  {(['SUM', 'AVERAGE', 'COUNT', 'MAX', 'MIN'] as const).map((fn) => (
                    <button
                      key={fn}
                      type="button"
                      onClick={() => {
                        onAutoSum?.(fn);
                        setIsAutoSumOpen(false);
                      }}
                      className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 text-left rounded transition-colors"
                    >
                      {fn}
                    </button>
                  ))}
                </div>
              </SmartDropdown>

              <SmartDropdown
                open={isFillOpen}
                onToggle={() => setIsFillOpen(!isFillOpen)}
                contentWidth="w-44"
                triggerClassName="h-auto"
                trigger={
                  <button
                    type="button"
                    aria-label="Fill Cells"
                    className="h-7 px-2 inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-200/70 transition-colors"
                  >
                    <ArrowDown size={14} className="text-blue-600" />
                    <span>Fill</span>
                    <ChevronDown size={11} />
                  </button>
                }
              >
                <div className="flex flex-col py-1">
                  {[
                    { dir: 'down' as const, label: 'Fill Down', shortcut: 'Ctrl+D', icon: <ArrowDown size={13} className="text-blue-600" /> },
                    { dir: 'right' as const, label: 'Fill Right', shortcut: 'Ctrl+R', icon: <ArrowRight size={13} className="text-blue-600" /> },
                    { dir: 'up' as const, label: 'Fill Up', shortcut: '', icon: <ArrowUp size={13} className="text-slate-500" /> },
                    { dir: 'left' as const, label: 'Fill Left', shortcut: '', icon: <ArrowLeft size={13} className="text-slate-500" /> },
                  ].map((item) => (
                    <button
                      key={item.dir}
                      type="button"
                      onClick={() => {
                        onFillDirection?.(item.dir);
                        setIsFillOpen(false);
                      }}
                      className="flex items-center gap-2.5 px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded transition-colors text-left"
                    >
                      {item.icon}
                      <span className="flex-1">{item.label}</span>
                      {item.shortcut && <span className="text-[10px] font-mono text-slate-400">{item.shortcut}</span>}
                    </button>
                  ))}
                </div>
              </SmartDropdown>

              <StripDivider />

              <ToolIconBtn onClick={onFlashFill} title="Flash Fill Column from Adjacent Pattern (Ctrl+E)">
                <Zap size={14} className="text-violet-600" />
                <span>Flash Fill</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onOpenGoalSeek} title="Goal Seek (What-If Analysis)">
                <Target size={14} className="text-emerald-600" />
                <span>Goal Seek</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onOpenScenarios} title="Scenario Snapshots (Compare What-If Cases)">
                <Layers size={14} className="text-indigo-600" />
                <span>Scenarios</span>
                {scenariosCount > 0 && (
                  <span className="px-1 rounded text-[10px] font-mono bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)]">
                    {scenariosCount}
                  </span>
                )}
              </ToolIconBtn>
              <ToolIconBtn onClick={onRemoveDuplicates} title="Remove Duplicate Rows in Selection">
                <CopyMinus size={14} className="text-blue-600" />
                <span>Deduplicate</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onTextToColumns} title="Split Text Across Columns">
                <SplitSquareHorizontal size={14} />
                <span>Text to Cols</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onOpenSubtotalDialog} title="Insert Grouped Subtotals (=SUBTOTAL)">
                <Calculator size={14} className="text-indigo-600" />
                <span>Subtotals</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onDataValidation} title="Data Validation Rules">
                <ShieldCheck size={14} />
                <span>Validation</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onInsertTable} title="Format Range as Table">
                <Table2 size={14} className="text-blue-600" />
                <span>Create Table</span>
              </ToolIconBtn>

              <StripDivider />

              <SmartDropdown
                open={isFindMenuOpen}
                onToggle={() => setIsFindMenuOpen(!isFindMenuOpen)}
                contentWidth="w-52"
                triggerClassName="h-auto"
                trigger={
                  <button
                    type="button"
                    aria-label="Find and Select Special"
                    className="h-7 px-2 inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-200/70 transition-colors"
                  >
                    <Search size={14} className="text-blue-600" />
                    <span>Find & Select</span>
                    <ChevronDown size={11} />
                  </button>
                }
              >
                <div className="flex flex-col py-1">
                  <button
                    type="button"
                    onClick={() => { onFindReplace?.('find'); setIsFindMenuOpen(false); }}
                    className="flex items-center justify-between px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left"
                  >
                    <span>Find...</span>
                    <span className="text-[10px] font-mono text-slate-400">Ctrl+F</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { onFindReplace?.('replace'); setIsFindMenuOpen(false); }}
                    className="flex items-center justify-between px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left"
                  >
                    <span>Replace...</span>
                    <span className="text-[10px] font-mono text-slate-400">Ctrl+H</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { onFindReplace?.('goto'); setIsFindMenuOpen(false); }}
                    className="flex items-center justify-between px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left"
                  >
                    <span>Go To Cell...</span>
                    <span className="text-[10px] font-mono text-slate-400">Ctrl+G</span>
                  </button>
                  <div className="h-[1px] bg-slate-100 my-1 mx-2" />
                  <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Select Special</div>
                  {(
                    [
                      ['formulas', 'Formula Cells'],
                      ['errors', 'Formula Errors'],
                      ['comments', 'Cells with Notes'],
                      ['conditional', 'Styled Cells'],
                      ['constants', 'Constant Values'],
                      ['validation', 'Validated Cells'],
                      ['blanks', 'Blank Cells'],
                    ] as const
                  ).map(([type, label]) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => {
                        onSelectSpecial?.(type);
                        setIsFindMenuOpen(false);
                      }}
                      className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </SmartDropdown>

              <ToolIconBtn onClick={onImportCSV} title="Import CSV or XLSX">
                <Upload size={14} />
                <span>Import</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onExportCSV} title="Export Active Sheet as CSV">
                <Download size={14} />
                <span>Export CSV</span>
              </ToolIconBtn>
            </>
          )}

          {mode === 'Sheet' && (
            <>
              <ToolIconBtn onClick={onInsertCells} title="Insert Cells (Shift Down)">
                <Plus size={14} className="text-blue-600" />
                <span>Insert Cells</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onInsertRow} title="Insert Row Above">
                <Plus size={14} className="text-blue-600" />
                <span>Insert Row</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onInsertColumn} title="Insert Column Left">
                <Plus size={14} className="text-blue-600" />
                <span>Insert Col</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onInsertSheet} title="Add New Sheet">
                <FilePlus size={14} className="text-blue-600" />
                <span>New Sheet</span>
              </ToolIconBtn>

              <StripDivider />

              <ToolIconBtn onClick={onDeleteCells} title="Delete Selected Cells">
                <Trash2 size={14} className="text-rose-600" />
                <span>Del Cells</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onDeleteRow} title="Delete Active Row">
                <Trash2 size={14} className="text-rose-600" />
                <span>Del Row</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onDeleteColumn} title="Delete Active Column">
                <Trash2 size={14} className="text-rose-600" />
                <span>Del Col</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onDeleteSheet} title="Delete Active Sheet">
                <Trash2 size={14} className="text-rose-600" />
                <span>Del Sheet</span>
              </ToolIconBtn>

              <StripDivider />

              <SmartDropdown
                open={isSizeMenuOpen}
                onToggle={() => setIsSizeMenuOpen(!isSizeMenuOpen)}
                contentWidth="w-52"
                triggerClassName="h-auto"
                trigger={
                  <button
                    type="button"
                    aria-label="Size Visibility and Sheet Organize"
                    className="h-7 px-2 inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-200/70 transition-colors"
                  >
                    <Columns3 size={14} className="text-blue-600" />
                    <span>Size & Visibility</span>
                    <ChevronDown size={11} />
                  </button>
                }
              >
                <div className="flex flex-col py-1">
                  <button type="button" onClick={() => { onFormatRowHeight?.(); setIsSizeMenuOpen(false); }} className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left">
                    Set Row Height...
                  </button>
                  <button type="button" onClick={() => { onAutoFitRowHeight?.(); setIsSizeMenuOpen(false); }} className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left">
                    AutoFit Row Height
                  </button>
                  <button type="button" onClick={() => { onFormatColWidth?.(); setIsSizeMenuOpen(false); }} className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left">
                    Set Column Width...
                  </button>
                  <button type="button" onClick={() => { onAutoFitColWidth?.(); setIsSizeMenuOpen(false); }} className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left">
                    AutoFit Column Width
                  </button>
                  <div className="h-[1px] bg-slate-100 my-1 mx-2" />
                  <button type="button" onClick={() => { onHideRow?.(); setIsSizeMenuOpen(false); }} className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left">
                    Hide Selected Row
                  </button>
                  <button type="button" onClick={() => { onHideCol?.(); setIsSizeMenuOpen(false); }} className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left">
                    Hide Selected Column
                  </button>
                  <button type="button" onClick={() => { onUnhideRow?.(); onUnhideCol?.(); setIsSizeMenuOpen(false); }} className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left">
                    Unhide All Rows & Columns
                  </button>
                  <div className="h-[1px] bg-slate-100 my-1 mx-2" />
                  <button type="button" onClick={() => { onRenameSheet?.(); setIsSizeMenuOpen(false); }} className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left">
                    Rename Sheet
                  </button>
                  <button type="button" onClick={() => { onMoveCopySheet?.(); setIsSizeMenuOpen(false); }} className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left">
                    Duplicate Sheet
                  </button>
                </div>
              </SmartDropdown>

              <ToolIconBtn onClick={onAutoFitColWidth} title="AutoFit Column Width">
                <Columns3 size={14} />
                <span>Fit Col</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onAutoFitRowHeight} title="AutoFit Row Height">
                <Rows3 size={14} />
                <span>Fit Row</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={() => { onUnhideRow?.(); onUnhideCol?.(); }} title="Unhide Rows & Columns">
                <Eye size={14} />
                <span>Unhide</span>
              </ToolIconBtn>

              <StripDivider />

              <ToolIconBtn
                onClick={onProtectSheet}
                active={isSheetProtected}
                title={isSheetProtected ? 'Unprotect Active Sheet' : 'Protect Active Sheet'}
              >
                {isSheetProtected ? <Lock size={14} className="text-amber-600" /> : <Unlock size={14} />}
                <span>{isSheetProtected ? 'Protected' : 'Protect Sheet'}</span>
              </ToolIconBtn>
              <ToolIconBtn
                onClick={onLockCell}
                active={currentStyle.protection?.locked !== false}
                title="Toggle Locked Flag on Selected Cells"
              >
                <ShieldCheck size={14} className={currentStyle.protection?.locked !== false ? 'text-blue-600' : undefined} />
                <span>{currentStyle.protection?.locked !== false ? 'Locked' : 'Unlocked'}</span>
              </ToolIconBtn>
              <ToolIconBtn
                onClick={() => onOpenFormatDialog?.('Protection')}
                title="Open Format Cells Protection Settings"
              >
                <ShieldAlert size={14} />
                <span>Protection...</span>
              </ToolIconBtn>
              {onProtectWorkbook && (
                <ToolIconBtn
                  onClick={onProtectWorkbook}
                  active={isWorkbookProtected}
                  title={isWorkbookProtected ? 'Unprotect Workbook Structure' : 'Protect Workbook Structure'}
                >
                  <Lock size={14} className={isWorkbookProtected ? 'text-amber-600' : undefined} />
                  <span>{isWorkbookProtected ? 'Workbook Locked' : 'Protect Book'}</span>
                </ToolIconBtn>
              )}

              <StripDivider />

              <SmartDropdown
                open={isClearMenuOpen}
                onToggle={() => setIsClearMenuOpen(!isClearMenuOpen)}
                contentWidth="w-44"
                triggerClassName="h-auto"
                trigger={
                  <button
                    type="button"
                    aria-label="Clear Selection"
                    className="h-7 px-2 inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-200/70 transition-colors"
                  >
                    <Eraser size={14} className="text-rose-500" />
                    <span>Clear</span>
                    <ChevronDown size={11} />
                  </button>
                }
              >
                <div className="flex flex-col py-1">
                  <button type="button" onClick={() => { onClear('contents'); setIsClearMenuOpen(false); }} className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left">
                    Clear Values
                  </button>
                  <button type="button" onClick={() => { onClear('formats'); setIsClearMenuOpen(false); }} className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left">
                    Clear Formatting
                  </button>
                  <button type="button" onClick={() => { onClear('all'); setIsClearMenuOpen(false); }} className="px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 rounded text-left font-medium">
                    Clear All
                  </button>
                </div>
              </SmartDropdown>
            </>
          )}

          {mode === 'View' && (
            <>
              <ToolIconBtn onClick={onToggleGridlines} active={showGridlines} title="Toggle Cell Gridlines">
                <Grid3X3 size={14} />
                <span>Gridlines</span>
              </ToolIconBtn>
              <SmartDropdown
                open={isFreezeMenuOpen}
                onToggle={() => setIsFreezeMenuOpen((prev) => !prev)}
                contentWidth="w-56"
                triggerClassName="h-auto"
                trigger={
                  <button
                    type="button"
                    aria-label="Freeze Panes"
                    className={cn(
                      'h-7 px-2 inline-flex items-center gap-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                      isFreezeActive
                        ? 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)] ring-1 ring-[var(--lt-accent-border)]'
                        : 'text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)] hover:text-[var(--lt-text-primary)]'
                    )}
                  >
                    <Snowflake size={14} className={isFreezeActive ? 'text-blue-600' : undefined} />
                    <span>Freeze Panes</span>
                    <ChevronDown size={11} />
                  </button>
                }
              >
                <div className="flex flex-col py-1">
                  <button
                    type="button"
                    onClick={() => {
                      onFreezeAtActiveCell?.();
                      setIsFreezeMenuOpen(false);
                    }}
                    className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left"
                  >
                    Freeze Panes at Active Cell
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (onSetFreezePanes) onSetFreezePanes(1, 0);
                      else onToggleFreezeHeaderRow?.();
                      setIsFreezeMenuOpen(false);
                    }}
                    className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left"
                  >
                    Freeze Top Row
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSetFreezePanes?.(0, 1);
                      setIsFreezeMenuOpen(false);
                    }}
                    className="px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded text-left"
                  >
                    Freeze First Column
                  </button>
                  <div className="h-[1px] bg-slate-100 my-1 mx-2" />
                  <button
                    type="button"
                    onClick={() => {
                      onSetFreezePanes?.(0, 0);
                      setIsFreezeMenuOpen(false);
                    }}
                    className="px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 rounded text-left font-medium"
                  >
                    Unfreeze Panes
                  </button>
                </div>
              </SmartDropdown>
              <ToolIconBtn onClick={onToggleShowFormulas} active={showFormulas} title="Show Raw Formulas Instead of Results (Ctrl+`)">
                <FunctionSquare size={14} className={showFormulas ? 'text-blue-600' : undefined} />
                <span>Show Formulas</span>
              </ToolIconBtn>

              <StripDivider />

              <ToolIconBtn
                onClick={() => onZoomChange?.(stepZoom(zoom, -ZOOM_STEP_PCT))}
                disabled={formatZoomPercent(zoom) <= ZOOM_MIN_PCT}
                title="Zoom Out"
              >
                <ZoomOut size={14} />
              </ToolIconBtn>
              <span className="text-xs font-mono font-semibold text-slate-700 tabular-nums px-1.5 min-w-[3.2rem] text-center">
                {formatZoomPercent(zoom)}%
              </span>
              <ToolIconBtn
                onClick={() => onZoomChange?.(stepZoom(zoom, ZOOM_STEP_PCT))}
                disabled={formatZoomPercent(zoom) >= ZOOM_MAX_PCT}
                title="Zoom In"
              >
                <ZoomIn size={14} />
              </ToolIconBtn>
              <ToolIconBtn onClick={() => onZoomChange?.(1)} active={formatZoomPercent(zoom) === 100} title="Reset Zoom to 100%">
                <Maximize2 size={13} />
                <span>100%</span>
              </ToolIconBtn>

              <StripDivider />

              <ToolIconBtn onClick={onResetSize} title="Reset Active Cell Width & Height">
                <RotateCcw size={14} />
                <span>Reset Size</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onToggleHistory} title="Open Version History">
                <History size={14} />
                <span>History</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onOpenShortcuts} title="Keyboard Shortcuts (Ctrl+/)">
                <Keyboard size={14} />
                <span>Shortcuts</span>
              </ToolIconBtn>
            </>
          )}

          {mode === 'File' && (
            <>
              <ToolIconBtn onClick={onNewWorkbook} title="Create New Blank Workbook">
                <FilePlus size={14} className="text-blue-600" />
                <span>New Blank</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onSave} title="Save Snapshot Now">
                <Save size={14} className="text-blue-600" />
                <span>Save Now</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onToggleAutoSave} active={!!isAutoSave} title="Toggle Local Auto-Save">
                <RefreshCw size={14} />
                <span>Auto-Save: {isAutoSave ? 'On' : 'Off'}</span>
              </ToolIconBtn>

              <StripDivider />

              <ToolIconBtn onClick={onImportCSV} title="Import CSV or Spreadsheet (.xlsx/.csv)">
                <Upload size={14} />
                <span>Import File</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onExport} title="Export Workbook (.xlsx)">
                <FileSpreadsheet size={14} className="text-blue-600" />
                <span>Export XLSX</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onExportCSV} title="Export Sheet (.csv)">
                <Download size={14} />
                <span>Export CSV</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={() => window.print()} title="Print Active Sheet">
                <Printer size={14} />
                <span>Print</span>
              </ToolIconBtn>
            </>
          )}

          {mode === 'Table' && activeTable && (
            <>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[11px] font-semibold text-slate-500">Table:</span>
                <input
                  type="text"
                  value={activeTable.name}
                  onChange={(e) => onTableOptionChange?.(activeTable.id, 'name', e.target.value)}
                  className="h-7 w-28 px-2 text-xs font-medium bg-white border border-slate-300 rounded-md focus:border-blue-600 outline-none"
                />
              </div>

              <StripDivider />

              {(
                [
                  ['headerRow', 'Header'],
                  ['totalRow', 'Total Row'],
                  ['bandedRows', 'Banded Rows'],
                  ['firstColumn', 'First Col'],
                  ['lastColumn', 'Last Col'],
                  ['filterButton', 'Filter Btns'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-slate-200/70 text-xs text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(activeTable[key])}
                    onChange={(e) => onTableOptionChange?.(activeTable.id, key, e.target.checked)}
                    className="accent-blue-600 rounded"
                  />
                  <span>{label}</span>
                </label>
              ))}

              <StripDivider />

              <SmartDropdown
                open={isTableGalleryOpen}
                onToggle={() => setIsTableGalleryOpen(!isTableGalleryOpen)}
                contentWidth="w-[420px]"
                triggerClassName="h-auto"
                trigger={
                  <button
                    type="button"
                    className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md bg-white border border-slate-300 text-xs font-medium text-slate-700 hover:border-blue-400"
                  >
                    <span
                      className="w-3 h-3 rounded-xs border border-slate-300"
                      style={{ backgroundColor: activeTable.style.headerBg }}
                    />
                    <span>{TABLE_STYLES.find((s) => s.name === activeTable.style.name)?.name || 'Table Style'}</span>
                    <ChevronDown size={11} />
                  </button>
                }
              >
                <Suspense fallback={<DropdownGridSkeleton />}>
                  <TableStylesGallery
                    onSelect={(style) => {
                      onTableOptionChange?.(activeTable.id, 'style', style);
                      setIsTableGalleryOpen(false);
                    }}
                  />
                </Suspense>
              </SmartDropdown>

              <ToolIconBtn onClick={onOpenPivotBuilder} title="Summarize Table with Cross-Tab Pivot">
                <Layers size={14} className="text-emerald-600" />
                <span>Pivot Summary</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={onRemoveDuplicates} title="Remove Duplicate Rows">
                <CopyMinus size={14} className="text-blue-600" />
                <span>Deduplicate</span>
              </ToolIconBtn>
              <ToolIconBtn onClick={() => onConvertToRange?.(activeTable.id)} title="Convert Table back to Regular Cells">
                <span>Convert to Range</span>
              </ToolIconBtn>
            </>
          )}
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};

export default memo(Toolbar);
