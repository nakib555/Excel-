import React, { useMemo, useCallback, useState, useEffect, useLayoutEffect, useRef, memo, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { DataGrid, Column, RenderCellProps, RenderSummaryCellProps, DataGridHandle } from 'react-data-grid';
import { useDrag } from '@use-gesture/react';
import {
  CellId,
  CellData,
  GridSize,
  CellStyle,
  CellBorder,
  ValidationRule,
  ColumnFilterCriteria,
  SparklineConfig,
  SheetChart,
  NavigationDirection,
  MergeType,
  MergeExecutionOptions,
  ConditionalFormatRule
} from '../types';
import {
  numToChar,
  getCellId,
  formatCellValueWithMeta,
  getFillPatternCss,
  isCellLockedOnProtectedSheet,
  isFormulaHiddenOnProtectedSheet,
  parseCellId,
  cn,
  getRange,
  calculatePosition,
  useSmartPosition,
  buildMergeMap,
  extractUniqueColumnValues,
  MergeMap,
  extractFormulaReferences,
  isFormulaPointContext,
  isIncompleteFormula,
  autoCloseFormulaParens,
  previewFormulaInHF,
  getActiveFunctionContext,
  getFunctionAutocompleteToken,
  getReferenceTargetAtCursor,
  setRefAbsolutismModeAtCursor,
  formatAbsolutismLabel,
  validateFormulaFormat,
  filterLiveFormulaDiagnostics,
  shouldSuppressLiveFormulaError,
  explainFormulaError,
  computeAutoFillPatches,
  resolveAutoFillAxis,
  computeAutoFillTargetBounds,
  AutoFillAxis,
  AutoFillMode,
  getScaledGridMetrics,
  FormulaPointSession,
  FormulaReferenceSpan,
  useOverlayLayer,
  isGridKeydownBlocked,
  computeInlineEditorBox,
  parseMergeRangeBounds,
  checkIntersect,
  parseImageCellValue,
  evaluateSheetConditionalFormats,
  EvaluatedCellCF
} from '../utils';
import { ExternalLink, ChevronDown, Filter as FilterIcon, AlertTriangle, Sparkles, Lock } from 'lucide-react';
import { Tooltip } from './shared';
import { DEFAULT_ROW_HEIGHT, DEFAULT_COL_WIDTH } from '../app/constants/grid.constants';
import { FUNCTION_NAMES } from '../app/constants/functionDefinitions';
import AutocompleteList from './AutocompleteList';
import SparklineCell from './charts/SparklineCell';
import SheetChartOverlay from './charts/SheetChartOverlay';
import SelectionQuickActions from './SelectionQuickActions';
import { useTheme } from '../app/theme/ThemeProvider';
import { getContrastTextForHex } from '../app/theme/themeConfig';

const FilterMenu = lazy(() => import('./menus/FilterMenu'));
const DEFAULT_COLUMN_OPTIONS = { minWidth: 12 };

interface GridProps {
  size: GridSize;
  cells: Record<CellId, CellData>;
  styles: Record<string, CellStyle>;
  merges: string[];
  validations: Record<CellId, ValidationRule>;
  activeCell: CellId | null;
  selectionRange: CellId[] | null;
  columnWidths: Record<string, number>;
  rowHeights: Record<number, number>;
  hiddenRows?: number[];
  columnFilters?: Record<number, ColumnFilterCriteria>;
  sparklines?: Record<CellId, SparklineConfig>;
  conditionalFormats?: ConditionalFormatRule[];
  charts?: SheetChart[];
  scale?: number;
  centerActiveCell?: boolean;
  showGridlines?: boolean;
  showFormulas?: boolean;
  freezeHeaderRow?: boolean;
  freezePanes?: { rows: number; cols: number };
  auditHighlight?: {
    originId: CellId;
    precedentCells: Set<CellId>;
    precedentRanges: Array<{ startCol: number; startRow: number; endCol: number; endRow: number }>;
    dependentCells: Set<CellId>;
  } | null;
  onSelectAll?: () => void;
  onCellClick: (id: CellId, isShift: boolean) => void;
  onCellChange: (id: CellId, val: string) => boolean | void;
  onNavigate: (direction: NavigationDirection, isShift: boolean) => void;
  onEnterOrTabNavigate?: (direction: NavigationDirection) => void;
  onJumpToEdge?: (direction: NavigationDirection, isShift: boolean) => void;
  onColumnResize: (id: string, width: number) => void;
  onRowResize: (rowIdx: number, height: number) => void;
  onSelectionDrag?: (startId: string, endId: string) => void;
  onCellDoubleClick?: (id: CellId) => void;
  onExpandGrid?: (direction: 'row' | 'col') => void;
  onZoom?: (delta: number) => void;
  onFill?: (source: CellId[], target: CellId[], mode?: AutoFillMode) => void;
  onAutoFit?: (colIdx: number) => void;
  onAutoFitRow?: (rowIdx: number) => void;
  onScrollToActiveCell?: () => void;
  onMoveCells?: (source: CellId[], targetStartId: CellId) => void;
  onContextMenu?: (e: React.MouseEvent, cellId: string) => void;
  onApplyColumnFilter?: (colIdx: number, criteria: ColumnFilterCriteria | null) => void;
  onSortColumn?: (colIdx: number, order: 'asc' | 'desc', headerRowHint?: number) => void;
  onUpdateChart?: (chartId: string, patch: Partial<SheetChart>) => void;
  onDeleteChart?: (chartId: string) => void;
  onCopy?: () => void;
  onCut?: () => void;
  onPaste?: () => void;
  hasClipboard?: boolean;
  onAutoSum?: (funcName?: string) => void;
  onClearSelection?: (type?: 'all' | 'formats' | 'contents') => void;
  suppressTouchSelectionBar?: boolean;
  formulaSession?: FormulaPointSession | null;
  onFormulaSessionChange?: (session: FormulaPointSession | null) => void;
  onFormulaPointRange?: (startId: string, endId: string, isFinal: boolean, options?: { multi?: boolean }) => void;
  activeSheetName?: string;
  isExternalEditBlocking?: boolean;
  liveEdit?: { cellId: string; source: 'grid' | 'formulabar' | 'mobile'; draft: string; initialValue: string; isDirty: boolean } | null;
  onLiveEditChange?: (edit: { cellId: string; source: 'grid'; draft: string; initialValue: string; isDirty: boolean } | null) => void;
  onHandoffToFormulaBar?: () => void;
  onIncompleteFormulaBlur?: (cellId: string) => void;
  guardPulseCount?: number;
  onMerge?: (type: MergeType, options?: MergeExecutionOptions) => void;
  onToggleStyle?: (key: keyof CellStyle, value?: any) => void;
  onApplyBorder?: (type: 'outside' | 'none') => void;
  isSheetProtected?: boolean;
  onBlockedProtectedCell?: (cellId: string) => void;
  sheetId?: string;
  previewRevisionId?: string | null;
}

const CommentTooltip = ({ isOpen, text, rect }: { isOpen: boolean; text: string; rect: DOMRect | null }) => {
  const vw = typeof window !== 'undefined' ? (window.visualViewport?.width ?? window.innerWidth) : 1024;
  const vh = typeof window !== 'undefined' ? (window.visualViewport?.height ?? window.innerHeight) : 768;
  const pos = rect
    ? calculatePosition(
        rect,
        { width: 230, height: 120 },
        vw,
        vh,
        6,
        'horizontal',
        { fixedWidth: 230 }
      )
    : null;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && pos && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: -4 }}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="fixed z-[9999] bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-2xl rounded-xl p-3 text-xs text-slate-800 pointer-events-none break-words ring-1 ring-black/5 max-w-[calc(100vw-16px)] overflow-y-auto"
          style={{ top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight }}
        >
          <div className="flex items-center gap-1.5 mb-1.5 pb-1 border-b border-slate-100">
            <span className="w-2 h-2 rounded-full bg-rose-500 shadow-xs ring-2 ring-rose-100" />
            <span className="font-semibold text-[10px] uppercase tracking-wider text-slate-500">Cell Note</span>
          </div>
          <div className="text-slate-700 leading-relaxed text-[12px] font-normal">{text}</div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

// --- FILL HANDLE COMPONENT ---
const FillHandle = ({
  onFillStart,
  onFillMove,
  onFillEnd,
  onFillDoubleClick,
  size,
  isTouch,
}: {
  onFillStart: (x: number, y: number, ctrlKey?: boolean) => void;
  onFillMove: (x: number, y: number, ctrlKey?: boolean) => void;
  onFillEnd: (ctrlKey?: boolean) => void;
  onFillDoubleClick?: () => void;
  size: number;
  isTouch: boolean;
}) => {
  const lastTapTimeRef = useRef<number>(0);

  const bind = useDrag(
    ({ down, xy: [x, y], first, last, tap, event }) => {
      if (event) event.stopPropagation();

      if (tap && isTouch && onFillDoubleClick) {
        const now = Date.now();
        if (now - lastTapTimeRef.current < 340) {
          lastTapTimeRef.current = 0;
          onFillDoubleClick();
          return;
        }
        lastTapTimeRef.current = now;
      }

      const isCtrl = Boolean(
        event &&
          (('ctrlKey' in event && event.ctrlKey) || ('metaKey' in event && event.metaKey))
      );

      if (first) onFillStart(x, y, isCtrl);
      if (down) onFillMove(x, y, isCtrl);
      if (last) onFillEnd(isCtrl);
    },
    { pointer: { keys: false }, filterTaps: true }
  );

  const hitPad = isTouch ? 38 : 14;

  return (
    <div
      {...bind()}
      data-fill-handle="true"
      title="Drag to auto-fill, double-click to fill down column"
      onDoubleClick={(e) => {
        e.stopPropagation();
        onFillDoubleClick?.();
      }}
      onPointerCancel={(e) => {
        e.stopPropagation();
        onFillEnd(false);
      }}
      className="absolute z-[75] pointer-events-auto cursor-crosshair touch-none fill-handle flex items-center justify-center group"
      style={{
        width: hitPad,
        height: hitPad,
        bottom: -Math.floor(hitPad / 2) + 1,
        right: -Math.floor(hitPad / 2) + 1,
      }}
    >
      <span
        className={cn(
          'block border border-white shadow-sm group-hover:scale-125 transition-transform rounded-[1.5px]',
          isTouch ? 'bg-[#059669]' : 'bg-[#2563EB]'
        )}
        style={{
          width: size,
          height: size,
        }}
      />
    </div>
  );
};

// --- SELECTION HANDLE COMPONENT (TOUCH & PICK MODE) ---
const SelectionHandle = ({
  type,
  size,
  onResizeInit,
}: {
  type: 'tl' | 'tr' | 'bl' | 'br';
  size: number;
  onResizeInit: (e: React.PointerEvent, type: 'tl' | 'tr' | 'bl' | 'br') => void;
}) => {
  const hitSize = Math.max(size + 22, 42);
  const cursorClass = type === 'tl' || type === 'br' ? 'cursor-nwse-resize' : 'cursor-nesw-resize';
  return (
    <div
      data-selection-handle={type}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.preventDefault();
        try {
          (e.currentTarget as Element).setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        onResizeInit(e, type);
      }}
      className={cn(
        'selection-handle absolute z-[100] pointer-events-auto touch-none flex items-center justify-center',
        cursorClass
      )}
      style={{
        width: hitSize,
        height: hitSize,
        top: type === 'br' || type === 'bl' ? '100%' : 0,
        left: type === 'tl' || type === 'bl' ? 0 : '100%',
        transform: 'translate(-50%, -50%)',
      }}
    >
      <span
        className="block bg-white rounded-full border-[3px] border-[#2563EB] shadow-md transition-transform active:scale-110"
        style={{ width: size, height: size }}
      />
    </div>
  );
};

// --- SELECTION OVERLAY COMPONENT ---
interface SelectionRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface DomSelectionRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface SelectionOverlayProps {
  rect: SelectionRect | null;
  domRect: DomSelectionRect | null;
  scroll: { left: number; top: number };
  scale: number;
  headerHeightPx?: number;
  isScrolling: boolean;
  isInteracting?: boolean;
  isTouch: boolean;
  showHandles?: boolean;
  canMove?: boolean;
  dimensionBadge?: string | null;
  onFillStart: (x: number, y: number, ctrlKey?: boolean) => void;
  onFillMove: (x: number, y: number, ctrlKey?: boolean) => void;
  onFillEnd: (ctrlKey?: boolean) => void;
  onFillDoubleClick?: () => void;
  onResizeInit: (e: React.PointerEvent, type: 'tl' | 'tr' | 'bl' | 'br') => void;
  onMoveInit?: (e: React.PointerEvent) => void;
  onBorderDoubleClick?: (direction: NavigationDirection) => void;
}

const SelectionOverlay = memo(
  ({
    rect,
    domRect,
    scroll,
    scale,
    headerHeightPx,
    isInteracting = false,
    isTouch,
    showHandles = false,
    canMove = false,
    dimensionBadge = null,
    onFillStart,
    onFillMove,
    onFillEnd,
    onFillDoubleClick,
    onResizeInit,
    onMoveInit,
    onBorderDoubleClick,
  }: SelectionOverlayProps) => {
    if (!rect && !domRect) return null;

    let rawTop: number;
    let rawLeft: number;
    let rawWidth: number;
    let rawHeight: number;

    const metrics = getScaledGridMetrics(scale);
    const headerHeight = headerHeightPx ?? metrics.headerRowHeightPx;
    const rowHeaderWidth = metrics.rowHeaderWidthPx;

    if (domRect) {
      rawTop = domRect.top;
      rawLeft = domRect.left;
      rawWidth = domRect.width;
      rawHeight = domRect.height;
    } else if (rect) {
      rawTop = rect.y + headerHeight - scroll.top - 1;
      rawLeft = rect.x + rowHeaderWidth - scroll.left - 1;
      rawWidth = rect.w + 2;
      rawHeight = rect.h + 2;
    } else {
      return null;
    }

    const rawRight = rawLeft + rawWidth;
    const rawBottom = rawTop + rawHeight;

    // Completely scrolled beneath sticky headers
    if (rawBottom <= headerHeight || rawRight <= rowHeaderWidth) {
      return null;
    }

    const minVisibleLeft = rowHeaderWidth - 1;
    const minVisibleTop = headerHeight - 1;
    const clippedLeft = rawLeft < minVisibleLeft;
    const clippedTop = rawTop < minVisibleTop;

    const top = clippedTop ? minVisibleTop : rawTop;
    const left = clippedLeft ? minVisibleLeft : rawLeft;
    const width = Math.max(2, rawRight - left);
    const height = Math.max(2, rawBottom - top);
    const placeBadgeBelow = top < headerHeight + 26;

    const fillHandleSize = isTouch
      ? Math.max(11, Math.min(13, Math.round(12 * Math.sqrt(scale))))
      : Math.max(7, Math.min(10, Math.round(8 * Math.sqrt(scale))));
    const selectionHandleSize = Math.max(14, Math.min(20, Math.round(16 * Math.sqrt(scale))));
    const cornerInset = isTouch
      ? Math.min(20, Math.max(8, Math.floor(Math.min(width, height) / 3)))
      : Math.min(10, Math.max(3, Math.floor(Math.min(width, height) / 4)));

    return (
      <div
        data-selection-overlay="true"
        className="absolute border-[2px] border-[#2563EB] pointer-events-none z-[60] box-border"
        style={{
          top: `${top}px`,
          left: `${left}px`,
          width: `${width}px`,
          height: `${height}px`,
          transition: isInteracting
            ? 'none'
            : 'top 100ms cubic-bezier(0.22, 1, 0.36, 1), left 100ms cubic-bezier(0.22, 1, 0.36, 1), width 100ms cubic-bezier(0.22, 1, 0.36, 1), height 100ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Interactive Excel Border Strips for Drag-to-Move & Double-Click Jump-to-Edge (desktop pointer only so touch scrolls cleanly) */}
        {canMove && !showHandles && !isTouch && onMoveInit && (() => {
          const stripThickness = 8;
          const stripOffset = -(stripThickness / 2);
          return (
            <>
              {!clippedTop && (
                <div
                  data-selection-border="true"
                  title="Drag border to move · Double-click to jump to top data edge"
                  onPointerDown={onMoveInit}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onBorderDoubleClick?.('up');
                  }}
                  className="absolute pointer-events-auto cursor-grab active:cursor-grabbing touch-none z-[65]"
                  style={{ top: stripOffset, left: cornerInset, right: cornerInset, height: stripThickness }}
                />
              )}
              <div
                data-selection-border="true"
                title="Drag border to move · Double-click to jump to bottom data edge"
                onPointerDown={onMoveInit}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onBorderDoubleClick?.('down');
                }}
                className="absolute pointer-events-auto cursor-grab active:cursor-grabbing touch-none z-[65]"
                style={{ bottom: stripOffset, left: cornerInset, right: cornerInset, height: stripThickness }}
              />
              {!clippedLeft && (
                <div
                  data-selection-border="true"
                  title="Drag border to move · Double-click to jump to left data edge"
                  onPointerDown={onMoveInit}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onBorderDoubleClick?.('left');
                  }}
                  className="absolute pointer-events-auto cursor-grab active:cursor-grabbing touch-none z-[65]"
                  style={{ left: stripOffset, top: cornerInset, bottom: cornerInset, width: stripThickness }}
                />
              )}
              <div
                data-selection-border="true"
                title="Drag border to move · Double-click to jump to right data edge"
                onPointerDown={onMoveInit}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onBorderDoubleClick?.('right');
                }}
                className="absolute pointer-events-auto cursor-grab active:cursor-grabbing touch-none z-[65]"
                style={{ right: stripOffset, top: cornerInset, bottom: cornerInset, width: stripThickness }}
              />
            </>
          );
        })()}

        {/* Excel Live Selection / Fill Dimension Badge */}
        <AnimatePresence>
          {dimensionBadge && (
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: placeBadgeBelow ? -4 : 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: placeBadgeBelow ? -4 : 4 }}
              transition={{ duration: 0.12, ease: [0.22, 1, 0.36, 1] }}
              data-selection-badge="true"
              className={cn(
                'absolute right-0 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-mono font-bold shadow-sm whitespace-nowrap pointer-events-none z-[95]',
                placeBadgeBelow ? 'top-full mt-1' : '-top-6'
              )}
            >
              {dimensionBadge}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Excel Fill Handle (enabled on Desktop, Tablet, AND Mobile when not in Formula Pick resize mode) */}
        {!showHandles && (
          <FillHandle
            onFillStart={onFillStart}
            onFillMove={onFillMove}
            onFillEnd={onFillEnd}
            onFillDoubleClick={onFillDoubleClick}
            size={fillHandleSize}
            isTouch={isTouch}
          />
        )}

        {/* Formula Pick Mode handles (tl + br) OR Touch Normal Selection handles (tl + tr + bl, keeping br clear for Fill Handle) */}
        {showHandles ? (
          <>
            {!clippedTop && !clippedLeft && (
              <SelectionHandle type="tl" size={selectionHandleSize} onResizeInit={onResizeInit} />
            )}
            <SelectionHandle type="br" size={selectionHandleSize} onResizeInit={onResizeInit} />
          </>
        ) : (
          isTouch && (
            <>
              {!clippedTop && !clippedLeft && (
                <SelectionHandle type="tl" size={selectionHandleSize} onResizeInit={onResizeInit} />
              )}
              {!clippedTop && (
                <SelectionHandle type="tr" size={selectionHandleSize} onResizeInit={onResizeInit} />
              )}
              {!clippedLeft && (
                <SelectionHandle type="bl" size={selectionHandleSize} onResizeInit={onResizeInit} />
              )}
            </>
          )
        )}
      </div>
    );
  }
);

// --- LATTICE CELL RENDERER ---
interface CustomCellRendererExtraProps {
  cells: Record<string, CellData>;
  styles: Record<string, CellStyle>;
  mergeMap: MergeMap;
  validations: Record<CellId, ValidationRule>;
  sparklines: Record<CellId, SparklineConfig>;
  evaluatedCFMap: Record<CellId, EvaluatedCellCF>;
  columnFilters: Record<number, ColumnFilterCriteria>;
  columnWidths: Record<string, number>;
  rowHeights: Record<number, number>;
  hiddenRowSet: Set<number>;
  showGridlines: boolean;
  showFormulas: boolean;
  activeCell: string | null;
  selectionSet: Set<string>;
  fillSet: Set<string>;
  isFilling: boolean;
  isTouch: boolean;
  scale: number;
  editingCellId: string | null;
  editingValue: string;
  liveEditCellId: string | null;
  liveEditDraft: string;
  onEditValueChange: (val: string, cursorPos?: number) => void;
  onInlineCursorChange: (cursorPos: number) => void;
  onStartInlineEdit: (id: string, initialValue?: string) => void;
  onCommitInlineEdit: (id: string, value: string, nextDir?: NavigationDirection) => void;
  onCancelInlineEdit: () => void;
  onHandoffToFormulaBar?: () => void;
  hasInlineSuggestions?: boolean;
  onInlineAutocompleteKeyDown?: (key: string) => boolean;
  onCellDoubleClick?: (id: CellId) => void;
  onCellChange: (id: CellId, val: string) => boolean | void;
  onNavigate: (dir: NavigationDirection, isShift: boolean) => void;
  onMouseEnter: (id: string) => void;
  onCellClick: (id: string, isShift: boolean) => void;
  onPointCellClick?: (id: string, opts: { shift: boolean; multi: boolean }) => void;
  isFormulaPointingEnabled: boolean;
  guardHighlight?: boolean;
  onIncompleteFormulaBlur?: (cellId: string) => void;
  onContextMenu?: (e: React.MouseEvent, cellId: string) => void;
  activeFilterCellId: string | null;
  onOpenFilterMenu: (cellId: string, colIdx: number, rowIdx: number, anchorEl: HTMLElement) => void;
  viewportWidth: number;
  containerWidth: number;
  isSheetProtected: boolean;
  onBlockedProtectedCell?: (cellId: string) => void;
  isDark?: boolean;
  activeSpillSourceId?: string | null;
  freezeLastRowIdx?: number;
  auditHighlight?: {
    originId: CellId;
    precedentCells: Set<CellId>;
    precedentRanges: Array<{ startCol: number; startRow: number; endCol: number; endRow: number }>;
    dependentCells: Set<CellId>;
  } | null;
}

