import React, { useState } from 'react';
import { createPortal } from 'react-dom';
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
  LineChart,
  PieChart,
  Activity,
  ArrowDown,
  ArrowRight,
  Snowflake,
  FunctionSquare,
  CopyMinus,
} from 'lucide-react';
import { CellStyle, Sheet, SheetChartType, SparklineType } from '../types';
import { cn } from '../utils';

export type MobileDrawerTab = 'format' | 'data' | 'layout' | 'sheets';

interface MobileToolsDrawerProps {
  isOpen: boolean;
  initialTab?: MobileDrawerTab;
  onClose: () => void;
  activeCell: string | null;
  currentStyle: CellStyle;
  sheets: Sheet[];
  activeSheetId: string;
  zoom: number;
  showGridlines: boolean;
  showFormulas?: boolean;
  freezeHeaderRow?: boolean;
  onToggleStyle: (key: keyof CellStyle, val?: any) => void;
  onOpenFormatDialog: (tab?: string) => void;
  onClear: (type?: 'all' | 'formats' | 'contents') => void;
  onCopy?: () => void;
  onCut?: () => void;
  onPaste?: () => void;
  onFillDirection?: (dir: 'down' | 'right' | 'up' | 'left') => void;
  onApplyCFRule?: (ruleType: string) => void;
  onSort: (dir: 'asc' | 'desc') => void;
  onToggleFilter: () => void;
  onAutoSum: (fn?: string) => void;
  onRemoveDuplicates?: () => void;
  onDataValidation: () => void;
  onInsertComment: () => void;
  onInsertCheckbox: () => void;
  onInsertChart?: (type: SheetChartType) => void;
  onInsertSparkline?: (type: SparklineType) => void;
  onToggleAI: () => void;
  onFindReplace: (mode: 'find' | 'replace' | 'goto') => void;
  onInsertRow: () => void;
  onInsertColumn: () => void;
  onDeleteRow: () => void;
  onDeleteColumn: () => void;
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
  onImportCSV: () => void;
  onExport: () => void;
  onExportCSV?: () => void;
  onSave: () => void;
  onToggleHistory: () => void;
  onOpenShortcuts: () => void;
  onZoomChange: (z: number) => void;
  onToggleGridlines: () => void;
  onToggleShowFormulas?: () => void;
  onToggleFreezeHeaderRow?: () => void;
}

const SWATCHES = ['transparent', '#ffffff', '#eff6ff', '#ecfdf5', '#fef3c7', '#fee2e2', '#0f172a', '#2563eb'];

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
      'min-h-[46px] px-2 rounded-xl border text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98]',
      active
        ? 'bg-blue-50 border-blue-300 text-blue-700 font-semibold'
        : tone === 'primary'
        ? 'bg-blue-600 border-blue-600 text-white font-semibold'
        : tone === 'danger'
        ? 'bg-rose-50 border-rose-200 text-rose-700'
        : 'bg-white border-slate-200 text-slate-700 active:bg-slate-100'
    )}
  >
    <span className="shrink-0">{icon}</span>
    <span className="truncate">{label}</span>
  </button>
);