const CustomCellRenderer = memo(
  ({
    row,
    column,
    cells,
    styles,
    mergeMap,
    validations,
    sparklines,
    evaluatedCFMap,
    columnFilters,
    columnWidths,
    rowHeights,
    hiddenRowSet,
    showGridlines,
    showFormulas,
    activeCell,
    selectionSet,
    fillSet,
    isFilling,
    isTouch,
    scale,
    isDark,
    activeSpillSourceId,
    freezeLastRowIdx,
    auditHighlight,
    editingCellId,
    editingValue,
    liveEditCellId,
    liveEditDraft,
    onEditValueChange,
    onInlineCursorChange,
    onStartInlineEdit,
    onCommitInlineEdit,
    onCancelInlineEdit,
    onHandoffToFormulaBar,
    hasInlineSuggestions = false,
    onInlineAutocompleteKeyDown,
    onCellDoubleClick,
    onCellChange,
    onNavigate,
    onMouseEnter,
    onCellClick,
    isFormulaPointingEnabled,
    onPointCellClick,
    guardHighlight = false,
    onIncompleteFormulaBlur,
    onContextMenu,
    activeFilterCellId,
    onOpenFilterMenu,
    viewportWidth,
    containerWidth,
    isSheetProtected,
    onBlockedProtectedCell,
  }: { row: any; column: { key: string } } & CustomCellRendererExtraProps) => {
    const colIdx = parseInt(column.key, 10);
    const cellId = getCellId(colIdx, row.id);
    const cellData = cells[cellId];
    const [isHovered, setIsHovered] = useState(false);
    const [isCommentClicked, setIsCommentClicked] = useState(false);
    const [showValidationMenu, setShowValidationMenu] = useState(false);
    const [commentRect, setCommentRect] = useState<DOMRect | null>(null);
    const [imgFailed, setImgFailed] = useState(false);

    const cellRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const filterBtnRef = useRef<HTMLButtonElement>(null);
    const validationBtnRef = useRef<HTMLButtonElement>(null);
    const validationMenuRef = useRef<HTMLDivElement>(null);
    const hoverTimeoutRef = useRef<any>(null);
    const lastTapRef = useRef<number>(0);
    const skipNextBlurRef = useRef<boolean>(false);

    const isActive = activeCell === cellId;
    const isEditing = editingCellId === cellId;
    const isRemoteLiveEditing = !isEditing && liveEditCellId === cellId;
    const isInSelection = selectionSet.has(cellId);
    const isInFill = isFilling && fillSet.has(cellId);

    const coveredByMaster = mergeMap.coveredBy[cellId];
    const masterSpan = mergeMap.masters[cellId];

    const validationRule = validations[cellId];
    const hasListValidation =
      isActive && !isEditing && !isRemoteLiveEditing && validationRule?.type === 'list' && Boolean(validationRule.value1);
    const listOptions = useMemo(
      () => (hasListValidation ? validationRule.value1.split(',').map((s) => s.trim()).filter(Boolean) : []),
      [hasListValidation, validationRule]
    );

    const valMenuPos = useSmartPosition(showValidationMenu && hasListValidation, validationBtnRef, validationMenuRef, {
      fixedWidth: 180,
      gap: 4
    });

    useEffect(() => {
      if (!isActive) {
        setShowValidationMenu(false);
        setIsCommentClicked(false);
      }
    }, [isActive]);

    useOverlayLayer({
      isOpen: Boolean(showValidationMenu && hasListValidation),
      onClose: () => setShowValidationMenu(false),
      containerRef: validationMenuRef,
      trapFocus: false,
      restoreFocus: false,
    });

    useOverlayLayer({
      isOpen: isCommentClicked,
      onClose: () => setIsCommentClicked(false),
      trapFocus: false,
      restoreFocus: false,
    });

    useEffect(() => {
      if (!isCommentClicked) return;
      const onDown = (e: MouseEvent | TouchEvent) => {
        const target = e.target as Node;
        if (cellRef.current && !cellRef.current.contains(target)) {
          setIsCommentClicked(false);
        }
      };
      document.addEventListener('mousedown', onDown);
      document.addEventListener('touchstart', onDown, { passive: true });
      return () => {
        document.removeEventListener('mousedown', onDown);
        document.removeEventListener('touchstart', onDown);
      };
    }, [isCommentClicked]);

    useEffect(() => {
      if (!showValidationMenu) return;
      const onDown = (e: MouseEvent | TouchEvent) => {
        const target = e.target as Node;
        if (
          validationMenuRef.current &&
          !validationMenuRef.current.contains(target) &&
          validationBtnRef.current &&
          !validationBtnRef.current.contains(target)
        ) {
          setShowValidationMenu(false);
        }
      };
      document.addEventListener('mousedown', onDown);
      document.addEventListener('touchstart', onDown);
      return () => {
        document.removeEventListener('mousedown', onDown);
        document.removeEventListener('touchstart', onDown);
      };
    }, [showValidationMenu]);

    const parsedImage = !isEditing && !isRemoteLiveEditing && !showFormulas ? parseImageCellValue(cellData?.value) : null;
    useEffect(() => {
      setImgFailed(false);
    }, [parsedImage?.url]);

    useEffect(() => {
      if (isEditing && inputRef.current) {
        inputRef.current.focus();
        const len = inputRef.current.value.length;
        inputRef.current.setSelectionRange(len, len);
      }
    }, [isEditing]);

    // If covered by a merged master cell, render empty non-interactive spacer
    if (coveredByMaster) {
      return (
        <div
          className="lattice-merge-covered w-full h-full pointer-events-none opacity-0 select-none"
          data-cell-id={cellId}
          data-merge-covered="true"
          data-freeze-bottom={freezeLastRowIdx !== undefined && row.id === freezeLastRowIdx ? 'true' : undefined}
        />
      );
    }

    const styleId = cellData?.styleId;
    const style = styleId ? styles[styleId] || {} : {};
    const cfEntry = evaluatedCFMap[cellId];
    const effectiveBg = cfEntry?.style?.bg || style.bg;
    const effectiveColorProp = cfEntry?.style?.color || style.color;
    const effectiveBold = cfEntry?.style?.bold ?? style.bold;
    const effectiveItalic = cfEntry?.style?.italic ?? style.italic;
    const effectiveUnderlineProp = cfEntry?.style?.underline ?? style.underline;
    const sparklineConfig = sparklines[cellId];
    const formulaHidden = isFormulaHiddenOnProtectedSheet(isSheetProtected, style);
    const isCellLocked = isCellLockedOnProtectedSheet(isSheetProtected, style);
    const formattedMeta = formatCellValueWithMeta(cellData?.value || '', style);
    const fillPatternCss = getFillPatternCss(style.fillPattern, style.fillPatternColor);

    let displayValue = isRemoteLiveEditing
      ? liveEditDraft
      : formattedMeta.text;
    if (!isRemoteLiveEditing && showFormulas && !formulaHidden && cellData?.raw?.startsWith('=')) {
      displayValue = cellData.raw;
    }

    const verticalText = style.verticalText;
    const rotation = style.textRotation || 0;
    const cssRotation = rotation ? -rotation : 0;
    const hasRotation = rotation !== 0;

    const metrics = getScaledGridMetrics(scale, DEFAULT_ROW_HEIGHT);
    const indent = style.indent || 0;
    const indentPx = Math.round(indent * 10 * metrics.scale);
    const paddingLeft = style.align === 'right' ? metrics.cellPadX : metrics.cellPadX + indentPx;
    const paddingRight = style.align === 'right' ? metrics.cellPadX + indentPx : metrics.cellPadX;

    const fontSize = metrics.getCellFontSizePx(style.fontSize);

    // Compute exact spanned dimensions if this is a merged master cell
    let mergedWidthPx: number | undefined;
    let mergedHeightPx: number | undefined;
    if (masterSpan) {
      let wSum = 0;
      for (let c = masterSpan.minCol; c <= masterSpan.maxCol; c++) {
        wSum += Math.round((columnWidths[numToChar(c)] || DEFAULT_COL_WIDTH) * metrics.scale);
      }
      let hSum = 0;
      for (let r = masterSpan.minRow; r <= masterSpan.maxRow; r++) {
        if (!hiddenRowSet.has(r)) {
          hSum += Math.round((rowHeights[r] || DEFAULT_ROW_HEIGHT) * metrics.scale);
        }
      }
      mergedWidthPx = wSum;
      mergedHeightPx = Math.max(Math.round((rowHeights[masterSpan.minRow] || DEFAULT_ROW_HEIGHT) * metrics.scale), hSum);
    }

    const effectiveCellWidth = mergedWidthPx ?? Math.round((columnWidths[numToChar(colIdx)] || DEFAULT_COL_WIDTH) * metrics.scale);
    if (!isEditing && !isRemoteLiveEditing && style.align === 'fill' && displayValue) {
      const approxCharW = Math.max(4, fontSize * 0.54);
      const repeatCount = Math.max(1, Math.min(48, Math.ceil(effectiveCellWidth / Math.max(6, displayValue.length * approxCharW)) + 1));
      displayValue = displayValue.repeat(repeatCount);
    }

    const resolvedAlignItems =
      style.verticalAlign === 'top' ? 'flex-start' : style.verticalAlign === 'bottom' ? 'flex-end' : 'center';
    const resolvedJustify =
      style.align === 'center' || style.align === 'centerAcross'
        ? 'center'
        : style.align === 'right'
        ? 'flex-end'
        : style.align === 'distributed'
        ? 'space-between'
        : 'flex-start';

    const showFilter = Boolean(cellData?.filterButton && !isEditing && !isRemoteLiveEditing);
    const isFilterSet = Boolean(
      columnFilters[colIdx] && (columnFilters[colIdx].selectedValues !== null || columnFilters[colIdx].condition)
    );
    const rightActionInset = metrics.getRightActionInsetPx(showFilter || hasListValidation);

    const effectiveUnderline = style.underlineStyle || (effectiveUnderlineProp ? 'single' : 'none');
    const isAccountingUnderline = effectiveUnderline === 'singleAccounting' || effectiveUnderline === 'doubleAccounting';
    const decorationLines: string[] = [];
    if (effectiveUnderline === 'single' || effectiveUnderline === 'double') {
      decorationLines.push('underline');
    }
    if (style.strikethrough) {
      decorationLines.push('line-through');
    }

    const hasErrorVal = Boolean(cellData?.value && String(cellData.value).startsWith('#'));
    const resolvedColor = hasErrorVal
      ? (isDark ? '#fda4af' : '#be123c')
      : formattedMeta.isNegativeRed && !cfEntry?.style?.color
      ? (isDark ? '#f87171' : '#dc2626')
      : effectiveColorProp || (effectiveBg ? getContrastTextForHex(effectiveBg) : 'inherit');

    const baseStyle: React.CSSProperties = {
      width: mergedWidthPx ? `${mergedWidthPx}px` : '100%',
      height: mergedHeightPx ? `${mergedHeightPx}px` : '100%',
      boxSizing: 'border-box',
      paddingLeft: verticalText ? 0 : `${paddingLeft}px`,
      paddingRight: verticalText ? 0 : `${paddingRight + rightActionInset}px`,
      paddingTop: style.wrapText ? `${metrics.cellWrapPadY}px` : `${metrics.cellPadY}px`,
      paddingBottom: style.wrapText ? `${metrics.cellWrapPadY}px` : `${metrics.cellPadY}px`,
      display: 'flex',
      alignItems: resolvedAlignItems,
      justifyContent: resolvedJustify,
      overflow: isEditing ? 'visible' : 'hidden',
      position: masterSpan ? 'absolute' : 'relative',
      top: masterSpan ? 0 : undefined,
      left: masterSpan ? 0 : undefined,
      zIndex: masterSpan ? 15 : undefined,
      cursor: isEditing ? 'text' : isCellLocked ? 'default' : 'cell',
      fontFamily: style.fontFamily || '"DM Sans", "Plus Jakarta Sans", system-ui, sans-serif',
      fontVariantNumeric: 'tabular-nums',
      fontSize: `${fontSize}px`,
      lineHeight: metrics.getCellLineHeight(Boolean(style.wrapText)),
      fontWeight: effectiveBold ? '700' : '400',
      fontStyle: effectiveItalic ? 'italic' : 'normal',
      textDecorationLine: decorationLines.length > 0 ? decorationLines.join(' ') : 'none',
      textDecorationStyle: effectiveUnderline === 'double' ? 'double' : 'solid',
      backgroundColor: effectiveBg || (masterSpan ? 'var(--lt-grid-bg)' : 'transparent'),
      color: resolvedColor,
      whiteSpace: style.wrapText ? 'pre-wrap' : 'nowrap',
      ...(verticalText
        ? {
            writingMode: 'vertical-rl',
            textOrientation: 'upright',
            letterSpacing: `${1 * scale}px`
          }
        : {}),
      ...(hasRotation
        ? {
            transform: `rotate(${cssRotation}deg)`,
            transformOrigin: 'center',
            justifyContent: 'center',
            alignItems: 'center'
          }
        : {})
    };

    const getBorderWeight = (b?: CellBorder): number => {
      if (!b || b.style === 'none') return 0;
      switch (b.style) {
        case 'dotted': return 1;
        case 'dashed': return 2;
        case 'thin': return 3;
        case 'medium': return 4;
        case 'thick': return 5;
        case 'double': return 6;
        default: return 3;
      }
    };

    const getBorderCss = (b: CellBorder): string => {
      const thinW = metrics.borderThinPx;
      const medW = metrics.borderMedPx;
      const thickW = metrics.borderThickPx;
      const dblW = metrics.borderThickPx;
      const width =
        b.style === 'medium'
          ? `${medW}px`
          : b.style === 'thick'
          ? `${thickW}px`
          : b.style === 'double'
          ? `${dblW}px`
          : `${thinW}px`;
      const cssStyle =
        b.style === 'double'
          ? 'double'
          : b.style === 'dashed'
          ? 'dashed'
          : b.style === 'dotted'
          ? 'dotted'
          : 'solid';
      return `${width} ${cssStyle} ${b.color || '#0f172a'}`;
    };

    const leftId = colIdx > 0 ? getCellId(colIdx - 1, row.id) : null;
    const topId = row.id > 0 ? getCellId(colIdx, row.id - 1) : null;
    const rightColIdx = masterSpan ? masterSpan.maxCol + 1 : colIdx + 1;
    const bottomRowIdx = masterSpan ? masterSpan.maxRow + 1 : row.id + 1;
    const rightId = getCellId(rightColIdx, row.id);
    const bottomId = getCellId(colIdx, bottomRowIdx);

    const resolvedLeftId = leftId ? mergeMap.coveredBy[leftId] || leftId : null;
    const resolvedTopId = topId ? mergeMap.coveredBy[topId] || topId : null;
    const resolvedRightId = mergeMap.coveredBy[rightId] || rightId;
    const resolvedBottomId = mergeMap.coveredBy[bottomId] || bottomId;

    const leftNeighborRight =
      resolvedLeftId && cells[resolvedLeftId]?.styleId
        ? styles[cells[resolvedLeftId].styleId!]?.borders?.right
        : undefined;
    const topNeighborBottom =
      resolvedTopId && cells[resolvedTopId]?.styleId
        ? styles[cells[resolvedTopId].styleId!]?.borders?.bottom
        : undefined;
    const rightNeighborLeft =
      cells[resolvedRightId]?.styleId
        ? styles[cells[resolvedRightId].styleId!]?.borders?.left
        : undefined;
    const bottomNeighborTop =
      cells[resolvedBottomId]?.styleId
        ? styles[cells[resolvedBottomId].styleId!]?.borders?.top
        : undefined;

    const myBorders = style.borders;
    const drawTop = myBorders?.top && getBorderWeight(myBorders.top) > 0 && getBorderWeight(myBorders.top) > getBorderWeight(topNeighborBottom);
    const drawLeft = myBorders?.left && getBorderWeight(myBorders.left) > 0 && getBorderWeight(myBorders.left) > getBorderWeight(leftNeighborRight);
    const drawRight = myBorders?.right && getBorderWeight(myBorders.right) > 0 && getBorderWeight(myBorders.right) >= getBorderWeight(rightNeighborLeft);
    const drawBottom = myBorders?.bottom && getBorderWeight(myBorders.bottom) > 0 && getBorderWeight(myBorders.bottom) >= getBorderWeight(bottomNeighborTop);

    // Suppress default rdg gridline whenever this cell OR the neighbor on that edge draws a custom border
    const suppressRightGrid = Boolean(
      drawRight ||
      (myBorders?.right && getBorderWeight(myBorders.right) > 0) ||
      (!masterSpan && getBorderWeight(rightNeighborLeft) > 0)
    );
    const suppressBottomGrid = Boolean(
      drawBottom ||
      (myBorders?.bottom && getBorderWeight(myBorders.bottom) > 0) ||
      (!masterSpan && getBorderWeight(bottomNeighborTop) > 0)
    );

    if (drawTop && myBorders?.top) baseStyle.borderTop = getBorderCss(myBorders.top);
    if (drawLeft && myBorders?.left) baseStyle.borderLeft = getBorderCss(myBorders.left);
    if (drawRight && myBorders?.right) {
      baseStyle.borderRight = getBorderCss(myBorders.right);
    } else if (masterSpan && showGridlines && getBorderWeight(rightNeighborLeft) === 0) {
      baseStyle.borderRight = '1px solid var(--lattice-border)';
    }
    if (drawBottom && myBorders?.bottom) {
      baseStyle.borderBottom = getBorderCss(myBorders.bottom);
    } else if (masterSpan && showGridlines && getBorderWeight(bottomNeighborTop) === 0) {
      baseStyle.borderBottom = '1px solid var(--lattice-border)';
    }

    const diagUp = myBorders?.diagonalUp && getBorderWeight(myBorders.diagonalUp) > 0 ? myBorders.diagonalUp : undefined;
    const diagDown = myBorders?.diagonalDown && getBorderWeight(myBorders.diagonalDown) > 0 ? myBorders.diagonalDown : undefined;

    const cellErrorExplanation = !isEditing && !isRemoteLiveEditing ? explainFormulaError(cellData?.value) : null;
    const isSpillBlocked = !isEditing && !isRemoteLiveEditing && String(cellData?.value || '') === '#SPILL!';
    const isSameSpillGroup = Boolean(
      !isEditing &&
      !isRemoteLiveEditing &&
      activeSpillSourceId &&
      (cellId === activeSpillSourceId || cellData?.spillSource === activeSpillSourceId)
    );
    const isAuditOrigin = Boolean(auditHighlight && auditHighlight.originId === cellId);
    const isAuditPrecedent = Boolean(
      auditHighlight &&
      !isAuditOrigin &&
      (auditHighlight.precedentCells.has(cellId) ||
        auditHighlight.precedentRanges.some(
          (r) => colIdx >= r.startCol && colIdx <= r.endCol && row.id >= r.startRow && row.id <= r.endRow
        ))
    );
    const isAuditDependent = Boolean(auditHighlight && !isAuditOrigin && auditHighlight.dependentCells.has(cellId));

    const safeImageUrl = (() => {
      if (!parsedImage?.url) return null;
      const trimmed = parsedImage.url.trim();
      if (/^(https?:\/\/|data:image\/(?:png|jpeg|jpg|gif|webp|bmp|svg\+xml);)/i.test(trimmed)) {
        return trimmed;
      }
      return null;
    })();

    const handleMouseEnter = () => {
      onMouseEnter(cellId);
      if (cellRef.current) setCommentRect(cellRef.current.getBoundingClientRect());
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = setTimeout(() => setIsHovered(true), 500);
    };

    const handleMouseLeave = () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
      setIsHovered(false);
    };

    const safeHref = (() => {
      const rawLink = (cellData?.link || '').trim();
      if (!rawLink) return undefined;
      try {
        const candidate = /^[a-z][a-z0-9+.-]*:/i.test(rawLink) ? rawLink : `https://${rawLink}`;
        const parsed = new URL(candidate);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
          return parsed.toString();
        }
      } catch {
        return undefined;
      }
      return undefined;
    })();

    return (
      <div
        ref={cellRef}
        style={baseStyle}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onMouseDown={(e) => {
          if (isFormulaPointingEnabled && !isEditing) {
            e.preventDefault();
          }
        }}
        onClick={(e) => {
          if (isFormulaPointingEnabled && !isEditing) {
            e.stopPropagation();
            onPointCellClick?.(cellId, {
              shift: e.shiftKey,
              multi: e.ctrlKey || e.metaKey,
            });
            return;
          }
          if (isTouch) {
            const now = e.timeStamp;
            if (now - lastTapRef.current < 340) {
              lastTapRef.current = 0;
              onCellClick(cellId, false);
              if (typeof window !== 'undefined' && window.innerWidth < 768) {
                onCellDoubleClick?.(cellId);
              } else {
                onStartInlineEdit(cellId);
              }
              return;
            }
            lastTapRef.current = now;
            onCellClick(cellId, false);
          } else if (!editingCellId && (activeCell !== cellId || e.shiftKey)) {
            onCellClick(cellId, e.shiftKey);
          }
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (isFormulaPointingEnabled && !isEditing) return;
          if (isTouch && typeof window !== 'undefined' && window.innerWidth < 768) {
            onCellDoubleClick?.(cellId);
          } else {
            onStartInlineEdit(cellId);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          if (!isInSelection) {
            onCellClick(cellId, false);
          }
          if (onContextMenu) {
            onContextMenu(e, cellId);
          }
        }}
        className={cn('relative group select-none', masterSpan && 'lattice-merge-master')}
        data-cell-id={cellId}
        data-cell-bg={effectiveBg ? 'true' : undefined}
        data-preserve-fill={effectiveBg ? 'true' : undefined}
        data-suppress-grid-right={suppressRightGrid ? 'true' : undefined}
        data-suppress-grid-bottom={suppressBottomGrid ? 'true' : undefined}
        data-freeze-bottom={freezeLastRowIdx !== undefined && row.id === freezeLastRowIdx ? 'true' : undefined}
      >
        {/* Fill Pattern Layer */}
        {Object.keys(fillPatternCss).length > 0 && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none z-[2]"
            style={fillPatternCss}
          />
        )}

        {/* Dynamic Conditional Formatting Data Bar Layer */}
        {!isEditing && !isRemoteLiveEditing && cfEntry?.dataBar && (
          <div
            aria-hidden="true"
            data-cf-databar="true"
            data-preserve-fill="true"
            className="absolute inset-y-[3px] pointer-events-none z-[3] rounded-[3px] overflow-hidden"
            style={
              cfEntry.dataBar.isNegative
                ? {
                    right: `${100 - cfEntry.dataBar.zeroOffsetPct}%`,
                    width: `${Math.max(2, cfEntry.dataBar.ratio * cfEntry.dataBar.zeroOffsetPct)}%`,
                    background: cfEntry.dataBar.gradient
                      ? `linear-gradient(270deg, ${cfEntry.dataBar.color}55 0%, ${cfEntry.dataBar.color}cc 100%)`
                      : `${cfEntry.dataBar.color}b8`,
                    borderLeft: `2px solid ${cfEntry.dataBar.color}`,
                  }
                : {
                    left: `${cfEntry.dataBar.zeroOffsetPct}%`,
                    width: `${Math.max(2, cfEntry.dataBar.ratio * (100 - cfEntry.dataBar.zeroOffsetPct))}%`,
                    background: cfEntry.dataBar.gradient
                      ? `linear-gradient(90deg, ${cfEntry.dataBar.color}cc 0%, ${cfEntry.dataBar.color}44 100%)`
                      : `${cfEntry.dataBar.color}99`,
                    borderRight: `2px solid ${cfEntry.dataBar.color}`,
                  }
            }
          />
        )}

        {/* Diagonal Borders (if applied) */}
        {(diagUp || diagDown) && (
          <svg
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none z-[12]"
            preserveAspectRatio="none"
          >
            {diagUp && (
              diagUp.style === 'double' ? (
                <>
                  <line x1="0" y1="96%" x2="96%" y2="0" stroke={diagUp.color || '#0f172a'} strokeWidth={1} />
                  <line x1="4%" y1="100%" x2="100%" y2="4%" stroke={diagUp.color || '#0f172a'} strokeWidth={1} />
                </>
              ) : (
                <line
                  x1="0"
                  y1="100%"
                  x2="100%"
                  y2="0"
                  stroke={diagUp.color || '#0f172a'}
                  strokeWidth={diagUp.style === 'thick' ? 2.5 : diagUp.style === 'medium' ? 1.8 : 1}
                  strokeDasharray={diagUp.style === 'dashed' ? '4 2' : diagUp.style === 'dotted' ? '1.5 2' : undefined}
                />
              )
            )}
            {diagDown && (
              diagDown.style === 'double' ? (
                <>
                  <line x1="0" y1="4%" x2="96%" y2="100%" stroke={diagDown.color || '#0f172a'} strokeWidth={1} />
                  <line x1="4%" y1="0" x2="100%" y2="96%" stroke={diagDown.color || '#0f172a'} strokeWidth={1} />
                </>
              ) : (
                <line
                  x1="0"
                  y1="0"
                  x2="100%"
                  y2="100%"
                  stroke={diagDown.color || '#0f172a'}
                  strokeWidth={diagDown.style === 'thick' ? 2.5 : diagDown.style === 'medium' ? 1.8 : 1}
                  strokeDasharray={diagDown.style === 'dashed' ? '4 2' : diagDown.style === 'dotted' ? '1.5 2' : undefined}
                />
              )
            )}
          </svg>
        )}

        {/* Formula Error Corner Indicator */}
        {cellErrorExplanation && (
          <div
            data-cell-error="true"
            title={cellErrorExplanation}
            className="absolute top-0 left-0 w-0 h-0 border-r-transparent border-t-rose-600 z-[20] pointer-events-auto cursor-help"
            style={{
              borderRightWidth: `${metrics.errorTrianglePx}px`,
              borderTopWidth: `${metrics.errorTrianglePx}px`,
            }}
          />
        )}

        {/* Background Selection Highlight */}
        <div
          className={cn(
            'absolute inset-0 bg-[#2563EB] pointer-events-none z-[5]',
            isInSelection && !isActive ? 'opacity-[0.09]' : 'opacity-0'
          )}
          style={{ transition: 'opacity 0.15s ease-out' }}
        />

        {/* Fill Selection Highlight */}
        <div
          className={cn(
            'absolute inset-0 bg-blue-500 pointer-events-none z-[5]',
            isInFill && !isInSelection ? 'opacity-[0.11]' : 'opacity-0'
          )}
          style={{ transition: 'opacity 0.12s ease-out' }}
        />

        {/* Dynamic Spill Range & #SPILL! Boundary Highlight */}
        {(isSameSpillGroup || isSpillBlocked) && (
          <div
            aria-hidden="true"
            className={cn(
              'absolute inset-0 pointer-events-none z-[7]',
              isSpillBlocked
                ? 'border border-dashed border-amber-500 bg-amber-500/[0.08]'
                : 'ring-1 ring-inset ring-sky-400/70 bg-sky-500/[0.03]'
            )}
          />
        )}

        {/* Formula Auditing Precedent / Dependent Highlight */}
        {(isAuditOrigin || isAuditPrecedent || isAuditDependent) && (
          <div
            aria-hidden="true"
            className={cn(
              'absolute inset-0 pointer-events-none z-[8]',
              isAuditOrigin
                ? 'ring-2 ring-inset ring-amber-500 bg-amber-500/10'
                : isAuditPrecedent
                ? 'ring-1 ring-inset ring-sky-500 bg-sky-500/15'
                : 'ring-1 ring-inset ring-emerald-500 bg-emerald-500/15'
            )}
          >
            {isAuditPrecedent && !cellErrorExplanation && (
              <span className="absolute top-0.5 left-0.5 w-1.5 h-1.5 rounded-full bg-sky-500" />
            )}
            {isAuditDependent && (
              <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-emerald-500" />
            )}
          </div>
        )}

        {isEditing ? (() => {
          const cellWidthPx = mergedWidthPx ?? Math.round((columnWidths[numToChar(colIdx)] || DEFAULT_COL_WIDTH) * metrics.scale);
          const cellHeightPx = mergedHeightPx ?? Math.round((rowHeights[row.id] || DEFAULT_ROW_HEIGHT) * metrics.scale);
          const cellLeftRel = cellRef.current
            ? cellRef.current.getBoundingClientRect().left -
              (cellRef.current.closest('[role="grid"]')?.getBoundingClientRect().left ?? 0)
            : undefined;
          const editorBox = computeInlineEditorBox({
            text: editingValue,
            align: style.align,
            cellWidth: cellWidthPx,
            cellHeight: cellHeightPx,
            fontSize,
            scale,
            containerWidth,
            viewportWidth,
            cellLeftInContainer: cellLeftRel,
          });
          return (
          <textarea
            ref={inputRef}
            rows={1}
            data-grid-inline-editor="true"
            value={editingValue}
            onChange={(e) => onEditValueChange(e.target.value, e.target.selectionStart ?? e.target.value.length)}
            onClick={(e) => {
              e.stopPropagation();
              onInlineCursorChange(e.currentTarget.selectionStart ?? editingValue.length);
            }}
            onKeyUp={(e) => {
              onInlineCursorChange(e.currentTarget.selectionStart ?? editingValue.length);
            }}
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'F4' && editingValue.startsWith('=')) {
                e.preventDefault();
                const caret = e.currentTarget.selectionStart ?? editingValue.length;
                const cycled = setRefAbsolutismModeAtCursor(editingValue, caret, 'cycle');
                if (cycled.changed) {
                  onEditValueChange(cycled.nextFormula, cycled.nextCursor);
                  requestAnimationFrame(() => {
                    try {
                      inputRef.current?.setSelectionRange(cycled.nextCursor, cycled.nextCursor);
                    } catch {
                      // ignore
                    }
                  });
                }
                return;
              }
              if (hasInlineSuggestions && onInlineAutocompleteKeyDown && onInlineAutocompleteKeyDown(e.key)) {
                e.preventDefault();
                return;
              }
              if (e.key === 'Enter' && e.altKey) {
                e.preventDefault();
                const el = e.currentTarget;
                const start = el.selectionStart ?? editingValue.length;
                const end = el.selectionEnd ?? start;
                const nextVal = `${editingValue.slice(0, start)}\n${editingValue.slice(end)}`;
                const nextCaret = start + 1;
                onEditValueChange(nextVal, nextCaret);
                requestAnimationFrame(() => {
                  try {
                    inputRef.current?.setSelectionRange(nextCaret, nextCaret);
                  } catch {
                    // ignore
                  }
                });
                return;
              }
              if (e.key === 'Enter') {
                e.preventDefault();
                skipNextBlurRef.current = true;
                onCommitInlineEdit(cellId, editingValue, e.shiftKey ? 'up' : 'down');
              } else if (e.key === 'Tab') {
                e.preventDefault();
                skipNextBlurRef.current = true;
                onCommitInlineEdit(cellId, editingValue, e.shiftKey ? 'left' : 'right');
              } else if (e.key === 'Escape') {
                e.preventDefault();
                skipNextBlurRef.current = true;
                onCancelInlineEdit();
              }
            }}
            onBlur={(e) => {
              if (skipNextBlurRef.current) {
                skipNextBlurRef.current = false;
                return;
              }
              const nextTarget = e.relatedTarget as HTMLElement | null;
              if (nextTarget?.closest('[data-formula-quickfix="true"], [data-autocomplete-list="true"]')) {
                requestAnimationFrame(() => inputRef.current?.focus());
                return;
              }
              if (
                nextTarget?.closest(
                  '[data-formulabar-commit="true"], [data-formulabar-cancel="true"], [data-formulabar-fx="true"], [data-formulabar-multipick="true"], [data-ref-lock-cycle="true"], [data-ref-lock-menu-trigger="true"]'
                )
              ) {
                return;
              }
              if (nextTarget?.closest('[data-formulabar-input="true"], [data-formulabar-expand="true"]') && onHandoffToFormulaBar) {
                skipNextBlurRef.current = true;
                onHandoffToFormulaBar();
                return;
              }
              if (isIncompleteFormula(editingValue)) {
                const hasBlockingOverlay = Boolean(
                  document.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"], [role="menu"], [role="listbox"], [data-dropdown-portal="true"]')
                );
                onIncompleteFormulaBlur?.(cellId);
                if (!hasBlockingOverlay) {
                  requestAnimationFrame(() => {
                    inputRef.current?.focus();
                  });
                }
                return;
              }
              onCommitInlineEdit(cellId, editingValue);
            }}
            className={cn(
              'absolute top-0 min-w-full z-[80] bg-[var(--lt-grid-bg)] text-[var(--lt-text-primary)] px-1.5 py-0.5 outline-none ring-2 shadow-md rounded-[2px] resize-none leading-tight overflow-auto whitespace-pre-wrap break-words',
              guardHighlight ? 'ring-amber-500' : 'ring-[var(--lt-accent)]'
            )}
            style={{
              fontFamily: style.fontFamily || '"DM Sans", "Plus Jakarta Sans", system-ui, sans-serif',
              fontSize: `${editorBox.fontSizePx}px`,
              fontWeight: style.bold ? '700' : '400',
              fontStyle: style.italic ? 'italic' : 'normal',
              textAlign: style.align === 'center' || style.align === 'centerAcross' ? 'center' : style.align === 'right' ? 'right' : 'left',
              fontVariantNumeric: 'tabular-nums',
              minHeight: '100%',
              height: `${editorBox.heightPx}px`,
              width: `${editorBox.widthPx}px`,
              maxWidth: `${editorBox.maxWidthPx}px`,
              ...editorBox.horizontalStyles,
            }}
          />
          );
        })() : sparklineConfig ? (
          <div className="relative z-0 w-full h-full flex items-center justify-center">
            <SparklineCell config={sparklineConfig} cells={cells} />
          </div>
        ) : parsedImage && safeImageUrl && !imgFailed ? (
          <div className="relative z-[6] w-full h-full flex items-center justify-center overflow-hidden">
            <img
              src={safeImageUrl}
              alt={parsedImage.alt || 'Cell image'}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setImgFailed(true)}
              className={cn(
                parsedImage.sizing === 1
                  ? 'w-full h-full object-fill'
                  : parsedImage.sizing === 2
                  ? 'object-none max-w-none max-h-none'
                  : parsedImage.sizing === 3
                  ? 'max-w-none max-h-none'
                  : 'max-w-full max-h-full object-contain'
              )}
              style={
                parsedImage.sizing === 3 && parsedImage.width && parsedImage.height
                  ? { width: `${Math.round(parsedImage.width * metrics.scale)}px`, height: `${Math.round(parsedImage.height * metrics.scale)}px` }
                  : undefined
              }
            />
          </div>
        ) : parsedImage ? (
          <div className="relative z-[6] w-full h-full flex items-center px-1 text-[11px] text-slate-400 italic truncate">
            {parsedImage.alt || 'Image'}
          </div>
        ) : cellData?.isCheckbox ? (
          <div className="relative z-10 w-full h-full flex items-center justify-center">
            <input
              type="checkbox"
              checked={String(cellData.value).toUpperCase() === 'TRUE'}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => {
                if (isCellLocked) {
                  onBlockedProtectedCell?.(cellId);
                  return;
                }
                onCellChange(cellId, e.target.checked ? 'TRUE' : 'FALSE');
              }}
              aria-label={`Checkbox ${cellId}`}
              className="accent-blue-600 rounded border-slate-300 cursor-pointer"
              style={{ width: metrics.checkboxSizePx, height: metrics.checkboxSizePx }}
            />
          </div>
        ) : (
          <div
            dir={style.textDirection === 'rtl' ? 'rtl' : style.textDirection === 'ltr' ? 'ltr' : undefined}
            className={cn(
              'relative z-[6] w-full flex min-w-0',
              style.wrapText || isRemoteLiveEditing ? 'min-h-full whitespace-pre-wrap break-words' : 'h-full items-center',
              isRemoteLiveEditing && 'bg-blue-50/75 text-blue-900 rounded-[2px] px-0.5 ring-1 ring-blue-300/80'
            )}
            style={{
              alignItems: resolvedAlignItems,
              justifyContent: resolvedJustify,
              textAlign:
                style.align === 'center' || style.align === 'centerAcross'
                  ? 'center'
                  : style.align === 'right'
                  ? 'right'
                  : style.align === 'justify' || style.align === 'distributed'
                  ? 'justify'
                  : 'left'
            }}
          >
            {cfEntry?.iconSet && !isRemoteLiveEditing && (
              <span
                aria-hidden="true"
                data-cf-iconset={cfEntry.iconSet.style}
                data-cf-tier={cfEntry.iconSet.tier}
                data-preserve-fill="true"
                className="inline-flex items-center justify-center shrink-0 mr-1.5"
              >
                <svg width={12} height={12} viewBox="0 0 16 16" fill="none">
                  {cfEntry.iconSet.style === 'arrows' && cfEntry.iconSet.tier === 'high' && (
                    <path d="M8 2L14 9H10.5V14H5.5V9H2L8 2Z" fill="#16a34a" />
                  )}
                  {cfEntry.iconSet.style === 'arrows' && cfEntry.iconSet.tier === 'mid' && (
                    <path d="M14 8L7 2.5V6H2V10H7V13.5L14 8Z" fill="#eab308" />
                  )}
                  {cfEntry.iconSet.style === 'arrows' && cfEntry.iconSet.tier === 'low' && (
                    <path d="M8 14L2 7H5.5V2H10.5V7H14L8 14Z" fill="#dc2626" />
                  )}
                  {cfEntry.iconSet.style === 'trafficLights' && (
                    <circle
                      cx="8"
                      cy="8"
                      r="5.5"
                      fill={
                        cfEntry.iconSet.tier === 'high'
                          ? '#22c55e'
                          : cfEntry.iconSet.tier === 'mid'
                          ? '#f59e0b'
                          : '#ef4444'
                      }
                      stroke="#0f172a33"
                      strokeWidth="1"
                    />
                  )}
                  {cfEntry.iconSet.style === 'stars' && (
                    <path
                      d="M8 1.5L10.1 5.8L14.8 6.5L11.4 9.8L12.2 14.5L8 12.3L3.8 14.5L4.6 9.8L1.2 6.5L5.9 5.8L8 1.5Z"
                      fill={
                        cfEntry.iconSet.tier === 'high'
                          ? '#f59e0b'
                          : cfEntry.iconSet.tier === 'mid'
                          ? '#cbd5e1'
                          : 'none'
                      }
                      stroke="#d97706"
                      strokeWidth="1.2"
                    />
                  )}
                  {cfEntry.iconSet.style === 'signalDots' && (
                    <>
                      <rect x="2" y="10" width="3" height="4" rx="0.8" fill="#2563eb" />
                      <rect
                        x="6.5"
                        y="6"
                        width="3"
                        height="8"
                        rx="0.8"
                        fill={cfEntry.iconSet.tier === 'low' ? '#cbd5e1' : '#2563eb'}
                      />
                      <rect
                        x="11"
                        y="2"
                        width="3"
                        height="12"
                        rx="0.8"
                        fill={cfEntry.iconSet.tier === 'high' ? '#2563eb' : '#cbd5e1'}
                      />
                    </>
                  )}
                </svg>
              </span>
            )}
            {safeHref && !isRemoteLiveEditing ? (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="text-blue-600 underline hover:text-blue-800 max-w-full overflow-hidden text-ellipsis whitespace-nowrap inline-flex items-center gap-1"
              >
                <span className="truncate">{displayValue || cellData?.link}</span>
              </a>
            ) : (
              <span
                className={cn(
                  'min-w-0',
                  !style.wrapText && !isRemoteLiveEditing && !verticalText && !hasRotation && 'max-w-full overflow-hidden text-ellipsis whitespace-nowrap',
                  isAccountingUnderline && 'w-full pb-[1px]',
                  style.align === 'fill' && 'block w-full overflow-hidden'
                )}
                style={{
                  ...(isAccountingUnderline
                    ? {
                        borderBottom:
                          effectiveUnderline === 'doubleAccounting'
                            ? '3px double currentColor'
                            : '1px solid currentColor',
                      }
                    : {}),
                  ...(style.script === 'superscript'
                    ? { fontSize: '0.72em', transform: 'translateY(-0.32em)', display: 'inline-block' }
                    : style.script === 'subscript'
                    ? { fontSize: '0.72em', transform: 'translateY(0.24em)', display: 'inline-block' }
                    : {}),
                }}
              >
                {displayValue}
              </span>
            )}
          </div>
        )}

        {safeHref && !isEditing && (
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            title={safeHref}
            className="absolute top-1 right-1 text-blue-600 opacity-70 hover:opacity-100 z-[15]"
          >
            <ExternalLink size={metrics.linkIconSizePx} />
          </a>
        )}

        {/* Column Header Filter Trigger */}
        {showFilter && (
          <button
            ref={filterBtnRef}
            type="button"
            aria-label={`Filter column ${numToChar(colIdx)}`}
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              if (filterBtnRef.current) {
                onOpenFilterMenu(cellId, colIdx, row.id, filterBtnRef.current);
              }
            }}
            className={cn(
              'absolute right-1 top-1/2 -translate-y-1/2 z-[25] flex items-center justify-center rounded border transition-colors',
              activeFilterCellId === cellId || isFilterSet
                ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                : 'bg-white/95 border-slate-300 text-slate-500 hover:border-blue-500 hover:text-blue-600'
            )}
            style={{
              width: metrics.actionBtnSizePx,
              height: metrics.actionBtnSizePx,
            }}
          >
            {isFilterSet ? <FilterIcon size={metrics.filterIconSizePx} /> : <ChevronDown size={metrics.actionIconSizePx} />}
          </button>
        )}

        {/* Data Validation List Dropdown Trigger */}
        {hasListValidation && !showFilter && (
          <>
            <button
              ref={validationBtnRef}
              type="button"
              aria-label={`Validation list for ${cellId}`}
              onMouseDown={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setShowValidationMenu((prev) => !prev);
              }}
              className="absolute right-0.5 top-1/2 -translate-y-1/2 z-[26] flex items-center justify-center rounded bg-blue-50 border border-blue-200 text-blue-600 hover:bg-blue-100 transition-colors"
              style={{
                width: metrics.actionBtnSizePx,
                height: metrics.actionBtnSizePx,
              }}
            >
              <ChevronDown size={metrics.actionIconSizePx} />
            </button>

            {typeof document !== 'undefined' &&
              createPortal(
                <AnimatePresence>
                  {showValidationMenu && valMenuPos && (
                    <motion.div
                      ref={validationMenuRef}
                      role="listbox"
                      data-dropdown-portal="true"
                      onMouseDown={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                      initial={{ opacity: 0, y: valMenuPos.placement === 'top' ? 5 : -5, scale: 0.96 }}
                      animate={valMenuPos.ready ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0 }}
                      exit={{ opacity: 0, y: valMenuPos.placement === 'top' ? 5 : -5, scale: 0.96 }}
                      transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                      className="fixed z-[2010] bg-white border border-slate-200 shadow-xl rounded-xl py-1 flex flex-col overflow-y-auto ring-1 ring-slate-900/5 max-w-[calc(100vw-16px)]"
                      style={{
                        top: valMenuPos.top,
                        bottom: valMenuPos.bottom,
                        left: valMenuPos.left,
                        width: valMenuPos.width ?? 180,
                        maxHeight: valMenuPos.maxHeight,
                        transformOrigin: valMenuPos.transformOrigin,
                        pointerEvents: valMenuPos.ready ? 'auto' : 'none',
                      }}
                    >
                      {listOptions.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            onCellChange(cellId, opt);
                            setShowValidationMenu(false);
                          }}
                          className={cn(
                            'w-full text-left px-3 py-1.5 text-xs transition-colors',
                            String(cellData?.value ?? '') === opt
                              ? 'bg-blue-50 text-blue-700 font-semibold'
                              : 'text-slate-700 hover:bg-blue-50'
                          )}
                        >
                          {opt}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>,
                document.body
              )}
          </>
        )}

        {cellData?.comment && !isEditing && (
          <>
            <div
              className="absolute top-0 right-0 w-0 h-0 border-l-transparent border-t-rose-500 z-[20] cursor-help hover:scale-125 transition-transform"
              style={{
                borderLeftWidth: `${metrics.commentTrianglePx}px`,
                borderTopWidth: `${metrics.commentTrianglePx}px`
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (cellRef.current) setCommentRect(cellRef.current.getBoundingClientRect());
                setIsCommentClicked(!isCommentClicked);
              }}
            />
            <CommentTooltip
              isOpen={Boolean((isHovered || isCommentClicked) && commentRect)}
              text={cellData.comment}
              rect={commentRect}
            />
          </>
        )}
      </div>
    );
  },
  (prev, next) => {
    const colKey = parseInt(next.column.key, 10);
    const rowId = next.row.id;
    const cellId = getCellId(colKey, rowId);

    if (prev.scale !== next.scale) return false;
    if (prev.cells[cellId] !== next.cells[cellId]) return false;
    if (prev.styles !== next.styles) return false;
    if (prev.mergeMap !== next.mergeMap) return false;
    if (prev.validations[cellId] !== next.validations[cellId]) return false;
    if (prev.sparklines[cellId] !== next.sparklines[cellId]) return false;
    if (prev.columnFilters[colKey] !== next.columnFilters[colKey]) return false;
    if (prev.showGridlines !== next.showGridlines) return false;
    if (prev.showFormulas !== next.showFormulas) return false;
    if (prev.isSheetProtected !== next.isSheetProtected) return false;
    if (prev.activeFilterCellId !== next.activeFilterCellId) return false;
    if (prev.activeSpillSourceId !== next.activeSpillSourceId) return false;
    if (prev.freezeLastRowIdx !== next.freezeLastRowIdx) return false;
    if (prev.auditHighlight !== next.auditHighlight) return false;
    if (prev.mergeMap.masters[cellId] && (prev.columnWidths !== next.columnWidths || prev.rowHeights !== next.rowHeights)) {
      return false;
    }

    const wasEditing = prev.editingCellId === cellId;
    const isEditing = next.editingCellId === cellId;
    if (wasEditing !== isEditing) return false;
    if (isEditing && prev.editingValue !== next.editingValue) return false;

    const wasRemoteLive = prev.liveEditCellId === cellId;
    const isRemoteLive = next.liveEditCellId === cellId;
    if (wasRemoteLive !== isRemoteLive) return false;
    if (isRemoteLive && prev.liveEditDraft !== next.liveEditDraft) return false;

    const wasActive = prev.activeCell === cellId;
    const isActive = next.activeCell === cellId;
    if (wasActive !== isActive) return false;

    const wasInSelection = prev.selectionSet.has(cellId);
    const isInSelection = next.selectionSet.has(cellId);
    if (wasInSelection !== isInSelection) return false;

    const wasInFill = prev.fillSet.has(cellId);
    const isInFill = next.fillSet.has(cellId);
    if (wasInFill !== isInFill) return false;

    if (prev.isFilling !== next.isFilling) return false;
    if (prev.isTouch !== next.isTouch) return false;
    if (prev.isFormulaPointingEnabled !== next.isFormulaPointingEnabled) return false;
    if (isEditing && prev.guardHighlight !== next.guardHighlight) return false;
    if (isEditing && prev.hasInlineSuggestions !== next.hasInlineSuggestions) return false;
    if (isEditing && (prev.viewportWidth !== next.viewportWidth || prev.containerWidth !== next.containerWidth)) return false;
    if (isEditing && (prev.columnWidths !== next.columnWidths || prev.rowHeights !== next.rowHeights)) return false;

    const leftId = colKey > 0 ? getCellId(colKey - 1, rowId) : null;
    const topId = rowId > 0 ? getCellId(colKey, rowId - 1) : null;
    const rightId = getCellId(colKey + 1, rowId);
    const bottomId = getCellId(colKey, rowId + 1);
    if (leftId && prev.cells[leftId]?.styleId !== next.cells[leftId]?.styleId) return false;
    if (topId && prev.cells[topId]?.styleId !== next.cells[topId]?.styleId) return false;
    if (prev.cells[rightId]?.styleId !== next.cells[rightId]?.styleId) return false;
    if (prev.cells[bottomId]?.styleId !== next.cells[bottomId]?.styleId) return false;

    return true;
  }
);

const Grid: React.FC<GridProps> = ({
  size,
  cells,
  styles,
  merges,
  validations,
  activeCell,
  selectionRange,
  columnWidths,
  rowHeights,
  hiddenRows = [],
  columnFilters = {},
  sparklines = {},
  conditionalFormats = [],
  charts = [],
  centerActiveCell,
  scale = 1,
  showGridlines = true,
  showFormulas = false,
  freezeHeaderRow = false,
  freezePanes,
  auditHighlight = null,
  onSelectAll,
  onCellClick,
  onCellChange,
  onNavigate,
  onEnterOrTabNavigate,
  onJumpToEdge,
  onCellDoubleClick,
  onColumnResize,
  onRowResize,
  onSelectionDrag,
  onExpandGrid,
  onZoom,
  onFill,
  onAutoFit,
  onAutoFitRow,
  onScrollToActiveCell,
  onMoveCells,
  onContextMenu,
  onApplyColumnFilter,
  onSortColumn,
  onUpdateChart,
  onDeleteChart,
  onCopy,
  onCut,
  onPaste,
  hasClipboard = false,
  onAutoSum,
  onClearSelection,
  suppressTouchSelectionBar = false,
  formulaSession,
  onFormulaSessionChange,
  onFormulaPointRange,
  activeSheetName = 'Budget 2024',
  isExternalEditBlocking = false,
  liveEdit = null,
  onLiveEditChange,
  onHandoffToFormulaBar,
  onIncompleteFormulaBlur,
  guardPulseCount = 0,
  onMerge,
  onToggleStyle,
  onApplyBorder,
  isSheetProtected = false,
  onBlockedProtectedCell,
  sheetId,
  previewRevisionId = null,
}: GridProps & {
  onFormulaSessionChange?: any;
  onFormulaPointRange?: any;
  activeSheetName?: string;
  isExternalEditBlocking?: boolean;
  liveEdit?: any;
  onLiveEditChange?: any;
  onHandoffToFormulaBar?: any;
  onIncompleteFormulaBlur?: any;
  guardPulseCount?: number;
  onMerge?: any;
  onToggleStyle?: any;
  onApplyBorder?: any;
}) => {
  const { isDark } = useTheme();
  const dataGridInstanceKey = `${sheetId || activeSheetName || 'sheet'}:${previewRevisionId || 'live'}`;
  const [isTouch, setIsTouch] = useState(false);
  const [dismissedSelectionKey, setDismissedSelectionKey] = useState<string | null>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );
  const [containerHeight, setContainerHeight] = useState<number>(0);
  const [isZoomInteracting, setIsZoomInteracting] = useState(false);
  const lastScaleRef = useRef<number>(scale);
  const lastAutoExpandRowsRef = useRef<number>(-1);
  const gridRef = useRef<DataGridHandle>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [domSelectionRect, setDomSelectionRect] = useState<DomSelectionRect | null>(null);
  const [formulaRefBoxes, setFormulaRefBoxes] = useState<
    Array<{ span: FormulaReferenceSpan; top: number; left: number; width: number; height: number }>
  >([]);

  const [editingCellId, setEditingCellId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState<string>('');
  const inlineInitialValueRef = useRef<string>('');
  const observedGridLiveEditForCellRef = useRef<string | null>(null);
  const [showGridGuardHighlight, setShowGridGuardHighlight] = useState(false);
  const inlineCursorRef = useRef<number>(0);
  const [inlineCursorPos, setInlineCursorPos] = useState<number>(0);
  const [inlineSuggestions, setInlineSuggestions] = useState<string[]>([]);
  const [inlineSelectedIndex, setInlineSelectedIndex] = useState<number>(0);
  const [inlineTriggerToken, setInlineTriggerToken] = useState<{ start: number; end: number; text: string } | null>(null);
  const [inlineAcPosition, setInlineAcPosition] = useState<{ top: number; left: number } | null>(null);
  const [inlineEditorRect, setInlineEditorRect] = useState<{ top: number; left: number; bottom: number; width: number } | null>(null);

  const [isFilling, setIsFilling] = useState(false);
  const [fillStartRange, setFillStartRange] = useState<string[] | null>(null);
  const [fillTargetRange, setFillTargetRange] = useState<string[] | null>(null);
  const [fillPreviewRect, setFillPreviewRect] = useState<DomSelectionRect | null>(null);
  const [fillSeriesKeyActive, setFillSeriesKeyActive] = useState(false);
  const isFillingRef = useRef(false);
  const fillStartRangeRef = useRef<string[] | null>(null);
  const fillTargetRangeRef = useRef<string[] | null>(null);
  const fillSeriesKeyRef = useRef(false);
  const fillAxisLockRef = useRef<AutoFillAxis | null>(null);
  const fillStartXYRef = useRef<{ x: number; y: number } | null>(null);
  const fillTargetKeyRef = useRef<string>('');
  const lastFillPointerRef = useRef<{ x: number; y: number; ctrlKey: boolean } | null>(null);
  const [lastFillAction, setLastFillAction] = useState<{
    source: CellId[];
    target: CellId[];
    mode: AutoFillMode;
  } | null>(null);
  const [showFillOptionsMenu, setShowFillOptionsMenu] = useState(false);

  const [resizingHandle, setResizingHandle] = useState<'tl' | 'tr' | 'bl' | 'br' | null>(null);
  const resizeAnchorRef = useRef<string | null>(null);
  const lastResizeTargetRef = useRef<string | null>(null);
  const lastPointAtRef = useRef<number>(0);

  const [isMouseDragging, setIsMouseDragging] = useState(false);
  const [movingState, setMovingState] = useState<{
    rowSpan: number;
    colSpan: number;
    offsetRow: number;
    offsetCol: number;
    targetStartId: string;
    targetEndId: string;
  } | null>(null);
  const [movePreviewRect, setMovePreviewRect] = useState<DomSelectionRect | null>(null);
  const [headerDrag, setHeaderDrag] = useState<{ type: 'col' | 'row'; anchorIdx: number } | null>(null);
  const [headerResize, setHeaderResize] = useState<
    | { type: 'col'; colChar: string; startX: number; startSize: number }
    | { type: 'row'; rowId: number; startY: number; startSize: number }
    | null
  >(null);
  const lastHeaderTapRef = useRef<{ key: string; time: number }>({ key: '', time: 0 });
  const headerMouseHandledRef = useRef<string | null>(null);
  const touchTapRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    cellId: string | null;
    moved: boolean;
  } | null>(null);

  const [scrollPos, setScrollPos] = useState({ left: 0, top: 0 });
  const [isScrolling, setIsScrolling] = useState(false);
  const scrollTimeout = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Column Filter Popover State
  const [activeFilterMenu, setActiveFilterMenu] = useState<{
    cellId: string;
    colIdx: number;
    rowIdx: number;
    open: boolean;
  } | null>(null);
  const activeFilterAnchorRef = useRef<HTMLElement | null>(null);

  const handleOpenFilterMenu = useCallback(
    (cellId: string, colIdx: number, rowIdx: number, anchorEl: HTMLElement) => {
      activeFilterAnchorRef.current = anchorEl;
      setActiveFilterMenu((prev) =>
        prev?.cellId === cellId && prev.open ? { ...prev, open: false } : { cellId, colIdx, rowIdx, open: true }
      );
    },
    []
  );

  const mergeMap = useMemo(() => buildMergeMap(merges), [merges]);
  const hiddenRowSet = useMemo(() => new Set(hiddenRows), [hiddenRows]);
  const evaluatedCFMap = useMemo(
    () => evaluateSheetConditionalFormats(cells, conditionalFormats),
    [cells, conditionalFormats]
  );

  // Synchronize external updates back to inline grid editor (when formula pointing updates draft)
  // Also closes grid inline editor smoothly if committed/cancelled externally or handed off
  useLayoutEffect(() => {
    if (!editingCellId) {
      observedGridLiveEditForCellRef.current = null;
      return;
    }

    if (liveEdit && liveEdit.source === 'grid' && liveEdit.cellId === editingCellId) {
      observedGridLiveEditForCellRef.current = editingCellId;
    } else if (
      (liveEdit && liveEdit.source !== 'grid') ||
      (observedGridLiveEditForCellRef.current === editingCellId && !liveEdit)
    ) {
      observedGridLiveEditForCellRef.current = null;
      setEditingCellId(null);
      setShowGridGuardHighlight(false);
      setInlineSuggestions([]);
      setInlineTriggerToken(null);
      setInlineEditorRect(null);
      return;
    }

    if (!formulaSession || formulaSession.source !== 'grid' || formulaSession.cellId !== editingCellId) {
      return;
    }
    if (formulaSession.draft === editingValue) {
      return;
    }
    setEditingValue(formulaSession.draft);
    onLiveEditChange?.({
      cellId: editingCellId,
      source: 'grid',
      draft: formulaSession.draft,
      initialValue: inlineInitialValueRef.current,
      isDirty: formulaSession.draft !== inlineInitialValueRef.current
    });
    inlineCursorRef.current = formulaSession.cursor;
    setInlineCursorPos(formulaSession.cursor);
    requestAnimationFrame(() => {
      const inputEl = containerRef.current?.querySelector('[data-grid-inline-editor="true"]') as HTMLTextAreaElement | null;
      if (inputEl) {
        if (document.activeElement !== inputEl) inputEl.focus();
        const pos = Math.max(0, Math.min(formulaSession.cursor, formulaSession.draft.length));
        try {
          inputEl.setSelectionRange(pos, pos);
        } catch {
          // ignore detached selection error
        }
      }
    });
  }, [liveEdit, formulaSession, editingCellId, editingValue, onLiveEditChange]);

  const rowsListRef = useRef<{ id: number }[]>([]);
  const inlineSuggestionsCountRef = useRef(0);
  inlineSuggestionsCountRef.current = inlineSuggestions.length;

  const effectiveFreezeRows = useMemo(
    () => Math.max(0, Math.min(Math.max(freezePanes?.rows ?? 0, freezeHeaderRow ? 1 : 0), Math.max(0, size.rows - 1), 20)),
    [freezePanes?.rows, freezeHeaderRow, size.rows]
  );
  const effectiveFreezeCols = useMemo(
    () => Math.max(0, Math.min(freezePanes?.cols ?? 0, Math.max(0, size.cols - 1), 10)),
    [freezePanes?.cols, size.cols]
  );

  const activeSpillSourceId = useMemo(() => {
    if (!activeCell) return null;
    const activeCellData = cells[activeCell];
    if (activeCellData?.spillSource) return activeCellData.spillSource;
    if (activeCellData?.isSpill) return activeCell;
    for (const c of Object.values(cells)) {
      if (c.spillSource === activeCell) return activeCell;
    }
    return null;
  }, [activeCell, cells]);

  const scrollCellIntoView = useCallback(
    (cellId: string) => {
      const coords = parseCellId(cellId);
      if (!coords || !gridRef.current) return;
      const targetColIdx = coords.col + 1;
      const rowsSnapshot = rowsListRef.current;
      const visibleRowIdx = rowsSnapshot.findIndex((r) => r.id === coords.row);
      const scrollRowIdx =
        coords.row < effectiveFreezeRows
          ? 0
          : visibleRowIdx >= 0
          ? visibleRowIdx
          : Math.min(coords.row, Math.max(0, rowsSnapshot.length - 1));
      if (scrollRowIdx >= 0 && targetColIdx < size.cols + 1) {
        try {
          gridRef.current.scrollToCell({ rowIdx: scrollRowIdx, idx: targetColIdx });
        } catch {
          // ignore scrollToCell errors on unmounted grid
        }
      }
    },
    [size.cols, effectiveFreezeRows]
  );

  // Pulse amber outline and keep focus when user tries to leave an unfinished inline Grid edit
  useEffect(() => {
    if (guardPulseCount > 0 && editingCellId) {
      setShowGridGuardHighlight(true);
      const focusEditor = () => {
        const inputEl = containerRef.current?.querySelector('[data-grid-inline-editor="true"]') as HTMLInputElement | null;
        if (inputEl && document.activeElement !== inputEl) {
          inputEl.focus();
        }
      };
      const existing = containerRef.current?.querySelector('[data-grid-inline-editor="true"]');
      let rafId = 0;
      if (!existing) {
        scrollCellIntoView(editingCellId);
        rafId = requestAnimationFrame(() => requestAnimationFrame(focusEditor));
      } else {
        rafId = requestAnimationFrame(focusEditor);
      }
      const timer = setTimeout(() => setShowGridGuardHighlight(false), 1500);
      return () => {
        cancelAnimationFrame(rafId);
        clearTimeout(timer);
      };
    }
  }, [guardPulseCount, editingCellId, scrollCellIntoView]);

  const refreshInlineAssist = useCallback((val: string, cursor: number) => {
    const inputEl = containerRef.current?.querySelector('[data-grid-inline-editor="true"]') as HTMLElement | null;
    if (inputEl) {
      const rect = inputEl.getBoundingClientRect();
      setInlineEditorRect({ top: rect.top, left: rect.left, bottom: rect.bottom, width: rect.width });
    }

    if (!val || !val.startsWith('=')) {
      setInlineSuggestions([]);
      setInlineTriggerToken(null);
      return;
    }

    const tokenCtx = getFunctionAutocompleteToken(val, cursor);
    if (tokenCtx && tokenCtx.matches.length > 0) {
      setInlineSuggestions(tokenCtx.matches);
      setInlineTriggerToken({ start: tokenCtx.start, end: tokenCtx.end, text: tokenCtx.token });
      setInlineSelectedIndex(0);
      if (inputEl) {
        const rect = inputEl.getBoundingClientRect();
        setInlineAcPosition({
          top: rect.bottom + 4,
          left: rect.left
        });
      }
      return;
    }
    setInlineSuggestions([]);
    setInlineTriggerToken(null);
  }, []);

  // Keep inline portal anchors synced to viewport changes, scroll, zoom, and multiline expansion
  useLayoutEffect(() => {
    if (!editingCellId) return;
    const inputEl = containerRef.current?.querySelector('[data-grid-inline-editor="true"]') as HTMLElement | null;
    if (!inputEl) {
      setInlineEditorRect(null);
      return;
    }
    const rect = inputEl.getBoundingClientRect();
    setInlineEditorRect((prev) => {
      if (
        prev &&
        Math.abs(prev.top - rect.top) < 0.5 &&
        Math.abs(prev.left - rect.left) < 0.5 &&
        Math.abs(prev.bottom - rect.bottom) < 0.5 &&
        Math.abs(prev.width - rect.width) < 0.5
      ) {
        return prev;
      }
      return { top: rect.top, left: rect.left, bottom: rect.bottom, width: rect.width };
    });
    if (inlineSuggestionsCountRef.current > 0) {
      setInlineAcPosition({ top: rect.bottom + 4, left: rect.left });
    }
  }, [editingCellId, editingValue, scrollPos, scale, columnWidths, rowHeights, viewportWidth]);

  const handleStartInlineEdit = useCallback(
    (id: string, initialValue?: string) => {
      if (isExternalEditBlocking) {
        onIncompleteFormulaBlur?.(id);
        return;
      }
      const targetStyle = cells[id]?.styleId ? styles[cells[id].styleId!] : undefined;
      if (isCellLockedOnProtectedSheet(isSheetProtected, targetStyle)) {
        onBlockedProtectedCell?.(id);
        return;
      }
      if (!containerRef.current?.querySelector(`[data-cell-id="${id}"]`)) {
        scrollCellIntoView(id);
      }
      const baseline = cells[id]?.raw || '';
      const val = initialValue !== undefined ? initialValue : baseline;
      inlineInitialValueRef.current = baseline;
      observedGridLiveEditForCellRef.current = null;
      setEditingCellId(id);
      setEditingValue(val);
      setShowGridGuardHighlight(false);
      onLiveEditChange?.({
        cellId: id,
        source: 'grid',
        draft: val,
        initialValue: baseline,
        isDirty: val !== baseline
      });
      inlineCursorRef.current = val.length;
      setInlineCursorPos(val.length);
      setInlineSuggestions([]);
      setInlineTriggerToken(null);
      requestAnimationFrame(() => refreshInlineAssist(val, val.length));
      if (val.startsWith('=')) {
        onFormulaSessionChange?.({
          cellId: id,
          draft: val,
          cursor: val.length,
          source: 'grid',
        });
      }
    },
    [isExternalEditBlocking, onIncompleteFormulaBlur, isSheetProtected, cells, styles, onBlockedProtectedCell, scrollCellIntoView, onLiveEditChange, onFormulaSessionChange, refreshInlineAssist]
  );

  const handleInlineValueChange = useCallback(
    (val: string, cursorPos?: number) => {
      setEditingValue(val);
      const nextCursor = cursorPos ?? val.length;
      inlineCursorRef.current = nextCursor;
      setInlineCursorPos(nextCursor);
      refreshInlineAssist(val, nextCursor);
      if (editingCellId) {
        onLiveEditChange?.({
          cellId: editingCellId,
          source: 'grid',
          draft: val,
          initialValue: inlineInitialValueRef.current,
          isDirty: val !== inlineInitialValueRef.current
        });
        if (val.startsWith('=')) {
          onFormulaSessionChange?.({
            cellId: editingCellId,
            draft: val,
            cursor: nextCursor,
            source: 'grid',
          });
        } else if (formulaSession?.source === 'grid') {
          onFormulaSessionChange?.(null);
        }
      }
    },
    [editingCellId, onLiveEditChange, onFormulaSessionChange, formulaSession?.source, refreshInlineAssist]
  );

  const handleInlineCursorChange = useCallback(
    (cursorPos: number) => {
      inlineCursorRef.current = cursorPos;
      setInlineCursorPos(cursorPos);
      refreshInlineAssist(editingValue, cursorPos);
      if (editingCellId && editingValue.startsWith('=')) {
        onFormulaSessionChange?.({
          cellId: editingCellId,
          draft: editingValue,
          cursor: cursorPos,
          source: 'grid',
        });
      }
    },
    [editingCellId, editingValue, onFormulaSessionChange, refreshInlineAssist]
  );

  const applyInlineSuggestion = useCallback(
    (suggestion: string) => {
      if (!inlineTriggerToken || !editingCellId) return;
      const inserted = `${suggestion}(`;
      const before = editingValue.slice(0, inlineTriggerToken.start);
      const after = editingValue.slice(inlineTriggerToken.end);
      const nextVal = before + inserted + after;
      const nextCursor = inlineTriggerToken.start + inserted.length;

      setEditingValue(nextVal);
      inlineCursorRef.current = nextCursor;
      setInlineCursorPos(nextCursor);
      setInlineSuggestions([]);
      setInlineTriggerToken(null);

      onLiveEditChange?.({
        cellId: editingCellId,
        source: 'grid',
        draft: nextVal,
        initialValue: inlineInitialValueRef.current,
        isDirty: nextVal !== inlineInitialValueRef.current,
      });

      onFormulaSessionChange?.({
        cellId: editingCellId,
        draft: nextVal,
        cursor: nextCursor,
        source: 'grid',
      });

      requestAnimationFrame(() => {
        const inputEl = containerRef.current?.querySelector('[data-grid-inline-editor="true"]') as HTMLTextAreaElement | null;
        if (inputEl) {
          inputEl.focus();
          try {
            inputEl.setSelectionRange(nextCursor, nextCursor);
          } catch {
            // ignore
          }
          const rect = inputEl.getBoundingClientRect();
          setInlineEditorRect({ top: rect.top, left: rect.left, bottom: rect.bottom, width: rect.width });
        }
      });
    },
    [inlineTriggerToken, editingCellId, editingValue, onLiveEditChange, onFormulaSessionChange]
  );

  const handleInlineAutocompleteKeyDown = useCallback(
    (key: string): boolean => {
      if (inlineSuggestions.length === 0) return false;
      if (key === 'ArrowDown') {
        setInlineSelectedIndex((i) => (i + 1) % inlineSuggestions.length);
        return true;
      }
      if (key === 'ArrowUp') {
        setInlineSelectedIndex((i) => (i - 1 + inlineSuggestions.length) % inlineSuggestions.length);
        return true;
      }
      if (key === 'Tab' || key === 'Enter') {
        applyInlineSuggestion(inlineSuggestions[inlineSelectedIndex]);
        return true;
      }
      if (key === 'Escape') {
        setInlineSuggestions([]);
        setInlineTriggerToken(null);
        return true;
      }
      return false;
    },
    [inlineSuggestions, inlineSelectedIndex, applyInlineSuggestion]
  );

  const handleCommitInlineEdit = useCallback(
    (id: string, value: string, nextDir?: NavigationDirection) => {
      const finalValue = value.startsWith('=') ? autoCloseFormulaParens(value) : value;
      const accepted = onCellChange(id, finalValue);
      if (accepted === false) {
        setShowGridGuardHighlight(true);
        requestAnimationFrame(() => {
          const inputEl = containerRef.current?.querySelector('[data-grid-inline-editor="true"]') as HTMLTextAreaElement | null;
          if (inputEl) {
            inputEl.focus();
            try {
              inputEl.setSelectionRange(value.length, value.length);
            } catch {
              // ignore
            }
          }
        });
        return;
      }
      observedGridLiveEditForCellRef.current = null;
      setEditingCellId(null);
      setShowGridGuardHighlight(false);
      setInlineSuggestions([]);
      setInlineTriggerToken(null);
      setInlineEditorRect(null);
      onLiveEditChange?.(null);
      onFormulaSessionChange?.(null);
      if (nextDir) {
        if (onEnterOrTabNavigate) {
          onEnterOrTabNavigate(nextDir);
        } else {
          onNavigate(nextDir, false);
        }
      }
    },
    [onCellChange, onEnterOrTabNavigate, onNavigate, onLiveEditChange, onFormulaSessionChange]
  );

  const handleCancelInlineEdit = useCallback(() => {
    observedGridLiveEditForCellRef.current = null;
    setEditingCellId(null);
    setShowGridGuardHighlight(false);
    setInlineSuggestions([]);
    setInlineTriggerToken(null);
    setInlineEditorRect(null);
    onLiveEditChange?.(null);
    onFormulaSessionChange?.(null);
  }, [onLiveEditChange, onFormulaSessionChange]);

  const handleHandoff = useCallback(() => {
    observedGridLiveEditForCellRef.current = null;
    setEditingCellId(null);
    setShowGridGuardHighlight(false);
    setInlineSuggestions([]);
    setInlineTriggerToken(null);
    setInlineEditorRect(null);
    onHandoffToFormulaBar?.();
  }, [onHandoffToFormulaBar]);

  const handleInlineEditEscape = useCallback(() => {
    if (inlineSuggestionsCountRef.current > 0) {
      setInlineSuggestions([]);
      setInlineTriggerToken(null);
      return;
    }
    handleCancelInlineEdit();
  }, [handleCancelInlineEdit]);

  useOverlayLayer({
    isOpen: Boolean(editingCellId),
    onClose: handleInlineEditEscape,
    trapFocus: false,
    restoreFocus: false,
  });

  const inlineActiveFunctionHelp = useMemo(() => {
    if (!editingCellId || !editingValue.startsWith('=')) return null;
    return getActiveFunctionContext(editingValue, inlineCursorPos);
  }, [editingCellId, editingValue, inlineCursorPos]);

  const inlineLivePreview = useMemo(() => {
    if (!editingCellId || !editingValue.startsWith('=')) return null;
    const preview = previewFormulaInHF(editingValue, activeSheetName);
    if (preview && shouldSuppressLiveFormulaError(editingValue, true, preview.isError)) {
      return null;
    }
    return preview;
  }, [editingCellId, editingValue, activeSheetName]);

  const inlineDiagnostics = useMemo(() => {
    if (!editingCellId || !editingValue) return [];
    return filterLiveFormulaDiagnostics(editingValue, { isEditing: true });
  }, [editingCellId, editingValue]);

  // Determine whether clicking/dragging grid cells should point cell/range references into active formula
  const activeFormulaDraft = editingCellId ? editingValue : formulaSession?.draft || '';
  const activeFormulaCursor = editingCellId ? inlineCursorPos : formulaSession?.cursor ?? 0;

  const isFormulaPointingEnabled = useMemo(() => {
    if (editingCellId) {
      return editingValue.startsWith('=') && isFormulaPointContext(editingValue, activeFormulaCursor).canPoint;
    }
    if (formulaSession && (formulaSession.source === 'formulabar' || formulaSession.isPickingOnGrid)) {
      return (
        formulaSession.draft.startsWith('=') &&
        isFormulaPointContext(formulaSession.draft, formulaSession.cursor).canPoint
      );
    }
    return false;
  }, [editingCellId, editingValue, activeFormulaCursor, formulaSession]);

  const formulaReferences = useMemo(
    () => extractFormulaReferences(activeFormulaDraft),
    [activeFormulaDraft]
  );

  // Desktop F2, type-to-edit, and detached-virtualized inline-editor fallback
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const targetTag = target?.tagName;
      const isTargetFormEl =
        Boolean(target?.isContentEditable) ||
        targetTag === 'INPUT' ||
        targetTag === 'TEXTAREA' ||
        targetTag === 'SELECT';

      if (editingCellId) {
        const inlineEl = containerRef.current?.querySelector('[data-grid-inline-editor="true"]') as HTMLTextAreaElement | null;
        if (!inlineEl && !isTargetFormEl) {
          if (e.key === 'Enter' && !e.altKey) {
            e.preventDefault();
            handleCommitInlineEdit(editingCellId, editingValue, e.shiftKey ? 'up' : 'down');
          } else if (e.key === 'Tab') {
            e.preventDefault();
            handleCommitInlineEdit(editingCellId, editingValue, e.shiftKey ? 'left' : 'right');
          } else if (e.key === 'Escape') {
            e.preventDefault();
            handleCancelInlineEdit();
          } else if (e.key === 'F2') {
            e.preventDefault();
            scrollCellIntoView(editingCellId);
            requestAnimationFrame(() => {
              const recovered = containerRef.current?.querySelector('[data-grid-inline-editor="true"]') as HTMLTextAreaElement | null;
              recovered?.focus();
            });
          }
        }
        return;
      }

      if (!activeCell) return;

      const hasOpenOverlayPortal = Boolean(
        document.querySelector(
          '[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"], [role="menu"], [role="listbox"], [data-dropdown-portal="true"]'
        )
      );
      const targetInInteractiveAncestor = Boolean(
        target?.closest(
          'button, a, [role="button"], [role="menuitem"], [role="option"], [role="tab"], [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-dropdown-portal="true"]'
        )
      );

      const blocked = isGridKeydownBlocked({
        isEditingCell: Boolean(editingCellId),
        isExternalEditBlocking,
        key: e.key,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        targetTagName: targetTag,
        targetIsContentEditable: Boolean(target?.isContentEditable),
        targetInInteractiveAncestor,
        hasOpenOverlayPortal,
        activeCellIsCheckbox: Boolean(cells[activeCell]?.isCheckbox),
      });
      if (blocked) return;

      if (e.key === 'F2') {
        e.preventDefault();
        handleStartInlineEdit(activeCell);
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        handleStartInlineEdit(activeCell, e.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeCell,
    cells,
    editingCellId,
    editingValue,
    isExternalEditBlocking,
    handleStartInlineEdit,
    handleCommitInlineEdit,
    handleCancelInlineEdit,
    scrollCellIntoView,
  ]);

  const handleScroll = useCallback(
    (event: React.UIEvent<HTMLDivElement>) => {
      const { scrollTop, scrollHeight, clientHeight, scrollLeft, scrollWidth, clientWidth } = event.currentTarget;

      setScrollPos({ left: scrollLeft, top: scrollTop });
      setIsScrolling(true);
      if (scrollTimeout.current) clearTimeout(scrollTimeout.current);
      scrollTimeout.current = setTimeout(() => setIsScrolling(false), 150);

      if (scrollHeight - scrollTop - clientHeight < 200) onExpandGrid?.('row');
      if (scrollWidth - scrollLeft - clientWidth < 200) onExpandGrid?.('col');
    },
    [onExpandGrid]
  );

  const selectionBounds = useMemo(() => {
    if (!selectionRange || selectionRange.length === 0) return null;
    const pFirst = parseCellId(selectionRange[0]);
    const pLast = parseCellId(selectionRange[selectionRange.length - 1]);
    if (!pFirst || !pLast) return null;
    return {
      minRow: Math.min(pFirst.row, pLast.row),
      maxRow: Math.max(pFirst.row, pLast.row),
      minCol: Math.min(pFirst.col, pLast.col),
      maxCol: Math.max(pFirst.col, pLast.col)
    };
  }, [selectionRange]);

  const scrollNearEdge = useCallback((clientX: number, clientY: number) => {
    const gridEl = gridRef.current?.element;
    if (!gridEl) return false;
    const rect = gridEl.getBoundingClientRect();
    const EDGE = isTouch ? 52 : 40;
    const SPEED = isTouch ? 14 : 16;
    const metrics = getScaledGridMetrics(scale, DEFAULT_ROW_HEIGHT);
    const topInset = metrics.headerRowHeightPx + 4;
    const leftInset = metrics.rowHeaderWidthPx + 2;
    let dx = 0;
    let dy = 0;
    if (clientY < rect.top + topInset + EDGE) dy = -SPEED;
    else if (clientY > rect.bottom - EDGE) dy = SPEED;
    if (clientX < rect.left + leftInset + EDGE) dx = -SPEED;
    else if (clientX > rect.right - EDGE) dx = SPEED;
    if (dx !== 0 || dy !== 0) {
      gridEl.scrollBy(dx, dy);
      return true;
    }
    return false;
  }, [isTouch, scale]);

  const activePointTargetSpan = useMemo(() => {
    if (!isFormulaPointingEnabled && !formulaSession?.isPickingOnGrid) return null;
    const target = getReferenceTargetAtCursor(
      activeFormulaDraft,
      activeFormulaCursor,
      formulaSession ?? undefined
    );
    if (target && (!target.sheetName || target.sheetName === activeSheetName)) {
      return target;
    }
    const sameSheetSpans = formulaReferences.filter(
      (s) => !s.sheetName || s.sheetName === activeSheetName
    );
    return sameSheetSpans.length > 0 ? sameSheetSpans[sameSheetSpans.length - 1] : null;
  }, [
    isFormulaPointingEnabled,
    formulaSession,
    activeFormulaDraft,
    activeFormulaCursor,
    formulaReferences,
    activeSheetName,
  ]);

  const handlePointCellFallback = useCallback(
    (cellId: string, opts: { shift: boolean; multi: boolean }) => {
      if (!isFormulaPointingEnabled || !onFormulaPointRange) return;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - lastPointAtRef.current < 90) return;
      lastPointAtRef.current = now;

      if (opts.shift && activePointTargetSpan) {
        const anchorId = getCellId(activePointTargetSpan.minCol, activePointTargetSpan.minRow);
        onFormulaPointRange(anchorId, cellId, true, { multi: false });
        return;
      }
      onFormulaPointRange(cellId, cellId, true, { multi: opts.multi });
    },
    [isFormulaPointingEnabled, onFormulaPointRange, activePointTargetSpan]
  );

  // Gesture handling for desktop mouse interaction (Selection & Excel-Style Formula Pointing)
  // Touch interactions use native browser scrolling plus clean tap-after-distance detection so scrolling never picks accidentally.
  const bindGridGestures = useDrag(
    (state) => {
      const {
        event,
        first,
        down,
        last,
        xy: [x, y],
        memo
      } = state;

      if (
        event.target instanceof Element &&
        (event.target.closest('.fill-handle') ||
          event.target.closest('.selection-handle') ||
          event.target.closest('[data-selection-border="true"]') ||
          event.target.closest('[data-touch-selection-bar="true"]') ||
          event.target.closest('[data-grid-inline-editor="true"]') ||
          event.target.closest('[data-chart-id]') ||
          event.target.closest('[role="columnheader"]') ||
          event.target.closest('[data-row-header]'))
      ) {
        return;
      }
      if (resizingHandle || movingState || headerDrag) return;

      if (first) {
        const el = document.elementFromPoint(x, y);
        const cellEl = el?.closest('[data-cell-id]');
        if (cellEl) {
          const id = cellEl.getAttribute('data-cell-id')!;
          setIsMouseDragging(true);
          if (isFormulaPointingEnabled && onFormulaPointRange) {
            lastPointAtRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
            if (state.shiftKey && activePointTargetSpan) {
              const anchorId = getCellId(activePointTargetSpan.minCol, activePointTargetSpan.minRow);
              onFormulaPointRange(anchorId, id, false, { multi: false });
              return { startId: anchorId, lastId: id, isPointing: true, multi: false };
            }
            const multi = Boolean(state.ctrlKey || state.metaKey);
            onFormulaPointRange(id, id, false, { multi });
            return { startId: id, lastId: id, isPointing: true, multi };
          }
          onCellClick(id, state.shiftKey);
          return { startId: id, lastId: id, isPointing: false };
        }
        return null;
      }

      if (down && memo?.startId) {
        scrollNearEdge(x, y);
        const el = document.elementFromPoint(x, y);
        const cellEl = el?.closest('[data-cell-id]');
        if (cellEl) {
          const id = cellEl.getAttribute('data-cell-id')!;
          if (memo.isPointing && onFormulaPointRange) {
            if (id !== memo.lastId) {
              memo.lastId = id;
              lastPointAtRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
              onFormulaPointRange(memo.startId, id, false);
            }
          } else if (id !== memo.startId && onSelectionDrag) {
            onSelectionDrag(memo.startId, id);
          }
        }
      }

      if (last) {
        setIsMouseDragging(false);
        if (memo?.isPointing && onFormulaPointRange) {
          lastPointAtRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
          onFormulaPointRange(memo.startId, memo.lastId || memo.startId, true);
        }
      }
    },
    {
      pointer: { keys: false },
      preventScroll: true,
      enabled: !isTouch && !resizingHandle && !movingState && !headerDrag && !headerResize && (!editingCellId || isFormulaPointingEnabled)
    }
  );

  useLayoutEffect(() => {
    const checkViewport = () => {
      setIsTouch(window.matchMedia('(pointer: coarse)').matches);
      setViewportWidth(window.innerWidth);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        setIsTouch(true);
      } else if (e.pointerType === 'mouse' && !window.matchMedia('(pointer: coarse)').matches) {
        setIsTouch(false);
      }
    };
    checkViewport();
    window.addEventListener('resize', checkViewport);
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    let ro: ResizeObserver | null = null;
    const el = containerRef.current;
    if (el) {
      const measure = () => {
        const nextH = Math.round(el.clientHeight || el.getBoundingClientRect().height);
        const nextW = Math.round(el.clientWidth || el.getBoundingClientRect().width);
        if (nextH > 0) setContainerHeight((prev) => (Math.abs(prev - nextH) >= 1 ? nextH : prev));
        if (nextW > 0) setViewportWidth((prev) => (Math.abs(prev - nextW) >= 1 ? nextW : prev));
      };
      measure();
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver((entries) => {
          const entry = entries[0];
          if (!entry) return;
          const nextH = Math.round(entry.contentRect.height);
          const nextW = Math.round(entry.contentRect.width);
          if (nextH > 0) {
            setContainerHeight((prev) => (Math.abs(prev - nextH) >= 1 ? nextH : prev));
          }
          if (nextW > 0) {
            setViewportWidth((prev) => (Math.abs(prev - nextW) >= 1 ? nextW : prev));
          }
        });
        ro.observe(el);
      }
    }

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', checkViewport);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);

  useEffect(() => {
    setScrollPos({ left: 0, top: 0 });
    setDomSelectionRect(null);
    const rafId = requestAnimationFrame(() => {
      const gridEl = gridRef.current?.element;
      if (gridEl) {
        gridEl.scrollTop = 0;
        gridEl.scrollLeft = 0;
      }
      const cEl = containerRef.current;
      if (cEl) {
        const nextH = Math.round(cEl.clientHeight || cEl.getBoundingClientRect().height);
        if (nextH > 0) setContainerHeight((prev) => (Math.abs(prev - nextH) >= 1 ? nextH : prev));
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [dataGridInstanceKey]);

  // Column & Row Header Border Drag Resize
  useEffect(() => {
    if (!headerResize) return;
    let rafId = 0;
    let pendingSize: number | null = null;

    const flushResize = () => {
      rafId = 0;
      if (pendingSize === null) return;
      if (headerResize.type === 'col') {
        onColumnResize(headerResize.colChar, pendingSize);
      } else {
        onRowResize(headerResize.rowId, pendingSize);
      }
      pendingSize = null;
    };

    const onMove = (e: PointerEvent) => {
      e.preventDefault();
      if (headerResize.type === 'col') {
        const delta = (e.clientX - headerResize.startX) / scale;
        pendingSize = Math.max(40, Math.min(600, Math.round(headerResize.startSize + delta)));
      } else {
        const delta = (e.clientY - headerResize.startY) / scale;
        pendingSize = Math.max(20, Math.min(400, Math.round(headerResize.startSize + delta)));
      }
      if (!rafId) {
        rafId = requestAnimationFrame(flushResize);
      }
    };

    const onUp = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        flushResize();
      }
      setHeaderResize(null);
    };

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [headerResize, scale, onColumnResize, onRowResize]);

  const selectColumnsRange = useCallback(
    (colA: number, colB: number, isFinal: boolean = true) => {
      const minC = Math.max(0, Math.min(colA, colB));
      const maxC = Math.min(size.cols - 1, Math.max(colA, colB));
      const startId = getCellId(minC, 0);
      const endId = getCellId(maxC, size.rows - 1);
      if (isFormulaPointingEnabled && onFormulaPointRange) {
        onFormulaPointRange(startId, endId, isFinal);
      } else if (onSelectionDrag) {
        onSelectionDrag(startId, endId);
      } else {
        onCellClick(startId, false);
      }
    },
    [size.cols, size.rows, isFormulaPointingEnabled, onFormulaPointRange, onSelectionDrag, onCellClick]
  );

  const selectRowsRange = useCallback(
    (rowA: number, rowB: number, isFinal: boolean = true) => {
      const minR = Math.max(0, Math.min(rowA, rowB));
      const maxR = Math.min(size.rows - 1, Math.max(rowA, rowB));
      const startId = getCellId(0, minR);
      const endId = getCellId(size.cols - 1, maxR);
      if (isFormulaPointingEnabled && onFormulaPointRange) {
        onFormulaPointRange(startId, endId, isFinal);
      } else if (onSelectionDrag) {
        onSelectionDrag(startId, endId);
      } else {
        onCellClick(startId, false);
      }
    },
    [size.cols, size.rows, isFormulaPointingEnabled, onFormulaPointRange, onSelectionDrag, onCellClick]
  );

  useEffect(() => {
    if (!headerDrag) return;
    const onMove = (e: PointerEvent) => {
      scrollNearEdge(e.clientX, e.clientY);
      const elements = document.elementsFromPoint(e.clientX, e.clientY);
      if (headerDrag.type === 'col') {
        const colEl = elements.find((el) => el.hasAttribute('data-col-header'));
        if (colEl) {
          const idx = parseInt(colEl.getAttribute('data-col-header')!, 10);
          if (!Number.isNaN(idx)) selectColumnsRange(headerDrag.anchorIdx, idx, false);
        }
      } else {
        const rowEl = elements.find((el) => el.hasAttribute('data-row-header'));
        if (rowEl) {
          const idx = parseInt(rowEl.getAttribute('data-row-header')!, 10);
          if (!Number.isNaN(idx)) selectRowsRange(headerDrag.anchorIdx, idx, false);
        }
      }
    };
    const onUp = (e: PointerEvent) => {
      if (isFormulaPointingEnabled && onFormulaPointRange) {
        const elements = document.elementsFromPoint(e.clientX, e.clientY);
        if (headerDrag.type === 'col') {
          const colEl = elements.find((el) => el.hasAttribute('data-col-header'));
          const idx = colEl ? parseInt(colEl.getAttribute('data-col-header')!, 10) : headerDrag.anchorIdx;
          selectColumnsRange(headerDrag.anchorIdx, Number.isNaN(idx) ? headerDrag.anchorIdx : idx, true);
        } else {
          const rowEl = elements.find((el) => el.hasAttribute('data-row-header'));
          const idx = rowEl ? parseInt(rowEl.getAttribute('data-row-header')!, 10) : headerDrag.anchorIdx;
          selectRowsRange(headerDrag.anchorIdx, Number.isNaN(idx) ? headerDrag.anchorIdx : idx, true);
        }
      }
      setHeaderDrag(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [headerDrag, selectColumnsRange, selectRowsRange, scrollNearEdge, isFormulaPointingEnabled, onFormulaPointRange]);

  const selectionSet = useMemo(() => new Set(selectionRange || []), [selectionRange]);
  const fillSet = useMemo(() => new Set(fillTargetRange || []), [fillTargetRange]);
  const activeCoords = useMemo(() => parseCellId(activeCell || ''), [activeCell]);

  const handleMouseEnter = useCallback((_id: string) => {}, []);

  const cellCallbacksRef = useRef({
    onCellClick,
    onCellDoubleClick,
    onCellChange,
    onNavigate,
    onContextMenu,
    onIncompleteFormulaBlur,
    onColumnResize,
    onRowResize,
    onAutoFit,
    onAutoFitRow,
    onEditValueChange: handleInlineValueChange,
    onInlineCursorChange: handleInlineCursorChange,
    onStartInlineEdit: handleStartInlineEdit,
    onCommitInlineEdit: handleCommitInlineEdit,
    onCancelInlineEdit: handleCancelInlineEdit,
    onHandoffToFormulaBar: handleHandoff,
    onInlineAutocompleteKeyDown: handleInlineAutocompleteKeyDown,
    onMouseEnter: handleMouseEnter,
    onPointCellClick: handlePointCellFallback,
    onOpenFilterMenu: handleOpenFilterMenu,
    onBlockedProtectedCell,
  });
  useLayoutEffect(() => {
    cellCallbacksRef.current = {
      onCellClick,
      onCellDoubleClick,
      onCellChange,
      onNavigate,
      onContextMenu,
      onIncompleteFormulaBlur,
      onColumnResize,
      onRowResize,
      onAutoFit,
      onAutoFitRow,
      onEditValueChange: handleInlineValueChange,
      onInlineCursorChange: handleInlineCursorChange,
      onStartInlineEdit: handleStartInlineEdit,
      onCommitInlineEdit: handleCommitInlineEdit,
      onCancelInlineEdit: handleCancelInlineEdit,
      onHandoffToFormulaBar: handleHandoff,
      onInlineAutocompleteKeyDown: handleInlineAutocompleteKeyDown,
      onMouseEnter: handleMouseEnter,
      onPointCellClick: handlePointCellFallback,
      onOpenFilterMenu: handleOpenFilterMenu,
      onBlockedProtectedCell,
    };
  });

  const stableCellClick = useCallback((id: string, isShift: boolean) => cellCallbacksRef.current.onCellClick(id, isShift), []);
  const stableCellDoubleClick = useCallback((id: string) => cellCallbacksRef.current.onCellDoubleClick?.(id), []);
  const stableCellChange = useCallback((id: string, val: string) => cellCallbacksRef.current.onCellChange(id, val), []);
  const stableNavigate = useCallback((dir: NavigationDirection, isShift: boolean) => cellCallbacksRef.current.onNavigate(dir, isShift), []);
  const stableContextMenu = useCallback((e: React.MouseEvent, id: string) => cellCallbacksRef.current.onContextMenu?.(e, id), []);
  const stableIncompleteFormulaBlur = useCallback((id: string) => cellCallbacksRef.current.onIncompleteFormulaBlur?.(id), []);
  const stableEditValueChange = useCallback((val: string, pos?: number) => cellCallbacksRef.current.onEditValueChange(val, pos), []);
  const stableInlineCursorChange = useCallback((pos: number) => cellCallbacksRef.current.onInlineCursorChange(pos), []);
  const stableStartInlineEdit = useCallback((id: string, init?: string) => cellCallbacksRef.current.onStartInlineEdit(id, init), []);
  const stableCommitInlineEdit = useCallback((id: string, val: string, nextDir?: NavigationDirection) => cellCallbacksRef.current.onCommitInlineEdit(id, val, nextDir), []);
  const stableCancelInlineEdit = useCallback(() => cellCallbacksRef.current.onCancelInlineEdit(), []);
  const stableHandoffToFormulaBar = useCallback(() => cellCallbacksRef.current.onHandoffToFormulaBar(), []);
  const stableInlineAutocompleteKeyDown = useCallback((key: string) => cellCallbacksRef.current.onInlineAutocompleteKeyDown(key), []);
  const stableMouseEnter = useCallback((id: string) => cellCallbacksRef.current.onMouseEnter(id), []);
  const stablePointCellClick = useCallback((id: string, opts: { shift: boolean; multi: boolean }) => cellCallbacksRef.current.onPointCellClick(id, opts), []);
  const stableOpenFilterMenu = useCallback((cellId: string, colIdx: number, rowIdx: number, anchorEl: HTMLElement) => cellCallbacksRef.current.onOpenFilterMenu(cellId, colIdx, rowIdx, anchorEl), []);
  const stableBlockedProtectedCell = useCallback((id: string) => cellCallbacksRef.current.onBlockedProtectedCell?.(id), []);

  const topSummaryRows = useMemo(() => {
    if (effectiveFreezeRows <= 0) return undefined;
    const list: { id: number }[] = [];
    for (let r = 0; r < effectiveFreezeRows; r++) {
      if (!hiddenRowSet.has(r)) {
        list.push({ id: r });
      }
    }
    return list.length > 0 ? list : undefined;
  }, [effectiveFreezeRows, hiddenRowSet]);

  const freezeLastRowIdx = useMemo(
    () => (topSummaryRows && topSummaryRows.length > 0 ? topSummaryRows[topSummaryRows.length - 1].id : undefined),
    [topSummaryRows]
  );

  const renderRowHeaderCell = useCallback(
    (rowId: number) => {
      const isRowActive = selectionBounds
        ? rowId >= selectionBounds.minRow && rowId <= selectionBounds.maxRow
        : activeCoords?.row === rowId;
      const currentRowHeight = rowHeights[rowId] || DEFAULT_ROW_HEIGHT;
      return (
        <Tooltip content={`Row ${rowId + 1} — click or drag to select · drag bottom edge or double-click to AutoFit`}>
          <div
            data-row-header={rowId}
            data-freeze-bottom={freezeLastRowIdx !== undefined && rowId === freezeLastRowIdx ? 'true' : undefined}
            className={cn(
              'relative flex items-center justify-center w-full h-full font-semibold select-none cursor-pointer transition-colors duration-150 tabular-nums',
              isRowActive
                ? 'bg-[var(--lt-grid-header-active-bg)] text-[var(--lt-grid-header-active-text)] font-bold'
                : 'bg-[var(--lt-grid-header-bg)] text-[var(--lt-grid-header-text)] hover:bg-[var(--lt-bg-hover)]'
            )}
            style={{ fontSize: `${Math.max(4, Math.round(11 * scale))}px` }}
            onPointerDown={(e) => {
              if ((e.target as Element).closest('[data-row-resize-handle]')) return;
              if (e.pointerType !== 'touch' && e.button === 0) {
                e.stopPropagation();
                const anchor = e.shiftKey && selectionBounds ? selectionBounds.minRow : rowId;
                headerMouseHandledRef.current = `row:${rowId}`;
                setHeaderDrag({ type: 'row', anchorIdx: anchor });
                selectRowsRange(anchor, rowId, false);
              }
            }}
            onClick={(e) => {
              if ((e.target as Element).closest('[data-row-resize-handle]')) return;
              if (headerMouseHandledRef.current === `row:${rowId}`) {
                headerMouseHandledRef.current = null;
                return;
              }
              const anchor = e.shiftKey && selectionBounds ? selectionBounds.minRow : rowId;
              selectRowsRange(anchor, rowId, true);
            }}
          >
            {rowId + 1}
            <div
              data-row-resize-handle={rowId}
              title={`Drag to resize Row ${rowId + 1} · Double-click to AutoFit`}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                if (e.pointerType === 'touch') {
                  const now = Date.now();
                  const key = `row:${rowId}`;
                  if (lastHeaderTapRef.current.key === key && now - lastHeaderTapRef.current.time < 340) {
                    lastHeaderTapRef.current = { key: '', time: 0 };
                    cellCallbacksRef.current.onAutoFitRow?.(rowId);
                    return;
                  }
                  lastHeaderTapRef.current = { key, time: now };
                }
                setHeaderResize({ type: 'row', rowId, startY: e.clientY, startSize: currentRowHeight });
              }}
              onClick={(e) => e.stopPropagation()}
              onDoubleClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                cellCallbacksRef.current.onAutoFitRow?.(rowId);
              }}
              className="absolute left-0 right-0 bottom-0 h-2 cursor-row-resize touch-none z-20 flex items-end justify-center group/resize"
            >
              <span className="h-[2px] w-5 rounded-full bg-transparent group-hover/resize:bg-blue-500 transition-colors" />
            </div>
          </div>
        </Tooltip>
      );
    },
    [activeCoords, selectionBounds, rowHeights, scale, selectRowsRange, freezeLastRowIdx]
  );

  const columns = useMemo((): Column<{ id: number }, { id: number }>[] => {
    return [
      {
        key: 'row-header',
        name: '',
        width: Math.max(12, Math.round(46 * scale)),
        minWidth: 12,
        frozen: true,
        resizable: false,
        renderCell: (props: RenderCellProps<{ id: number }, { id: number }>) => renderRowHeaderCell(props.row.id),
        renderSummaryCell: (props: RenderSummaryCellProps<{ id: number }, { id: number }>) =>
          renderRowHeaderCell(props.row.id),
        renderHeaderCell: () => (
          <div
            className="w-full h-full bg-[var(--lt-grid-header-bg)] flex items-end justify-end p-0.5 cursor-pointer hover:bg-[var(--lt-bg-hover)] transition-colors"
            onClick={() => (onSelectAll ? onSelectAll() : stableCellClick('A1', false))}
          >
            <span className="sr-only">Select all cells</span>
            <svg viewBox="0 0 10 10" className="w-3 h-3 fill-[var(--lt-text-muted)] mr-0.5 mb-0.5" aria-hidden="true">
              <path d="M10 10H0L10 0z" />
            </svg>
          </div>
        )
      },
      ...Array.from({ length: size.cols }, (_, i) => {
        const colChar = numToChar(i);
        const currentColWidth = columnWidths[colChar] || DEFAULT_COL_WIDTH;
        const sharedRendererProps = {
          cells,
          styles,
          mergeMap,
          validations,
          sparklines,
          evaluatedCFMap,
          columnFilters,
          columnWidths,
          rowHeights,
          hiddenRowSet,
          showGridlines,
          showFormulas,
          activeCell,
          selectionSet,
          fillSet,
          isFilling,
          isTouch,
          scale,
          editingCellId,
          editingValue,
          liveEditCellId: liveEdit && liveEdit.source !== 'grid' ? liveEdit.cellId : null,
          liveEditDraft: liveEdit && liveEdit.source !== 'grid' ? liveEdit.draft : '',
          onEditValueChange: stableEditValueChange,
          onInlineCursorChange: stableInlineCursorChange,
          onStartInlineEdit: stableStartInlineEdit,
          onCommitInlineEdit: stableCommitInlineEdit,
          onCancelInlineEdit: stableCancelInlineEdit,
          onHandoffToFormulaBar: stableHandoffToFormulaBar,
          hasInlineSuggestions: inlineSuggestions.length > 0,
          onInlineAutocompleteKeyDown: stableInlineAutocompleteKeyDown,
          onCellDoubleClick: onCellDoubleClick ? stableCellDoubleClick : undefined,
          onCellChange: stableCellChange,
          onNavigate: stableNavigate,
          onMouseEnter: stableMouseEnter,
          onCellClick: stableCellClick,
          onPointCellClick: stablePointCellClick,
          isFormulaPointingEnabled,
          guardHighlight: showGridGuardHighlight,
          onIncompleteFormulaBlur: onIncompleteFormulaBlur ? stableIncompleteFormulaBlur : undefined,
          onContextMenu: onContextMenu ? stableContextMenu : undefined,
          activeFilterCellId: activeFilterMenu?.open ? activeFilterMenu.cellId : null,
          onOpenFilterMenu: stableOpenFilterMenu,
          viewportWidth,
          containerWidth: containerRef.current?.clientWidth || viewportWidth,
          isSheetProtected,
          onBlockedProtectedCell: stableBlockedProtectedCell,
          isDark,
          activeSpillSourceId,
          freezeLastRowIdx,
          auditHighlight,
        };
        const isFrozenCol = i < effectiveFreezeCols;
        const isFreezeColDivider = effectiveFreezeCols > 0 && i === effectiveFreezeCols - 1;
        return {
          key: i.toString(),
          name: colChar,
          frozen: isFrozenCol,
          headerCellClass: isFreezeColDivider ? 'lt-freeze-col-divider' : undefined,
          cellClass: isFreezeColDivider ? 'lt-freeze-col-divider' : undefined,
          resizable: false,
          width: Math.max(18, Math.round(currentColWidth * scale)),
          minWidth: 18,
          renderCell: (props: RenderCellProps<{ id: number }, { id: number }>) => (
            <CustomCellRenderer row={props.row} column={props.column} {...sharedRendererProps} />
          ),
          renderSummaryCell: (props: RenderSummaryCellProps<{ id: number }, { id: number }>) => (
            <CustomCellRenderer row={props.row} column={props.column} {...sharedRendererProps} />
          ),
          renderHeaderCell: (props) => {
            const isColActive = selectionBounds
              ? i >= selectionBounds.minCol && i <= selectionBounds.maxCol
              : activeCoords?.col === i;
            return (
              <Tooltip content={`Column ${props.column.name} — click or drag to select · drag right edge or double-click to AutoFit`}>
                <div
                  data-col-header={i}
                  className={cn(
                    'relative flex items-center justify-center w-full h-full font-semibold cursor-pointer transition-colors duration-150 select-none',
                    isColActive
                      ? 'bg-[var(--lt-grid-header-active-bg)] text-[var(--lt-grid-header-active-text)] font-bold'
                      : 'bg-[var(--lt-grid-header-bg)] text-[var(--lt-grid-header-text)] hover:bg-[var(--lt-bg-hover)]'
                  )}
                  style={{ fontSize: `${Math.max(4, Math.round(12 * scale))}px` }}
                  onPointerDown={(e) => {
                    if ((e.target as Element).closest('[data-col-resize-handle]')) return;
                    if (e.pointerType !== 'touch' && e.button === 0) {
                      e.stopPropagation();
                      const anchor = e.shiftKey && selectionBounds ? selectionBounds.minCol : i;
                      headerMouseHandledRef.current = `col:${i}`;
                      setHeaderDrag({ type: 'col', anchorIdx: anchor });
                      selectColumnsRange(anchor, i, false);
                    }
                  }}
                  onClick={(e) => {
                    if ((e.target as Element).closest('[data-col-resize-handle]')) return;
                    if (headerMouseHandledRef.current === `col:${i}`) {
                      headerMouseHandledRef.current = null;
                      return;
                    }
                    const anchor = e.shiftKey && selectionBounds ? selectionBounds.minCol : i;
                    selectColumnsRange(anchor, i, true);
                  }}
                >
                  {props.column.name}
                  <div
                    data-col-resize-handle={i}
                    title={`Drag to resize Column ${props.column.name} · Double-click to AutoFit`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      if (e.pointerType === 'touch') {
                        const now = Date.now();
                        const key = `col:${i}`;
                        if (lastHeaderTapRef.current.key === key && now - lastHeaderTapRef.current.time < 340) {
                          lastHeaderTapRef.current = { key: '', time: 0 };
                          cellCallbacksRef.current.onAutoFit?.(i);
                          return;
                        }
                        lastHeaderTapRef.current = { key, time: now };
                      }
                      setHeaderResize({ type: 'col', colChar, startX: e.clientX, startSize: currentColWidth });
                    }}
                    onClick={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      cellCallbacksRef.current.onAutoFit?.(i);
                    }}
                    className="absolute top-0 right-0 bottom-0 w-2.5 cursor-col-resize touch-none z-20 flex items-center justify-end group/resize"
                  >
                    <span className="w-[2px] h-4 rounded-full bg-transparent group-hover/resize:bg-blue-500 transition-colors" />
                  </div>
                </div>
              </Tooltip>
            );
          }
        };
      })
    ];
  }, [
    size.cols,
    columnWidths,
    rowHeights,
    cells,
    styles,
    mergeMap,
    validations,
    sparklines,
    columnFilters,
    hiddenRowSet,
    showGridlines,
    showFormulas,
    activeCell,
    selectionSet,
    fillSet,
    isFilling,
    isTouch,
    scale,
    activeCoords,
    selectionBounds,
    editingCellId,
    editingValue,
    liveEdit,
    activeFilterMenu,
    isFormulaPointingEnabled,
    showGridGuardHighlight,
    inlineSuggestions.length,
    onIncompleteFormulaBlur,
    renderRowHeaderCell,
    selectColumnsRange,
    stableCellClick,
    stableCellDoubleClick,
    stableCellChange,
    stableNavigate,
    stableContextMenu,
    stableIncompleteFormulaBlur,
    stableEditValueChange,
    stableInlineCursorChange,
    stableStartInlineEdit,
    stableCommitInlineEdit,
    stableCancelInlineEdit,
    stableHandoffToFormulaBar,
    stableInlineAutocompleteKeyDown,
    stableMouseEnter,
    stableOpenFilterMenu,
    viewportWidth,
    isSheetProtected,
    stableBlockedProtectedCell,
    onCellDoubleClick,
    onContextMenu,
    onSelectAll,
    effectiveFreezeCols,
    activeSpillSourceId,
    freezeLastRowIdx,
    auditHighlight,
  ]);

  const rows = useMemo(() => {
    const out: { id: number }[] = [];
    for (let r = effectiveFreezeRows; r < size.rows; r++) {
      if (!hiddenRowSet.has(r)) {
        out.push({ id: r });
      }
    }
    return out;
  }, [size.rows, hiddenRowSet, effectiveFreezeRows]);

  rowsListRef.current = rows;

  const gridMetrics = getScaledGridMetrics(scale, DEFAULT_ROW_HEIGHT);
  const headerRowHeightPx = gridMetrics.headerRowHeightPx;
  const rowHeaderWidthPx = gridMetrics.rowHeaderWidthPx;
  const defaultRowHeightPx = gridMetrics.defaultRowHeightPx;
  const summaryRowHeightPx = Math.max(
    7,
    Math.round(
      ((topSummaryRows && topSummaryRows.length === 1 ? rowHeights[topSummaryRows[0].id] : undefined) || DEFAULT_ROW_HEIGHT) *
        gridMetrics.scale
    )
  );
  const topSummaryCount = topSummaryRows?.length ?? 0;

  const uniformRowHeightPx = useMemo(() => {
    for (let i = 0; i < rows.length; i++) {
      const h = Math.round((rowHeights[rows[i].id] || DEFAULT_ROW_HEIGHT) * scale);
      if (h !== defaultRowHeightPx) return null;
    }
    return defaultRowHeightPx;
  }, [rows, rowHeights, scale, defaultRowHeightPx]);

  const dynamicRowHeightFn = useCallback(
    (row: { id: number }) => Math.round((rowHeights[row.id] || DEFAULT_ROW_HEIGHT) * scale),
    [rowHeights, scale]
  );

  // Guard against react-data-grid@7.0.0-beta.61 omitting a space between repeat(...) and gridTemplateRows
  // when rowHeight is a function or on internal scroll/zoom re-renders.
  useLayoutEffect(() => {
    const gridEl = gridRef.current?.element;
    if (!gridEl) return;
    const fixGridTemplateRows = () => {
      const raw = gridEl.style.getPropertyValue('grid-template-rows');
      if (!raw) return;
      const normalized = raw.replace(/\)(?=\S)/g, ') ');
      if (normalized !== raw) {
        gridEl.style.setProperty('grid-template-rows', normalized);
      }
    };
    fixGridTemplateRows();
    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => {
      fixGridTemplateRows();
    });
    observer.observe(gridEl, { attributes: true, attributeFilter: ['style'] });
    return () => observer.disconnect();
  }, [rows, rowHeights, scale, effectiveFreezeRows, headerRowHeightPx, dataGridInstanceKey, containerHeight]);

  // Ensure grid rows always cover the full viewport height (e.g. when zoomed out or rows filtered/hidden)
  useEffect(() => {
    if (!onExpandGrid || containerHeight <= 0) return;
    let totalHeight = headerRowHeightPx + topSummaryCount * summaryRowHeightPx;
    for (let i = 0; i < rows.length; i++) {
      totalHeight += Math.round((rowHeights[rows[i].id] || DEFAULT_ROW_HEIGHT) * scale);
      if (totalHeight >= containerHeight + 120) return;
    }
    if (lastAutoExpandRowsRef.current !== size.rows && size.rows < 50000) {
      lastAutoExpandRowsRef.current = size.rows;
      onExpandGrid('row');
    }
  }, [rows, rowHeights, scale, headerRowHeightPx, topSummaryCount, summaryRowHeightPx, containerHeight, size.rows, onExpandGrid]);

  useEffect(() => {
    if (centerActiveCell && activeCell && gridRef.current) {
      const coords = parseCellId(activeCell);
      if (coords) {
        const targetColIdx = coords.col + 1;
        const visibleRowIdx = rows.findIndex((r) => r.id === coords.row);
        const scrollRowIdx =
          coords.row < effectiveFreezeRows
            ? 0
            : visibleRowIdx >= 0
            ? visibleRowIdx
            : Math.min(coords.row, rows.length - 1);

        if (scrollRowIdx >= 0 && targetColIdx < columns.length) {
          const timer = setTimeout(() => {
            if (gridRef.current) {
              try {
                gridRef.current.scrollToCell({ rowIdx: scrollRowIdx, idx: targetColIdx });
              } catch (e) {
                console.warn('Scroll to cell failed:', e);
              }
            }
            if (onScrollToActiveCell) {
              onScrollToActiveCell();
            }
          }, 50);

          return () => clearTimeout(timer);
        }
      }
    }
  }, [centerActiveCell, activeCell, rows, columns.length, effectiveFreezeRows, onScrollToActiveCell]);

  // Active pointed range bounds (tracks the targeted reference span so editing an earlier ref puts handles on THAT ref)
  const activePointBounds = useMemo(() => {
    if (formulaSession?.isPickingOnGrid && activePointTargetSpan) {
      return {
        minRow: activePointTargetSpan.minRow,
        maxRow: activePointTargetSpan.maxRow,
        minCol: activePointTargetSpan.minCol,
        maxCol: activePointTargetSpan.maxCol,
      };
    }
    return null;
  }, [formulaSession?.isPickingOnGrid, activePointTargetSpan]);

  const lastFocusedPointKeyRef = useRef<string>('');
  useEffect(() => {
    if (!formulaSession?.isPickingOnGrid || formulaSession.pointStart === undefined) {
      lastFocusedPointKeyRef.current = '';
      return;
    }
    const focusKey = `${formulaSession.pointStart}:${formulaSession.pointEnd}`;
    if (lastFocusedPointKeyRef.current === focusKey || !activePointTargetSpan) return;
    lastFocusedPointKeyRef.current = focusKey;
    const targetCellId = getCellId(activePointTargetSpan.minCol, activePointTargetSpan.minRow);
    if (!containerRef.current?.querySelector(`[data-cell-id="${targetCellId}"]`)) {
      scrollCellIntoView(targetCellId);
    }
  }, [
    formulaSession?.isPickingOnGrid,
    formulaSession?.pointStart,
    formulaSession?.pointEnd,
    activePointTargetSpan,
    scrollCellIntoView,
  ]);

  const effectiveSelectionBounds = activePointBounds || selectionBounds;

  const selectionRect = useMemo(() => {
    if (!effectiveSelectionBounds) return null;

    let y = 0;
    for (let r = 0; r < effectiveSelectionBounds.minRow; r++) {
      if (!hiddenRowSet.has(r)) {
        y += Math.round((rowHeights[r] ?? DEFAULT_ROW_HEIGHT) * scale);
      }
    }
    let h = 0;
    for (let r = effectiveSelectionBounds.minRow; r <= effectiveSelectionBounds.maxRow; r++) {
      if (!hiddenRowSet.has(r)) {
        h += Math.round((rowHeights[r] ?? DEFAULT_ROW_HEIGHT) * scale);
      }
    }

    let x = 0;
    for (let c = 0; c < effectiveSelectionBounds.minCol; c++) {
      x += Math.round((columnWidths[numToChar(c)] ?? DEFAULT_COL_WIDTH) * scale);
    }
    let w = 0;
    for (let c = effectiveSelectionBounds.minCol; c <= effectiveSelectionBounds.maxCol; c++) {
      w += Math.round((columnWidths[numToChar(c)] ?? DEFAULT_COL_WIDTH) * scale);
    }

    return { x, y, w, h };
  }, [effectiveSelectionBounds, rowHeights, columnWidths, hiddenRowSet, scale]);

  // Keep selection overlay transition disabled briefly whenever zoom changes so it snaps cleanly with cells
  useLayoutEffect(() => {
    if (lastScaleRef.current === scale) return;
    lastScaleRef.current = scale;
    setIsZoomInteracting(true);
    const timer = window.setTimeout(() => setIsZoomInteracting(false), 120);
    return () => window.clearTimeout(timer);
  }, [scale]);

  // Wire Ctrl/Cmd + Wheel zoom (desktop mouse & trackpad pinch-to-zoom)
  useEffect(() => {
    if (!onZoom) return;
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      if (e.deltaY === 0) return;
      const step = e.deltaY < 0 ? 0.1 : -0.1;
      onZoom(step);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onZoom]);

  // Synchronize selection box + color-coded formula reference highlights with rendered DOM cells
  useLayoutEffect(() => {
    const updateRect = () => {
      if (!containerRef.current) {
        setDomSelectionRect(null);
        setFormulaRefBoxes([]);
        return;
      }
      const containerEl = containerRef.current;
      const cRect = containerEl.getBoundingClientRect();

      if (effectiveSelectionBounds) {
        const startCellId = getCellId(effectiveSelectionBounds.minCol, effectiveSelectionBounds.minRow);
        const endCellId = getCellId(effectiveSelectionBounds.maxCol, effectiveSelectionBounds.maxRow);

        const startDiv = containerEl.querySelector(`[data-cell-id="${startCellId}"]`);
        const endDiv = containerEl.querySelector(`[data-cell-id="${endCellId}"]`);
        const startCell = startDiv?.closest('.rdg-cell') || startDiv;
        const endCell = endDiv?.closest('.rdg-cell') || endDiv;

        if (startCell) {
          const sRect = startCell.getBoundingClientRect();
          const eRect = endCell ? endCell.getBoundingClientRect() : null;

          const top = sRect.top - cRect.top - 1;
          const left = sRect.left - cRect.left - 1;
          const width = eRect
            ? Math.max(1, eRect.right - sRect.left + 2)
            : selectionRect
            ? selectionRect.w + 2
            : sRect.width + 2;
          const height = eRect
            ? Math.max(1, eRect.bottom - sRect.top + 2)
            : selectionRect
            ? selectionRect.h + 2
            : sRect.height + 2;

          setDomSelectionRect((prev) =>
            prev &&
            Math.abs(prev.top - top) < 0.5 &&
            Math.abs(prev.left - left) < 0.5 &&
            Math.abs(prev.width - width) < 0.5 &&
            Math.abs(prev.height - height) < 0.5
              ? prev
              : { top, left, width, height }
          );
        } else {
          setDomSelectionRect((prev) => (prev === null ? prev : null));
        }
      } else {
        setDomSelectionRect((prev) => (prev === null ? prev : null));
      }

      if (formulaReferences.length > 0) {
        const boxes: Array<{ span: FormulaReferenceSpan; top: number; left: number; width: number; height: number }> = [];
        for (const span of formulaReferences) {
          if (span.sheetName && span.sheetName !== activeSheetName) continue;
          const sId = getCellId(span.minCol, span.minRow);
          const eId = getCellId(span.maxCol, span.maxRow);
          const sDiv = containerEl.querySelector(`[data-cell-id="${sId}"]`);
          const eDiv = containerEl.querySelector(`[data-cell-id="${eId}"]`);
          const sCell = sDiv?.closest('.rdg-cell') || sDiv;
          const eCell = eDiv?.closest('.rdg-cell') || eDiv;
          if (sCell) {
            const sRect = sCell.getBoundingClientRect();
            const eRect = eCell ? eCell.getBoundingClientRect() : sRect;
            boxes.push({
              span,
              top: sRect.top - cRect.top,
              left: sRect.left - cRect.left,
              width: Math.max(1, eRect.right - sRect.left),
              height: Math.max(1, eRect.bottom - sRect.top),
            });
          }
        }
        setFormulaRefBoxes(boxes);
      } else {
        setFormulaRefBoxes((prev) => (prev.length === 0 ? prev : []));
      }
    };

    // Run synchronously so zoom & scroll keep SelectionOverlay locked pixel-for-pixel to cells
    updateRect();
    let animId = requestAnimationFrame(updateRect);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      ro = new ResizeObserver(() => {
        cancelAnimationFrame(animId);
        animId = requestAnimationFrame(updateRect);
      });
      ro.observe(containerRef.current);
    }
    return () => {
      cancelAnimationFrame(animId);
      ro?.disconnect();
    };
  }, [
    effectiveSelectionBounds,
    formulaReferences,
    activeCell,
    scale,
    scrollPos,
    columnWidths,
    rowHeights,
    selectionRect,
    hiddenRowSet,
    freezeHeaderRow
  ]);

  // --- FILL GESTURE LOGIC ---
  const updateFillPreviewOverlay = useCallback((range: string[] | null, startRange: string[] | null) => {
    if (!range || !startRange || range.length <= startRange.length || !containerRef.current) {
      setFillPreviewRect(null);
      return;
    }
    const cRect = containerRef.current.getBoundingClientRect();
    const sDiv = containerRef.current.querySelector(`[data-cell-id="${range[0]}"]`);
    const eDiv = containerRef.current.querySelector(`[data-cell-id="${range[range.length - 1]}"]`);
    const sCell = sDiv?.closest('.rdg-cell') || sDiv;
    const eCell = eDiv?.closest('.rdg-cell') || eDiv;
    if (sCell) {
      const sR = sCell.getBoundingClientRect();
      const eR = eCell ? eCell.getBoundingClientRect() : sR;
      setFillPreviewRect({
        top: sR.top - cRect.top - 1,
        left: sR.left - cRect.left - 1,
        width: Math.max(2, eR.right - sR.left + 2),
        height: Math.max(2, eR.bottom - sR.top + 2),
      });
    } else {
      setFillPreviewRect(null);
    }
  }, []);

  const applyFillPointer = useCallback(
    (x: number, y: number, ctrlKey = false) => {
      fillSeriesKeyRef.current = ctrlKey;
      setFillSeriesKeyActive((prev) => (prev === ctrlKey ? prev : ctrlKey));

      const activeStart = fillStartRangeRef.current;
      if (!activeStart || !selectionBounds) return;

      const elements = document.elementsFromPoint(x, y);
      let cellEl: Element | null = null;
      for (const node of elements) {
        if (node.hasAttribute('data-cell-id')) {
          cellEl = node;
          break;
        }
        const closest = node.closest('[data-cell-id]');
        if (closest) {
          cellEl = closest;
          break;
        }
      }
      if (!cellEl) return;

      const id = cellEl.getAttribute('data-cell-id');
      if (!id) return;

      const hoverCoords = parseCellId(id);
      if (!hoverCoords) return;

      const { row: hRow, col: hCol } = hoverCoords;
      const { minRow, maxRow, minCol, maxCol } = selectionBounds;

      const cRect = containerRef.current?.getBoundingClientRect();
      let vExcursion = 0;
      let hExcursion = 0;
      if (cRect && domSelectionRect) {
        const selTop = cRect.top + domSelectionRect.top;
        const selBottom = selTop + domSelectionRect.height;
        const selLeft = cRect.left + domSelectionRect.left;
        const selRight = selLeft + domSelectionRect.width;
        vExcursion = y > selBottom ? y - selBottom : y < selTop ? selTop - y : 0;
        hExcursion = x > selRight ? x - selRight : x < selLeft ? selLeft - x : 0;
      } else if (fillStartXYRef.current) {
        vExcursion = Math.abs(y - fillStartXYRef.current.y);
        hExcursion = Math.abs(x - fillStartXYRef.current.x);
      }

      const vCells = hRow > maxRow ? hRow - maxRow : hRow < minRow ? minRow - hRow : 0;
      const hCells = hCol > maxCol ? hCol - maxCol : hCol < minCol ? minCol - hCol : 0;

      const resolvedAxis = resolveAutoFillAxis({
        currentAxis: fillAxisLockRef.current,
        vCells,
        hCells,
        vExcursionPx: vExcursion,
        hExcursionPx: hExcursion,
      });
      fillAxisLockRef.current = resolvedAxis;

      const nextBounds = computeAutoFillTargetBounds(selectionBounds, hRow, hCol, resolvedAxis);
      const startId = getCellId(nextBounds.minCol, nextBounds.minRow);
      const endId = getCellId(nextBounds.maxCol, nextBounds.maxRow);
      const nextKey = `${startId}:${endId}`;
      if (nextKey === fillTargetKeyRef.current) {
        if (resolvedAxis !== null) {
          updateFillPreviewOverlay(fillTargetRangeRef.current, activeStart);
        }
        return;
      }

      fillTargetKeyRef.current = nextKey;
      const nextTarget = getRange(startId, endId);
      fillTargetRangeRef.current = nextTarget;
      setFillTargetRange(nextTarget);
      updateFillPreviewOverlay(nextTarget, activeStart);
    },
    [selectionBounds, domSelectionRect, updateFillPreviewOverlay]
  );

  const handleFillStart = useCallback(
    (x: number, y: number, ctrlKey = false) => {
      if (selectionRange && selectionRange.length > 0) {
        isFillingRef.current = true;
        fillStartRangeRef.current = selectionRange;
        fillTargetRangeRef.current = selectionRange;
        fillSeriesKeyRef.current = ctrlKey;
        fillAxisLockRef.current = null;
        fillStartXYRef.current = { x, y };
        fillTargetKeyRef.current = '';
        lastFillPointerRef.current = { x, y, ctrlKey };
        setFillSeriesKeyActive(ctrlKey);
        setIsFilling(true);
        setFillStartRange(selectionRange);
        setFillTargetRange(selectionRange);
        setFillPreviewRect(null);
        setShowFillOptionsMenu(false);
      }
    },
    [selectionRange]
  );

  const handleFillMove = useCallback(
    (x: number, y: number, ctrlKey = false) => {
      lastFillPointerRef.current = { x, y, ctrlKey };
      scrollNearEdge(x, y);
      applyFillPointer(x, y, ctrlKey);
    },
    [scrollNearEdge, applyFillPointer]
  );

  const handleFillEnd = useCallback(
    (ctrlKey = false) => {
      const wasFilling = isFillingRef.current;
      const activeStart = fillStartRangeRef.current;
      const activeTarget = fillTargetRangeRef.current;
      const fillMode: AutoFillMode = ctrlKey || fillSeriesKeyRef.current ? 'series' : 'auto';

      if (wasFilling && activeStart && activeTarget && onFill && activeTarget.length > activeStart.length) {
        onFill(activeStart, activeTarget, fillMode);
        setLastFillAction({ source: activeStart, target: activeTarget, mode: fillMode });
        setShowFillOptionsMenu(false);
      }

      isFillingRef.current = false;
      fillStartRangeRef.current = null;
      fillTargetRangeRef.current = null;
      fillSeriesKeyRef.current = false;
      fillAxisLockRef.current = null;
      fillStartXYRef.current = null;
      fillTargetKeyRef.current = '';
      lastFillPointerRef.current = null;
      setFillSeriesKeyActive(false);
      setIsFilling(false);
      setFillStartRange(null);
      setFillTargetRange(null);
      setFillPreviewRect(null);
    },
    [onFill]
  );

  // Continuous edge auto-scroll loop + robust cancellation cleanup so AutoFill preview never gets stuck
  useEffect(() => {
    if (!isFilling) return;
    let rafId = 0;
    const tick = () => {
      if (!isFillingRef.current) return;
      const pt = lastFillPointerRef.current;
      if (pt) {
        const scrolled = scrollNearEdge(pt.x, pt.y);
        if (scrolled) {
          applyFillPointer(pt.x, pt.y, pt.ctrlKey);
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    const cancelFill = () => {
      if (!isFillingRef.current) return;
      isFillingRef.current = false;
      fillStartRangeRef.current = null;
      fillTargetRangeRef.current = null;
      fillSeriesKeyRef.current = false;
      fillAxisLockRef.current = null;
      fillStartXYRef.current = null;
      fillTargetKeyRef.current = '';
      lastFillPointerRef.current = null;
      setFillSeriesKeyActive(false);
      setIsFilling(false);
      setFillStartRange(null);
      setFillTargetRange(null);
      setFillPreviewRect(null);
    };
    const onVisibilityChange = () => {
      if (document.hidden) cancelFill();
    };
    window.addEventListener('pointercancel', cancelFill);
    window.addEventListener('blur', cancelFill);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointercancel', cancelFill);
      window.removeEventListener('blur', cancelFill);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isFilling, scrollNearEdge, applyFillPointer]);

  // Clear any active AutoFill overlay when switching sheets, revisions, or zoom scale
  useEffect(() => {
    if (!isFillingRef.current) return;
    isFillingRef.current = false;
    fillStartRangeRef.current = null;
    fillTargetRangeRef.current = null;
    fillSeriesKeyRef.current = false;
    fillAxisLockRef.current = null;
    fillStartXYRef.current = null;
    fillTargetKeyRef.current = '';
    lastFillPointerRef.current = null;
    setFillSeriesKeyActive(false);
    setIsFilling(false);
    setFillStartRange(null);
    setFillTargetRange(null);
    setFillPreviewRect(null);
  }, [dataGridInstanceKey, scale]);

  // Excel Double-Click / Double-Tap Fill Handle: fill down matching adjacent populated column extent
  const handleFillDoubleClick = useCallback(() => {
    if (!selectionRange || !selectionRange.length || !selectionBounds || !onFill) return;
    const { minRow, maxRow, minCol, maxCol } = selectionBounds;
    const hasVal = (c: number, r: number) => {
      const raw = cells[getCellId(c, r)]?.raw;
      return raw !== undefined && raw !== '';
    };

    const candidateCols: number[] = [];
    if (minCol > 0) candidateCols.push(minCol - 1);
    if (maxCol + 1 < size.cols) candidateCols.push(maxCol + 1);

    let targetMaxRow = maxRow;
    for (const refCol of candidateCols) {
      if (hasVal(refCol, maxRow) || hasVal(refCol, maxRow + 1)) {
        let r = maxRow + 1;
        while (r < size.rows && hasVal(refCol, r)) {
          targetMaxRow = r;
          r++;
        }
        if (targetMaxRow > maxRow) break;
      }
    }

    if (targetMaxRow > maxRow) {
      const targetRange = getRange(getCellId(minCol, minRow), getCellId(maxCol, targetMaxRow));
      onFill(selectionRange, targetRange, 'auto');
      setLastFillAction({ source: selectionRange, target: targetRange, mode: 'auto' });
      setShowFillOptionsMenu(false);
    }
  }, [selectionRange, selectionBounds, cells, size.cols, size.rows, onFill]);

  // Clear Auto Fill Options badge if selection diverges from filled target
  useEffect(() => {
    if (!lastFillAction) return;
    if (!selectionRange || selectionRange.length !== lastFillAction.target.length || selectionRange[0] !== lastFillAction.target[0]) {
      setLastFillAction(null);
      setShowFillOptionsMenu(false);
    }
  }, [selectionRange, lastFillAction]);

  // --- SELECTION BORDER DRAG-TO-MOVE LOGIC ---
  const handleMoveInit = useCallback(
    (e: React.PointerEvent) => {
      if (!selectionBounds || !onMoveCells || !selectionRange?.length) return;
      e.stopPropagation();
      e.preventDefault();

      let offsetRow = 0;
      let offsetCol = 0;
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-cell-id]');
      if (el) {
        const coords = parseCellId(el.getAttribute('data-cell-id') || '');
        if (coords) {
          offsetRow = Math.max(0, Math.min(selectionBounds.maxRow - selectionBounds.minRow, coords.row - selectionBounds.minRow));
          offsetCol = Math.max(0, Math.min(selectionBounds.maxCol - selectionBounds.minCol, coords.col - selectionBounds.minCol));
        }
      }

      const rowSpan = selectionBounds.maxRow - selectionBounds.minRow;
      const colSpan = selectionBounds.maxCol - selectionBounds.minCol;
      setMovingState({
        rowSpan,
        colSpan,
        offsetRow,
        offsetCol,
        targetStartId: getCellId(selectionBounds.minCol, selectionBounds.minRow),
        targetEndId: getCellId(selectionBounds.maxCol, selectionBounds.maxRow),
      });
    },
    [selectionBounds, selectionRange, onMoveCells]
  );

  useEffect(() => {
    if (!movingState || !selectionRange || !onMoveCells) return;

    let latestStartId = movingState.targetStartId;

    const updateMovePreviewRect = (startId: string, endId: string) => {
      if (!containerRef.current) return;
      const cRect = containerRef.current.getBoundingClientRect();
      const sDiv = containerRef.current.querySelector(`[data-cell-id="${startId}"]`);
      const eDiv = containerRef.current.querySelector(`[data-cell-id="${endId}"]`);
      const sCell = sDiv?.closest('.rdg-cell') || sDiv;
      const eCell = eDiv?.closest('.rdg-cell') || eDiv;
      if (sCell) {
        const sR = sCell.getBoundingClientRect();
        const eR = eCell ? eCell.getBoundingClientRect() : sR;
        setMovePreviewRect({
          top: sR.top - cRect.top - 1,
          left: sR.left - cRect.left - 1,
          width: Math.max(1, eR.right - sR.left + 2),
          height: Math.max(1, eR.bottom - sR.top + 2),
        });
      } else {
        setMovePreviewRect(null);
      }
    };

    updateMovePreviewRect(movingState.targetStartId, movingState.targetEndId);

    const onMove = (e: PointerEvent) => {
      e.preventDefault();
      scrollNearEdge(e.clientX, e.clientY);
      const cellEl = document.elementsFromPoint(e.clientX, e.clientY).find((el) => el.hasAttribute('data-cell-id'));
      if (!cellEl) return;
      const coords = parseCellId(cellEl.getAttribute('data-cell-id') || '');
      if (!coords) return;

      const tMinRow = Math.max(0, Math.min(size.rows - 1 - movingState.rowSpan, coords.row - movingState.offsetRow));
      const tMinCol = Math.max(0, Math.min(size.cols - 1 - movingState.colSpan, coords.col - movingState.offsetCol));
      const tStartId = getCellId(tMinCol, tMinRow);
      const tEndId = getCellId(tMinCol + movingState.colSpan, tMinRow + movingState.rowSpan);
      latestStartId = tStartId;
      setMovingState((prev) => (prev ? { ...prev, targetStartId: tStartId, targetEndId: tEndId } : null));
      updateMovePreviewRect(tStartId, tEndId);
    };

    const cleanup = () => {
      setMovingState(null);
      setMovePreviewRect(null);
    };

    const onUp = () => {
      const originStart = selectionRange[0];
      if (latestStartId && latestStartId !== originStart) {
        onMoveCells(selectionRange, latestStartId);
      }
      cleanup();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cleanup();
      }
    };

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [Boolean(movingState), movingState?.rowSpan, movingState?.colSpan, selectionRange, size.rows, size.cols, onMoveCells, scrollNearEdge]);

  // --- GLOBAL SELECTION RESIZE LOGIC (TOUCH & POINT MODE HANDLES) ---
  const handleResizeInit = useCallback(
    (_e: React.PointerEvent, handleType: 'tl' | 'tr' | 'bl' | 'br') => {
      if (!effectiveSelectionBounds) return;
      const { minRow, maxRow, minCol, maxCol } = effectiveSelectionBounds;
      const anchorRow = handleType === 'br' || handleType === 'bl' ? minRow : maxRow;
      const anchorCol = handleType === 'tl' || handleType === 'bl' ? maxCol : minCol;
      resizeAnchorRef.current = getCellId(anchorCol, anchorRow);
      setResizingHandle(handleType);
    },
    [effectiveSelectionBounds]
  );

  useEffect(() => {
    if (!resizingHandle || !resizeAnchorRef.current) return;

    const handlePointerMove = (e: PointerEvent) => {
      e.preventDefault();
      scrollNearEdge(e.clientX, e.clientY);

      const elements = document.elementsFromPoint(e.clientX, e.clientY);
      const cellEl = elements.find((el) => el.hasAttribute('data-cell-id'));

      if (cellEl) {
        const id = cellEl.getAttribute('data-cell-id')!;
        lastResizeTargetRef.current = id;
        if (formulaSession?.isPickingOnGrid && onFormulaPointRange) {
          onFormulaPointRange(resizeAnchorRef.current!, id, false);
        } else if (id !== resizeAnchorRef.current && onSelectionDrag) {
          onSelectionDrag(resizeAnchorRef.current!, id);
        }
      }
    };

    const handlePointerUp = () => {
      if (
        formulaSession?.isPickingOnGrid &&
        onFormulaPointRange &&
        resizeAnchorRef.current &&
        lastResizeTargetRef.current
      ) {
        onFormulaPointRange(resizeAnchorRef.current, lastResizeTargetRef.current, true);
      }
      setResizingHandle(null);
      resizeAnchorRef.current = null;
      lastResizeTargetRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [resizingHandle, onSelectionDrag, formulaSession?.isPickingOnGrid, onFormulaPointRange, scrollNearEdge]);

  const activeFilterValues = useMemo(() => {
    if (!activeFilterMenu?.open) return [];
    return extractUniqueColumnValues(cells, activeFilterMenu.rowIdx, activeFilterMenu.colIdx);
  }, [activeFilterMenu, cells]);

  const overlayBadge = useMemo(() => {
    if (movingState) {
      return movingState.targetStartId === movingState.targetEndId
        ? `Move → ${movingState.targetStartId}`
        : `Move → ${movingState.targetStartId}:${movingState.targetEndId}`;
    }
    if (isFilling && fillStartRange && fillTargetRange && fillTargetRange.length > fillStartRange.length) {
      const p1 = parseCellId(fillTargetRange[0]);
      const p2 = parseCellId(fillTargetRange[fillTargetRange.length - 1]);
      if (p1 && p2) {
        const rows = Math.abs(p2.row - p1.row) + 1;
        const cols = Math.abs(p2.col - p1.col) + 1;
        const previewPatches = computeAutoFillPatches(
          fillStartRange,
          fillTargetRange,
          cells,
          fillSeriesKeyActive ? 'series' : 'auto'
        );
        const tailVal = previewPatches[previewPatches.length - 1]?.nextRaw;
        const shortTail = tailVal && tailVal.length > 14 ? `${tailVal.slice(0, 12)}…` : tailVal;
        const prefix = fillSeriesKeyActive ? 'Series' : 'Fill';
        return shortTail ? `${prefix} ${rows}R × ${cols}C → ${shortTail}` : `${prefix} ${rows}R × ${cols}C`;
      }
    }
    if ((isMouseDragging || resizingHandle || headerDrag) && effectiveSelectionBounds) {
      const rows = effectiveSelectionBounds.maxRow - effectiveSelectionBounds.minRow + 1;
      const cols = effectiveSelectionBounds.maxCol - effectiveSelectionBounds.minCol + 1;
      if (rows > 1 || cols > 1) {
        return `${rows}R × ${cols}C`;
      }
    }
    return null;
  }, [movingState, isFilling, fillStartRange, fillTargetRange, fillSeriesKeyActive, cells, isMouseDragging, resizingHandle, headerDrag, effectiveSelectionBounds]);

  const selectionMeta = useMemo(() => {
    if (!selectionRange || selectionRange.length <= 1 || !selectionBounds) return null;
    const startId = getCellId(selectionBounds.minCol, selectionBounds.minRow);
    const endId = getCellId(selectionBounds.maxCol, selectionBounds.maxRow);
    const rangeRef = `${startId}:${endId}`;
    const rows = selectionBounds.maxRow - selectionBounds.minRow + 1;
    const cols = selectionBounds.maxCol - selectionBounds.minCol + 1;

    const hasMergedInSelection = merges.some((m) => checkIntersect(m, rangeRef));
    const isExactSingleMerge = merges.some((m) => {
      const b = parseMergeRangeBounds(m);
      return Boolean(
        b &&
          b.minCol === selectionBounds.minCol &&
          b.maxCol === selectionBounds.maxCol &&
          b.minRow === selectionBounds.minRow &&
          b.maxRow === selectionBounds.maxRow
      );
    });

    let nonEmptyCount = 0;
    for (const id of selectionRange) {
      const raw = cells[id]?.raw;
      if (raw !== undefined && String(raw).trim() !== '') {
        nonEmptyCount++;
      }
    }

    const masterCell = cells[startId];
    const masterStyle = masterCell?.styleId ? styles[masterCell.styleId] : undefined;

    return {
      key: `${rangeRef}:${isExactSingleMerge ? 'm' : 'u'}`,
      rangeRef,
      rows,
      cols,
      cellCount: selectionRange.length,
      nonEmptyCount,
      hasMergedInSelection,
      isExactSingleMerge,
      masterStyle
    };
  }, [selectionRange, selectionBounds, merges, cells, styles]);

  const showSelectionQuickBar = Boolean(
    selectionMeta &&
      !suppressTouchSelectionBar &&
      !editingCellId &&
      !isFormulaPointingEnabled &&
      !isFilling &&
      !movingState &&
      !resizingHandle &&
      !headerDrag &&
      !isMouseDragging &&
      dismissedSelectionKey !== selectionMeta.key
  );

  return (
    <div
      ref={containerRef}
      onMouseDownCapture={(e) => {
        if (
          isFormulaPointingEnabled &&
          !(e.target instanceof Element && e.target.closest('[data-grid-inline-editor="true"]'))
        ) {
          e.preventDefault();
        }
      }}
      onPointerDownCapture={(e) => {
        if (e.pointerType !== 'touch' || resizingHandle || movingState || isFilling || headerResize) return;
        const target = e.target as Element | null;
        if (
          !target ||
          target.closest('.fill-handle') ||
          target.closest('.selection-handle') ||
          target.closest('[data-selection-border="true"]') ||
          target.closest('[data-touch-selection-bar="true"]') ||
          target.closest('[data-grid-inline-editor="true"]') ||
          target.closest('[data-chart-id]') ||
          target.closest('[data-col-resize-handle]') ||
          target.closest('[data-row-resize-handle]') ||
          target.closest('[role="columnheader"]') ||
          target.closest('[data-row-header]') ||
          target.closest('button, a, input')
        ) {
          return;
        }
        const cellEl = target.closest('[data-cell-id]');
        touchTapRef.current = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          cellId: cellEl ? cellEl.getAttribute('data-cell-id') : null,
          moved: false,
        };
      }}
      onPointerMoveCapture={(e) => {
        if (!touchTapRef.current || touchTapRef.current.pointerId !== e.pointerId || touchTapRef.current.moved) return;
        if (Math.hypot(e.clientX - touchTapRef.current.startX, e.clientY - touchTapRef.current.startY) > 10) {
          touchTapRef.current.moved = true;
        }
      }}
      onPointerUpCapture={(e) => {
        if (!touchTapRef.current || touchTapRef.current.pointerId !== e.pointerId) return;
        const tap = touchTapRef.current;
        touchTapRef.current = null;
        if (!tap.moved && tap.cellId && isFormulaPointingEnabled && onFormulaPointRange) {
          lastPointAtRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
          onFormulaPointRange(tap.cellId, tap.cellId, true);
        }
      }}
      onPointerCancelCapture={(e) => {
        if (touchTapRef.current?.pointerId === e.pointerId) {
          touchTapRef.current = null;
        }
      }}
      className={cn(
        'w-full h-full min-h-0 text-sm bg-[var(--lt-grid-bg)] select-none relative overflow-hidden',
        !showGridlines && 'lattice-no-gridlines',
        !isTouch && isFormulaPointingEnabled && 'touch-none'
      )}
      {...bindGridGestures()}
    >
      {/* Excel-Style Color-Coded Formula Reference Highlights */}
      <AnimatePresence>
        {formulaRefBoxes.map(({ span, top, left, width, height }, idx) => {
          const headerHeight =
            topSummaryCount > 0 && span.minRow >= effectiveFreezeRows
              ? headerRowHeightPx + topSummaryCount * summaryRowHeightPx
              : headerRowHeightPx;
          const rowHeaderWidth = rowHeaderWidthPx;
          const right = left + width;
          const bottom = top + height;
          if (bottom <= headerHeight || right <= rowHeaderWidth) return null;
          const clippedTop = Math.max(headerHeight, top);
          const clippedLeft = Math.max(rowHeaderWidth, left);
          const clippedWidth = Math.max(2, right - clippedLeft);
          const clippedHeight = Math.max(2, bottom - clippedTop);
          const labelBelow = clippedTop < headerHeight + 18;
          return (
            <motion.div
              key={`${span.ref}-${idx}`}
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.985 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              data-formula-ref-box={span.ref}
              className="absolute pointer-events-none z-[58] box-border rounded-[2px]"
              style={{
                top: clippedTop,
                left: clippedLeft,
                width: clippedWidth,
                height: clippedHeight,
                border: `2px dashed ${span.color}`,
                backgroundColor: span.fillColor,
              }}
            >
              <span
                className={cn(
                  'absolute left-0 px-1 py-0 text-[9px] font-mono font-bold text-white shadow-2xs leading-tight',
                  labelBelow ? 'top-full rounded-b-sm' : '-top-4 rounded-t-sm'
                )}
                style={{ backgroundColor: span.color }}
              >
                {span.ref}
              </span>
            </motion.div>
          );
        })}
      </AnimatePresence>

      {/* Move Destination Preview Rectangle */}
      <AnimatePresence>
        {movingState && movePreviewRect && (
          <motion.div
            key="move-preview-rect"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
            data-move-preview="true"
            className="absolute border-2 border-dashed border-blue-600 bg-blue-500/10 pointer-events-none z-[62] box-border"
            style={{
              top: movePreviewRect.top,
              left: movePreviewRect.left,
              width: movePreviewRect.width,
              height: movePreviewRect.height,
            }}
          />
        )}
      </AnimatePresence>

      {/* AutoFill Destination Preview Rectangle */}
      <AnimatePresence>
        {isFilling && fillPreviewRect && (
          <motion.div
            key="autofill-preview-rect"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
            data-autofill-preview="true"
            className="absolute border-2 border-dashed border-blue-600 bg-blue-500/[0.06] pointer-events-none z-[63] box-border"
            style={{
              top: fillPreviewRect.top,
              left: fillPreviewRect.left,
              width: fillPreviewRect.width,
              height: fillPreviewRect.height,
            }}
          />
        )}
      </AnimatePresence>

      {/* Selection Overlay (suppressed while inline-editing so the inline focus ring never doubles with SelectionOverlay) */}
      <SelectionOverlay
        rect={editingCellId ? null : selectionRect}
        domRect={editingCellId ? null : domSelectionRect}
        scroll={scrollPos}
        scale={scale}
        headerHeightPx={
          topSummaryCount > 0 && effectiveSelectionBounds && effectiveSelectionBounds.minRow >= effectiveFreezeRows
            ? headerRowHeightPx + topSummaryCount * summaryRowHeightPx
            : headerRowHeightPx
        }
        isScrolling={isScrolling}
        isInteracting={
          isScrolling ||
          isZoomInteracting ||
          isMouseDragging ||
          Boolean(resizingHandle) ||
          Boolean(headerDrag) ||
          Boolean(headerResize) ||
          isFilling ||
          Boolean(movingState)
        }
        isTouch={isTouch}
        showHandles={!!formulaSession?.isPickingOnGrid}
        canMove={Boolean(onMoveCells)}
        dimensionBadge={overlayBadge}
        onFillStart={handleFillStart}
        onFillMove={handleFillMove}
        onFillEnd={handleFillEnd}
        onFillDoubleClick={handleFillDoubleClick}
        onResizeInit={handleResizeInit}
        onMoveInit={handleMoveInit}
        onBorderDoubleClick={(dir) => onJumpToEdge?.(dir, false)}
      />

      {/* Excel Auto Fill Options Floating Button & Popover */}
      <AnimatePresence>
        {lastFillAction && domSelectionRect && !isFilling && !editingCellId && onFill && (() => {
          const containerH = containerRef.current?.clientHeight ?? 600;
          const containerW = containerRef.current?.clientWidth ?? 800;
          const bottomReserve = showSelectionQuickBar ? 92 : 36;
          const anchorTop = Math.max(
            headerRowHeightPx + 4,
            Math.min(containerH - bottomReserve, domSelectionRect.top + domSelectionRect.height + 4)
          );
          const anchorLeft = Math.max(
            rowHeaderWidthPx + 6,
            Math.min(containerW - 48, domSelectionRect.left + domSelectionRect.width - 2)
          );
          const openUpward = anchorTop > containerH - 180;
          return (
            <motion.div
              key="autofill-options-trigger"
              initial={{ opacity: 0, scale: 0.9, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: -4 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              data-autofill-options="true"
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="absolute z-[115] pointer-events-auto"
              style={{
                top: anchorTop,
                left: anchorLeft,
              }}
            >
              <button
                type="button"
                title="Auto Fill Options"
                aria-label="Auto Fill Options"
                onClick={() => setShowFillOptionsMenu((prev) => !prev)}
                className="h-6 px-1.5 rounded-md bg-white border border-slate-300 shadow-md text-slate-700 hover:bg-blue-50 hover:border-blue-400 hover:text-blue-700 inline-flex items-center gap-0.5 text-[11px] font-semibold cursor-pointer transition-colors"
              >
                <Sparkles size={11} className="text-blue-600" />
                <ChevronDown size={11} className={cn('transition-transform duration-150', showFillOptionsMenu && 'rotate-180')} />
              </button>

              <AnimatePresence>
                {showFillOptionsMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: openUpward ? 6 : -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: openUpward ? 6 : -6, scale: 0.96 }}
                    transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                    className={cn(
                      'absolute right-0 w-48 bg-white border border-slate-200 rounded-xl shadow-2xl py-1 text-xs text-slate-700 z-[130]',
                      openUpward ? 'bottom-full mb-1 origin-bottom-right' : 'mt-1 origin-top-right'
                    )}
                  >
                    {(
                      [
                        { id: 'copy', label: 'Copy Cells' },
                        { id: 'series', label: 'Fill Series' },
                        { id: 'formatsOnly', label: 'Fill Formatting Only' },
                        { id: 'valuesOnly', label: 'Fill Without Formatting' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onFill(lastFillAction.source, lastFillAction.target, opt.id);
                          setLastFillAction((prev) => (prev ? { ...prev, mode: opt.id } : null));
                          setShowFillOptionsMenu(false);
                        }}
                        className={cn(
                          'w-full text-left px-3 py-1.5 flex items-center justify-between hover:bg-blue-50 transition-colors cursor-pointer',
                          lastFillAction.mode === opt.id && 'bg-blue-50/70 text-blue-700 font-semibold'
                        )}
                      >
                        <span>{opt.label}</span>
                        {lastFillAction.mode === opt.id && <span className="text-blue-600">✓</span>}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Multi-Cell Quick Actions & Merge Options Bar (Desktop & Touch) */}
      {selectionMeta && (
        <SelectionQuickActions
          visible={showSelectionQuickBar}
          selectionKey={selectionMeta.key}
          rangeRef={selectionMeta.rangeRef}
          rows={selectionMeta.rows}
          cols={selectionMeta.cols}
          cellCount={selectionMeta.cellCount}
          nonEmptyCount={selectionMeta.nonEmptyCount}
          hasMergedInSelection={selectionMeta.hasMergedInSelection}
          isExactSingleMerge={selectionMeta.isExactSingleMerge}
          masterStyle={selectionMeta.masterStyle}
          hasClipboard={hasClipboard}
          canAutoFit={Boolean(onAutoFit && activeCoords)}
          onDismiss={() => setDismissedSelectionKey(selectionMeta.key)}
          onMerge={onMerge}
          onToggleStyle={onToggleStyle}
          onApplyBorder={onApplyBorder}
          onCopy={onCopy}
          onCut={onCut}
          onPaste={onPaste}
          onFillDown={onFill ? handleFillDoubleClick : undefined}
          onAutoFit={
            onAutoFit && activeCoords
              ? () => {
                  const bounds = selectionBounds;
                  if (bounds) {
                    for (let c = bounds.minCol; c <= bounds.maxCol; c++) onAutoFit(c);
                  } else {
                    onAutoFit(activeCoords.col);
                  }
                }
              : undefined
          }
          onAutoSum={onAutoSum ? () => onAutoSum('SUM') : undefined}
          onClearContents={onClearSelection ? () => onClearSelection('contents') : undefined}
        />
      )}

      <DataGrid
        key={dataGridInstanceKey}
        ref={gridRef}
        columns={columns}
        rows={rows}
        defaultColumnOptions={DEFAULT_COLUMN_OPTIONS}
        topSummaryRows={topSummaryRows}
        summaryRowHeight={summaryRowHeightPx}
        rowHeight={uniformRowHeightPx !== null ? uniformRowHeightPx : dynamicRowHeightFn}
        headerRowHeight={headerRowHeightPx}
        className={cn(isDark ? 'rdg-dark' : 'rdg-light', 'rdg-fill-container fill-grid', !showGridlines && 'lattice-no-gridlines')}
        style={{
          border: 'none',
        }}
        rowKeyGetter={(r) => r.id}
        onScroll={handleScroll}
      />

      {/* Column Filter Popover */}
      {activeFilterMenu && (
        <Suspense fallback={null}>
          <FilterMenu
            isOpen={activeFilterMenu.open}
            onClose={() => setActiveFilterMenu((prev) => (prev ? { ...prev, open: false } : null))}
            triggerRef={activeFilterAnchorRef}
            columnIndex={activeFilterMenu.colIdx}
            columnName={
              String(cells[activeFilterMenu.cellId]?.value || numToChar(activeFilterMenu.colIdx))
            }
            columnValues={activeFilterValues}
            activeCriteria={columnFilters[activeFilterMenu.colIdx]}
            onApplyFilter={(colIdx, criteria) => onApplyColumnFilter?.(colIdx, criteria)}
            onSortColumn={(colIdx, order) => onSortColumn?.(colIdx, order, activeFilterMenu.rowIdx)}
          />
        </Suspense>
      )}

      {/* Interactive SVG Charts Overlay */}
      {onUpdateChart && onDeleteChart && (
        <SheetChartOverlay
          charts={charts}
          cells={cells}
          onUpdateChart={onUpdateChart}
          onDeleteChart={onDeleteChart}
        />
      )}

      {/* Inline Cell Formula Autocomplete */}
      <AutocompleteList
        suggestions={editingCellId ? inlineSuggestions : []}
        selectedIndex={inlineSelectedIndex}
        onSelect={applyInlineSuggestion}
        position={inlineAcPosition}
      />

      {/* Inline Cell Active Function Signature, Live Result & Format Diagnostics */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {editingCellId &&
              inlineSuggestions.length === 0 &&
              inlineEditorRect &&
              ((editingValue.startsWith('=') &&
                (inlineActiveFunctionHelp ||
                  inlineLivePreview ||
                  isFormulaPointingEnabled ||
                  Boolean(getReferenceTargetAtCursor(editingValue, inlineCursorPos)))) ||
                inlineDiagnostics.length > 0) && (
                <motion.div
                  initial={{ opacity: 0, y: -4, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.96 }}
                  transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                  data-formula-quickfix="true"
                  onMouseDown={(e) => e.preventDefault()}
                  className="fixed z-[9997] bg-white/95 backdrop-blur-md text-slate-800 border border-slate-200 shadow-xl rounded-xl px-2.5 py-1.5 text-xs flex flex-col gap-1 max-w-[calc(100vw-16px)] ring-1 ring-slate-900/5"
                  style={{
                    top:
                      inlineEditorRect.bottom + 64 >
                      (window.visualViewport?.height ?? window.innerHeight)
                        ? Math.max(8, inlineEditorRect.top - (inlineDiagnostics.length > 0 ? 58 : 36))
                        : inlineEditorRect.bottom + 4,
                    left: Math.max(
                      8,
                      Math.min(
                        (window.visualViewport?.width ?? window.innerWidth) - 360,
                        inlineEditorRect.left
                      )
                    )
                  }}
                >
            {editingValue.startsWith('=') && (
              <div className="font-mono flex items-center flex-wrap gap-2">
                {inlineActiveFunctionHelp && (
                  <span className="inline-flex items-center flex-wrap gap-0.5 pointer-events-none">
                    <span className="w-4 h-4 rounded bg-blue-50 text-blue-700 font-serif italic text-[10px] flex items-center justify-center font-bold mr-1">
                      fx
                    </span>
                    <span className="font-bold text-slate-900">{inlineActiveFunctionHelp.name}(</span>
                    {inlineActiveFunctionHelp.definition.params.length > 0 ? (
                      inlineActiveFunctionHelp.definition.params.map((param, idx) => {
                        const isActive =
                          idx ===
                          Math.min(
                            inlineActiveFunctionHelp.activeParamIndex,
                            inlineActiveFunctionHelp.definition.params.length - 1
                          );
                        return (
                          <span
                            key={idx}
                            className={isActive ? 'text-blue-700 font-bold underline px-0.5' : 'text-slate-400 px-0.5'}
                          >
                            {param}
                            {idx < inlineActiveFunctionHelp.definition.params.length - 1 ? ', ' : ''}
                          </span>
                        );
                      })
                    ) : (
                      <span className="text-slate-400">no arguments</span>
                    )}
                    <span className="font-bold text-slate-900">)</span>
                  </span>
                )}
                {inlineLivePreview && (
                  <span
                    className={cn(
                      'text-[11px] font-semibold tabular-nums pointer-events-none',
                      inlineLivePreview.isError ? 'text-rose-600' : 'text-emerald-700'
                    )}
                  >
                    = {inlineLivePreview.value || '0'}
                  </span>
                )}
                {(() => {
                  const targetRef = getReferenceTargetAtCursor(editingValue, inlineCursorPos);
                  if (!targetRef) return null;
                  return (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        const cycled = setRefAbsolutismModeAtCursor(editingValue, inlineCursorPos, 'cycle');
                        if (!cycled.changed) return;
                        handleInlineValueChange(cycled.nextFormula, cycled.nextCursor);
                        requestAnimationFrame(() => {
                          const inputEl = containerRef.current?.querySelector('[data-grid-inline-editor="true"]') as HTMLTextAreaElement | null;
                          if (inputEl) {
                            inputEl.focus();
                            try {
                              inputEl.setSelectionRange(cycled.nextCursor, cycled.nextCursor);
                            } catch {
                              // ignore
                            }
                          }
                        });
                      }}
                      title="Cycle $ reference lock (F4): A1 → $A$1 → A$1 → $A1"
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 text-[10px] font-bold cursor-pointer pointer-events-auto"
                    >
                      <Lock size={10} />
                      <span>{formatAbsolutismLabel(targetRef.lockMode)} · F4</span>
                    </button>
                  );
                })()}
                {isFormulaPointingEnabled && (
                  <span className="font-sans text-[10px] text-slate-400 pointer-events-none">
                    Click to pick · Ctrl+Click for multi
                  </span>
                )}
              </div>
            )}

            {inlineDiagnostics.length > 0 && (
              <div
                role="status"
                className={cn(
                  'flex items-center justify-between gap-2 text-[11px] font-sans px-2 py-1 rounded-lg border',
                  inlineDiagnostics[0].severity === 'error'
                    ? 'bg-rose-50/90 border-rose-200 text-rose-800'
                    : 'bg-amber-50/90 border-amber-200 text-amber-900'
                )}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <AlertTriangle size={12} className="shrink-0" />
                  <span className="truncate">{inlineDiagnostics[0].message}</span>
                </span>
                {inlineDiagnostics[0].quickFixValue && inlineDiagnostics[0].quickFixLabel && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      const fixed = inlineDiagnostics[0].quickFixValue!;
                      handleInlineValueChange(fixed, fixed.length);
                      requestAnimationFrame(() => {
                        const inputEl = containerRef.current?.querySelector('[data-grid-inline-editor="true"]') as HTMLTextAreaElement | null;
                        if (inputEl) {
                          inputEl.focus();
                          try {
                            inputEl.setSelectionRange(fixed.length, fixed.length);
                          } catch {
                            // ignore
                          }
                        }
                      });
                    }}
                    className="px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-800 hover:bg-blue-50 hover:border-blue-400 hover:text-blue-700 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {inlineDiagnostics[0].quickFixLabel}
                  </button>
                )}
              </div>
            )}
                </motion.div>
              )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};

export default Grid;