export const MobileToolsDrawer: React.FC<MobileToolsDrawerProps> = ({
  isOpen,
  initialTab = 'format',
  onClose,
  activeCell,
  currentStyle,
  sheets,
  activeSheetId,
  zoom,
  showGridlines,
  showFormulas = false,
  freezeHeaderRow = false,
  onToggleStyle,
  onOpenFormatDialog,
  onClear,
  onCopy,
  onCut,
  onPaste,
  onFillDirection,
  onApplyCFRule,
  onSort,
  onToggleFilter,
  onAutoSum,
  onRemoveDuplicates,
  onDataValidation,
  onInsertComment,
  onInsertCheckbox,
  onInsertChart,
  onInsertSparkline,
  onToggleAI,
  onFindReplace,
  onInsertRow,
  onInsertColumn,
  onDeleteRow,
  onDeleteColumn,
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
  onImportCSV,
  onExport,
  onExportCSV,
  onSave,
  onToggleHistory,
  onOpenShortcuts,
  onZoomChange,
  onToggleGridlines,
  onToggleShowFormulas,
  onToggleFreezeHeaderRow,
}) => {
  const [tab, setTab] = useState<MobileDrawerTab>(initialTab);

  React.useEffect(() => {
    if (isOpen) setTab(initialTab);
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9400] flex flex-col justify-end bg-slate-900/40 backdrop-blur-[2px] md:hidden"
      onClick={onClose}
    >
      <div
        className="bg-slate-50 rounded-t-2xl border-t border-slate-200 shadow-2xl max-h-[82dvh] flex flex-col overflow-hidden pb-safe animate-in slide-in-from-bottom duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Handle & Tabs */}
        <div className="bg-white border-b border-slate-200 px-3 pt-2.5 pb-2 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-display font-bold text-slate-900">Workspace Tools</span>
              {activeCell && (
                <span className="text-[11px] font-mono font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                  {activeCell}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              aria-label="Close tools"
            >
              <X size={20} />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-xl">
            {(
              [
                { id: 'format', label: 'Format' },
                { id: 'data', label: 'Data' },
                { id: 'layout', label: 'Rows/Cols' },
                { id: 'sheets', label: 'Sheets' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'min-h-[38px] rounded-lg text-xs font-semibold transition-all',
                  tab === item.id ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {tab === 'format' && (
            <>
              <div className="grid grid-cols-3 gap-2">
                <ActionBtn icon={<Scissors size={15} />} label="Cut" onClick={() => { onCut?.(); onClose(); }} />
                <ActionBtn icon={<Copy size={15} />} label="Copy" onClick={() => { onCopy?.(); onClose(); }} />
                <ActionBtn icon={<Clipboard size={15} />} label="Paste" onClick={() => { onPaste?.(); onClose(); }} />
              </div>

              <div className="grid grid-cols-4 gap-2">
                <ActionBtn icon={<Bold size={16} />} label="Bold" active={!!currentStyle.bold} onClick={() => onToggleStyle('bold', !currentStyle.bold)} />
                <ActionBtn icon={<Italic size={16} />} label="Italic" active={!!currentStyle.italic} onClick={() => onToggleStyle('italic', !currentStyle.italic)} />
                <ActionBtn icon={<Underline size={16} />} label="Under" active={!!currentStyle.underline} onClick={() => onToggleStyle('underline', !currentStyle.underline)} />
                <ActionBtn icon={<WrapText size={16} />} label="Wrap" active={!!currentStyle.wrapText} onClick={() => onToggleStyle('wrapText', !currentStyle.wrapText)} />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <ActionBtn icon={<AlignLeft size={16} />} label="Left" active={currentStyle.align === 'left'} onClick={() => onToggleStyle('align', 'left')} />
                <ActionBtn icon={<AlignCenter size={16} />} label="Center" active={currentStyle.align === 'center'} onClick={() => onToggleStyle('align', 'center')} />
                <ActionBtn icon={<AlignRight size={16} />} label="Right" active={currentStyle.align === 'right'} onClick={() => onToggleStyle('align', 'right')} />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <ActionBtn icon={<AlignVerticalJustifyStart size={15} />} label="Top" active={currentStyle.verticalAlign === 'top'} onClick={() => onToggleStyle('verticalAlign', 'top')} />
                <ActionBtn icon={<AlignVerticalJustifyCenter size={15} />} label="Middle" active={currentStyle.verticalAlign === 'middle'} onClick={() => onToggleStyle('verticalAlign', 'middle')} />
                <ActionBtn icon={<AlignVerticalJustifyEnd size={15} />} label="Bottom" active={currentStyle.verticalAlign === 'bottom'} onClick={() => onToggleStyle('verticalAlign', 'bottom')} />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <ActionBtn icon={<DollarSign size={16} />} label="Currency" active={currentStyle.format === 'currency'} onClick={() => onToggleStyle('format', 'currency')} />
                <ActionBtn icon={<Percent size={16} />} label="Percent" active={currentStyle.format === 'percent'} onClick={() => onToggleStyle('format', 'percent')} />
                <ActionBtn icon={<SlidersHorizontal size={16} />} label="All Styles" onClick={() => { onClose(); onOpenFormatDialog('Number'); }} />
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
                <div className="text-[11px] font-semibold text-slate-500">Quick Conditional Highlight</div>
                <div className="grid grid-cols-3 gap-2">
                  <button type="button" onClick={() => { onApplyCFRule?.('greaterThan'); onClose(); }} className="min-h-[38px] rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs font-semibold">Alert Red</button>
                  <button type="button" onClick={() => { onApplyCFRule?.('lessThan'); onClose(); }} className="min-h-[38px] rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">Success Green</button>
                  <button type="button" onClick={() => { onApplyCFRule?.('databar'); onClose(); }} className="min-h-[38px] rounded-lg bg-blue-50 text-blue-800 border border-blue-200 text-xs font-semibold">Cobalt Tint</button>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
                <div className="text-[11px] font-semibold text-slate-500">Cell Fill Color</div>
                <div className="grid grid-cols-8 gap-2">
                  {SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onToggleStyle('bg', c === 'transparent' ? undefined : c)}
                      className={cn(
                        'h-9 rounded-lg border relative overflow-hidden',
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

              <div className="grid grid-cols-3 gap-2">
                <ActionBtn icon={<Trash2 size={14} />} label="Values" onClick={() => onClear('contents')} />
                <ActionBtn icon={<Trash2 size={14} />} label="Format" onClick={() => onClear('formats')} />
                <ActionBtn icon={<Trash2 size={14} />} label="Clear All" tone="danger" onClick={() => onClear('all')} />
              </div>
            </>
          )}

          {tab === 'data' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <ActionBtn icon={<Sparkles size={16} />} label="Lattice AI Studio" tone="primary" onClick={() => { onClose(); onToggleAI(); }} />
                <ActionBtn icon={<Search size={16} />} label="Find & Replace" onClick={() => { onClose(); onFindReplace('find'); }} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <ActionBtn icon={<ArrowDownAZ size={16} />} label="Sort A → Z" onClick={() => { onSort('asc'); onClose(); }} />
                <ActionBtn icon={<ArrowUpAZ size={16} />} label="Sort Z → A" onClick={() => { onSort('desc'); onClose(); }} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <ActionBtn icon={<Filter size={16} />} label="Toggle Filter" onClick={() => { onToggleFilter(); onClose(); }} />
                <ActionBtn icon={<span className="font-bold text-sm">Σ</span>} label="AutoSum" onClick={() => { onAutoSum('SUM'); onClose(); }} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <ActionBtn icon={<ArrowDown size={15} />} label="Fill Down" onClick={() => { onFillDirection?.('down'); onClose(); }} />
                <ActionBtn icon={<ArrowRight size={15} />} label="Fill Right" onClick={() => { onFillDirection?.('right'); onClose(); }} />
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
                <div className="text-[11px] font-semibold text-slate-500">Insert Charts & Sparklines</div>
                <div className="grid grid-cols-2 gap-2">
                  <ActionBtn icon={<BarChart3 size={15} className="text-blue-600" />} label="Column Chart" onClick={() => { onInsertChart?.('column'); onClose(); }} />
                  <ActionBtn icon={<LineChart size={15} className="text-indigo-600" />} label="Line Chart" onClick={() => { onInsertChart?.('line'); onClose(); }} />
                  <ActionBtn icon={<PieChart size={15} className="text-violet-600" />} label="Pie Chart" onClick={() => { onInsertChart?.('pie'); onClose(); }} />
                  <ActionBtn icon={<Activity size={15} className="text-sky-600" />} label="Sparkline" onClick={() => { onInsertSparkline?.('line'); onClose(); }} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <ActionBtn icon={<CopyMinus size={15} />} label="Deduplicate" onClick={() => { onRemoveDuplicates?.(); onClose(); }} />
                <ActionBtn icon={<SlidersHorizontal size={15} />} label="Validate" onClick={() => { onClose(); onDataValidation(); }} />
                <ActionBtn icon={<CheckSquare size={15} />} label="Checkbox" onClick={() => { onInsertCheckbox(); onClose(); }} />
                <ActionBtn icon={<MessageSquare size={15} />} label="Cell Note" onClick={() => { onClose(); onInsertComment(); }} />
              </div>
            </div>
          )}

          {tab === 'layout' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <ActionBtn icon={<Plus size={16} />} label="Insert Row" onClick={() => { onInsertRow(); onClose(); }} />
                <ActionBtn icon={<Plus size={16} />} label="Insert Col" onClick={() => { onInsertColumn(); onClose(); }} />
                <ActionBtn icon={<Trash2 size={16} />} label="Delete Row" tone="danger" onClick={() => { onDeleteRow(); onClose(); }} />
                <ActionBtn icon={<Trash2 size={16} />} label="Delete Col" tone="danger" onClick={() => { onDeleteColumn(); onClose(); }} />
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5">
                <div className="text-[11px] font-semibold text-slate-500">Size Adjustments</div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl p-1">
                    <button type="button" onClick={() => onResizeCol(-12)} className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-white border border-slate-200 font-bold">-</button>
                    <span className="text-xs font-medium text-slate-600 flex items-center gap-1"><MoveHorizontal size={14} /> Width</span>
                    <button type="button" onClick={() => onResizeCol(12)} className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-white border border-slate-200 font-bold">+</button>
                  </div>
                  <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl p-1">
                    <button type="button" onClick={() => onResizeRow(-8)} className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-white border border-slate-200 font-bold">-</button>
                    <span className="text-xs font-medium text-slate-600 flex items-center gap-1"><MoveVertical size={14} /> Height</span>
                    <button type="button" onClick={() => onResizeRow(8)} className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-white border border-slate-200 font-bold">+</button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <ActionBtn icon={<MoveHorizontal size={15} />} label="Fit Col" onClick={onAutoFitCol} />
                  <ActionBtn icon={<MoveVertical size={15} />} label="Fit Row" onClick={onAutoFitRow} />
                  <ActionBtn icon={<RotateCcw size={15} />} label="Reset" onClick={onResetSize} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <ActionBtn
                  icon={<Snowflake size={15} />}
                  label="Freeze Row 1"
                  active={freezeHeaderRow}
                  onClick={() => onToggleFreezeHeaderRow?.()}
                />
                <ActionBtn
                  icon={<FunctionSquare size={15} />}
                  label="Formulas"
                  active={showFormulas}
                  onClick={() => onToggleShowFormulas?.()}
                />
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 flex items-center gap-2">
                  <Grid3X3 size={15} className="text-blue-600" />
                  Gridlines & Zoom ({Math.round(zoom * 100)}%)
                </span>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={onToggleGridlines} className={cn('min-h-[38px] px-2.5 rounded-lg border text-xs font-medium', showGridlines ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-white border-slate-200 text-slate-600')}>
                    Lines
                  </button>
                  <button type="button" onClick={() => onZoomChange(Math.max(0.5, Number((zoom - 0.15).toFixed(2))))} className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 bg-white font-bold">-</button>
                  <button type="button" onClick={() => onZoomChange(1)} className="min-h-[38px] px-2 rounded-lg border border-slate-200 bg-white text-xs font-mono">100%</button>
                  <button type="button" onClick={() => onZoomChange(Math.min(2, Number((zoom + 0.15).toFixed(2))))} className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 bg-white font-bold">+</button>
                </div>
              </div>
            </div>
          )}

          {tab === 'sheets' && (
            <div className="space-y-3">
              <div className="bg-white border border-slate-200 rounded-xl p-2 space-y-1">
                <div className="flex items-center justify-between px-2 py-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Workbook Sheets</span>
                  <button
                    type="button"
                    onClick={onAddSheet}
                    className="min-h-[36px] px-3 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold flex items-center gap-1"
                  >
                    <Plus size={14} /> New Sheet
                  </button>
                </div>
                {sheets.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onSwitchSheet(s.id);
                      onClose();
                    }}
                    className={cn(
                      'w-full min-h-[44px] px-3 rounded-lg flex items-center justify-between text-xs font-medium transition-colors',
                      s.id === activeSheetId ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                    )}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Layers size={14} />
                      {s.name}
                    </span>
                    {s.id === activeSheetId && <span className="text-[10px] uppercase tracking-wider">Active</span>}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <ActionBtn icon={<SlidersHorizontal size={14} />} label="Rename" onClick={() => { onClose(); onRenameSheet(); }} />
                <ActionBtn icon={<Copy size={14} />} label="Duplicate" onClick={() => { onDuplicateSheet(); }} />
                <ActionBtn icon={<Trash2 size={14} />} label="Delete" tone="danger" onClick={() => { onDeleteSheet(); }} />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <ActionBtn icon={<Save size={15} />} label="Save Local" onClick={() => { onSave(); onClose(); }} />
                <ActionBtn icon={<Clock size={15} />} label="History" onClick={() => { onClose(); onToggleHistory(); }} />
                <ActionBtn icon={<FileUp size={15} />} label="Import File" onClick={() => { onClose(); onImportCSV(); }} />
                <ActionBtn icon={<FileDown size={15} />} label="Export .xlsx" tone="primary" onClick={() => { onExport(); onClose(); }} />
              </div>

              {onExportCSV && (
                <ActionBtn icon={<FileDown size={15} />} label="Export Active Sheet (.csv)" onClick={() => { onExportCSV(); onClose(); }} />
              )}

              <ActionBtn icon={<Keyboard size={15} />} label="Keyboard Shortcuts" onClick={() => { onClose(); onOpenShortcuts(); }} />
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default MobileToolsDrawer;
