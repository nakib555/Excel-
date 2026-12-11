import React, { useMemo, useCallback, useState, useEffect, useLayoutEffect, useRef, memo, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { DataGrid, Column, RenderCellProps, RenderSummaryCellProps, DataGridHandle } from 'react-data-grid';
import { useDrag } from '@use-gesture/react';
import {
  CellId,
  CellData,
  GridSize,
  CellStyle,
  ValidationRule,
  ColumnFilterCriteria,
  SparklineConfig,
  SheetChart
} from '../types';
import {
  numToChar,
  getCellId,
  formatCellValue,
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
  FormulaPointSession,
  FormulaReferenceSpan
} from '../utils';
import { NavigationDirection } from './Cell';
import { ExternalLink, ChevronDown, Filter as FilterIcon } from 'lucide-react';
import { Tooltip } from './shared';
import { DEFAULT_ROW_HEIGHT, DEFAULT_COL_WIDTH } from '../app/constants/grid.constants';
import { FUNCTION_NAMES } from '../app/constants/functionDefinitions';
import AutocompleteList from './AutocompleteList';
import SparklineCell from './charts/SparklineCell';
import SheetChartOverlay from './charts/SheetChartOverlay';

import 'react-data-grid/lib/styles.css';

const FilterMenu = lazy(() => import('./menus/FilterMenu'));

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
  charts?: SheetChart[];
  scale?: number;
  centerActiveCell?: boolean;
  showGridlines?: boolean;
  showFormulas?: boolean;
  freezeHeaderRow?: boolean;
  onSelectAll?: () => void;
  onCellClick: (id: CellId, isShift: boolean) => void;
  onCellChange: (id: CellId, val: string) => void;
  onNavigate: (direction: NavigationDirection, isShift: boolean) => void;
  onColumnResize: (id: string, width: number) => void;
  onRowResize: (rowIdx: number, height: number) => void;
  onSelectionDrag?: (startId: string, endId: string) => void;
  onCellDoubleClick?: (id: CellId) => void;
  onExpandGrid?: (direction: 'row' | 'col') => void;
  onZoom?: (delta: number) => void;
  onFill?: (source: CellId[], target: CellId[]) => void;
  onAutoFit?: (colIdx: number) => void;
  onAutoFitRow?: (rowIdx: number) => void;
  onScrollToActiveCell?: () => void;
  onMoveCells?: (source: CellId[], targetStartId: CellId) => void;
  onContextMenu?: (e: React.MouseEvent, cellId: string) => void;
  onApplyColumnFilter?: (colIdx: number, criteria: ColumnFilterCriteria | null) => void;
  onSortColumn?: (colIdx: number, order: 'asc' | 'desc', headerRowHint?: number) => void;
  onUpdateChart?: (chartId: string, patch: Partial<SheetChart>) => void;
  onDeleteChart?: (chartId: string) => void;
  formulaSession?: FormulaPointSession | null;
  onFormulaSessionChange?: (session: FormulaPointSession | null) => void;
  onFormulaPointRange?: (startId: string, endId: string, isFinal: boolean) => void;
  activeSheetName?: string;
  isExternalEditBlocking?: boolean;
  onLiveEditChange?: (edit: { cellId: string; source: 'grid'; draft: string; initialValue: string; isDirty: boolean } | null) => void;
  onIncompleteFormulaBlur?: (cellId: string) => void;
  guardPulseCount?: number;
}

const CommentTooltip = ({ text, rect }: { text: string; rect: DOMRect }) => {
  const vw = typeof window !== 'undefined' ? (window.visualViewport?.width ?? window.innerWidth) : 1024;
  const vh = typeof window !== 'undefined' ? (window.visualViewport?.height ?? window.innerHeight) : 768;
  const pos = calculatePosition(
    rect,
    { width: 230, height: 120 },
    vw,
    vh,
    6,
    'horizontal',
    { fixedWidth: 230 }
  );

  return createPortal(
    <div
      className="fixed z-[9999] bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-2xl rounded-xl p-3 text-xs text-slate-800 pointer-events-none break-words ring-1 ring-black/5 animate-in fade-in zoom-in-95 duration-100 max-w-[calc(100vw-16px)] overflow-y-auto"
      style={{ top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight }}
    >
      <div className="flex items-center gap-1.5 mb-1.5 pb-1 border-b border-slate-100">
        <span className="w-2 h-2 rounded-full bg-rose-500 shadow-xs ring-2 ring-rose-100" />
        <span className="font-semibold text-[10px] uppercase tracking-wider text-slate-500">Cell Note</span>
      </div>
      <div className="text-slate-700 leading-relaxed text-[12px] font-normal">{text}</div>
    </div>,
    document.body
  );
};

// --- FILL HANDLE COMPONENT ---
const FillHandle = ({
  onFillStart,
  onFillMove,
  onFillEnd,
  size
}: {
  onFillStart: () => void;
  onFillMove: (x: number, y: number) => void;
  onFillEnd: () => void;
  size: number;
}) => {
  const bind = useDrag(
    ({ down, xy: [x, y], first, last, event }) => {
      if (event) event.stopPropagation();

      if (first) onFillStart();
      if (down) onFillMove(x, y);
      if (last) onFillEnd();
    },
    { pointer: { keys: false } }
  );

  const offset = Math.floor(size / 2) - 1;

  return (
    <div
      {...bind()}
      className="absolute bg-[#2563EB] border border-white z-[70] pointer-events-auto cursor-crosshair shadow-sm hover:scale-125 transition-transform touch-none fill-handle rounded-[1px]"
      style={{
        width: size,
        height: size,
        bottom: -offset,
        right: -offset
      }}
    />
  );
};

// --- SELECTION HANDLE COMPONENT (MOBILE) ---
const SelectionHandle = ({ type, size, onResizeInit }: any) => {
  return (
    <div
      onPointerDown={(e) => {
        e.stopPropagation();
        e.preventDefault();
        (e.target as Element).setPointerCapture(e.pointerId);
        onResizeInit(e, type);
      }}
      className="absolute z-[100] bg-white rounded-full border-[3px] border-[#2563EB] shadow-md pointer-events-auto touch-none cursor-move flex items-center justify-center transition-transform active:scale-110"
      style={{
        width: size,
        height: size,
        top: type === 'tl' ? 0 : '100%',
        left: type === 'tl' ? 0 : '100%',
        transform: 'translate(-50%, -50%)'
      }}
    />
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
  isScrolling: boolean;
  isTouch: boolean;
  showHandles?: boolean;
  onFillStart: () => void;
  onFillMove: (x: number, y: number) => void;
  onFillEnd: () => void;
  onResizeInit: (e: React.PointerEvent, type: 'tl' | 'br') => void;
}

const SelectionOverlay = memo(
  ({
    rect,
    domRect,
    scroll,
    scale,
    isTouch,
    showHandles = false,
    onFillStart,
    onFillMove,
    onFillEnd,
    onResizeInit
  }: SelectionOverlayProps) => {
    if (!rect && !domRect) return null;

    let top: number;
    let left: number;
    let width: number;
    let height: number;

    if (domRect) {
      top = domRect.top;
      left = domRect.left;
      width = domRect.width;
      height = domRect.height;
    } else if (rect) {
      const headerHeight = 32 * scale;
      const rowHeaderWidth = 46 * scale;
      top = rect.y + headerHeight - scroll.top - 1;
      left = rect.x + rowHeaderWidth - scroll.left - 1;
      width = rect.w + 2;
      height = rect.h + 2;
    } else {
      return null;
    }

    const fillHandleSize = Math.max(6, Math.min(10, Math.round(7 * Math.sqrt(scale))));
    const selectionHandleSize = Math.max(14, Math.min(22, Math.round(16 * Math.sqrt(scale))));

    return (
      <div
        className="absolute border-[2px] border-[#2563EB] pointer-events-none z-[60] box-border"
        style={{
          top: `${top}px`,
          left: `${left}px`,
          width: `${width}px`,
          height: `${height}px`,
          transition: 'none'
        }}
      >
        {/* Desktop Fill Handle */}
        {!isTouch && (
          <FillHandle
            onFillStart={onFillStart}
            onFillMove={onFillMove}
            onFillEnd={onFillEnd}
            size={fillHandleSize}
          />
        )}

        {/* Mobile & Formula Pick Selection Handles */}
        {(isTouch || showHandles) && (
          <>
            <SelectionHandle type="tl" size={selectionHandleSize} onResizeInit={onResizeInit} />
            <SelectionHandle type="br" size={selectionHandleSize} onResizeInit={onResizeInit} />
          </>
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
  columnFilters: Record<number, ColumnFilterCriteria>;
  columnWidths: Record<string, number>;
  rowHeights: Record<number, number>;
  hiddenRowSet: Set<number>;
  showFormulas: boolean;
  activeCell: string | null;
  selectionSet: Set<string>;
  fillSet: Set<string>;
  isFilling: boolean;
  isTouch: boolean;
  scale: number;
  editingCellId: string | null;
  editingValue: string;
  onEditValueChange: (val: string, cursorPos?: number) => void;
  onInlineCursorChange: (cursorPos: number) => void;
  onStartInlineEdit: (id: string, initialValue?: string) => void;
  onCommitInlineEdit: (id: string, value: string, nextDir?: NavigationDirection) => void;
  onCancelInlineEdit: () => void;
  hasInlineSuggestions?: boolean;
  onInlineAutocompleteKeyDown?: (key: string) => boolean;
  onCellDoubleClick?: (id: CellId) => void;
  onCellChange: (id: CellId, val: string) => void;
  onNavigate: (dir: NavigationDirection, isShift: boolean) => void;
  onMouseEnter: (id: string) => void;
  onCellClick: (id: string, isShift: boolean) => void;
  isFormulaPointingEnabled: boolean;
  guardHighlight?: boolean;
  onIncompleteFormulaBlur?: (cellId: string) => void;
  onContextMenu?: (e: React.MouseEvent, cellId: string) => void;
  activeFilterCellId: string | null;
  onOpenFilterMenu: (cellId: string, colIdx: number, rowIdx: number, anchorEl: HTMLElement) => void;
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
    columnFilters,
    columnWidths,
    rowHeights,
    hiddenRowSet,
    showFormulas,
    activeCell,
    selectionSet,
    fillSet,
    isFilling,
    isTouch,
    scale,
    editingCellId,
    editingValue,
    onEditValueChange,
    onInlineCursorChange,
    onStartInlineEdit,
    onCommitInlineEdit,
    onCancelInlineEdit,
    hasInlineSuggestions = false,
    onInlineAutocompleteKeyDown,
    onCellDoubleClick,
    onCellChange,
    onNavigate,
    onMouseEnter,
    onCellClick,
    isFormulaPointingEnabled,
    guardHighlight = false,
    onIncompleteFormulaBlur,
    onContextMenu,
    activeFilterCellId,
    onOpenFilterMenu
  }: { row: any; column: { key: string } } & CustomCellRendererExtraProps) => {
    const colIdx = parseInt(column.key, 10);
    const cellId = getCellId(colIdx, row.id);
    const cellData = cells[cellId];
    const [isHovered, setIsHovered] = useState(false);
    const [isCommentClicked, setIsCommentClicked] = useState(false);
    const [showValidationMenu, setShowValidationMenu] = useState(false);
    const [commentRect, setCommentRect] = useState<DOMRect | null>(null);

    const cellRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const filterBtnRef = useRef<HTMLButtonElement>(null);
    const validationBtnRef = useRef<HTMLButtonElement>(null);
    const validationMenuRef = useRef<HTMLDivElement>(null);
    const hoverTimeoutRef = useRef<any>(null);
    const lastTapRef = useRef<number>(0);
    const skipNextBlurRef = useRef<boolean>(false);

    const isActive = activeCell === cellId;
    const isEditing = editingCellId === cellId;
    const isInSelection = selectionSet.has(cellId);
    const isInFill = isFilling && fillSet.has(cellId);

    const coveredByMaster = mergeMap.coveredBy[cellId];
    const masterSpan = mergeMap.masters[cellId];

    const validationRule = validations[cellId];
    const hasListValidation = isActive && !isEditing && validationRule?.type === 'list' && Boolean(validationRule.value1);
    const listOptions = useMemo(
      () => (hasListValidation ? validationRule.value1.split(',').map((s) => s.trim()).filter(Boolean) : []),
      [hasListValidation, validationRule]
    );

    const valMenuPos = useSmartPosition(showValidationMenu && hasListValidation, validationBtnRef, validationMenuRef, {
      fixedWidth: 180,
      gap: 4
    });

    useEffect(() => {
      if (!isActive) setShowValidationMenu(false);
    }, [isActive]);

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
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          setShowValidationMenu(false);
        }
      };
      document.addEventListener('mousedown', onDown);
      document.addEventListener('touchstart', onDown);
      document.addEventListener('keydown', onKey);
      return () => {
        document.removeEventListener('mousedown', onDown);
        document.removeEventListener('touchstart', onDown);
        document.removeEventListener('keydown', onKey);
      };
    }, [showValidationMenu]);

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
        />
      );
    }

    const styleId = cellData?.styleId;
    const style = styleId ? styles[styleId] || {} : {};
    const sparklineConfig = sparklines[cellId];

    let displayValue = formatCellValue(cellData?.value || '', style);
    if (showFormulas && cellData?.raw?.startsWith('=')) {
      displayValue = cellData.raw;
    }

    const verticalText = style.verticalText;
    const rotation = style.textRotation || 0;
    const cssRotation = rotation ? -rotation : 0;
    const hasRotation = rotation !== 0;

    const indent = style.indent || 0;
    const indentPx = indent * 10 * scale;
    const paddingLeft = style.align === 'right' ? 6 * scale : 6 * scale + indentPx;
    const paddingRight = style.align === 'right' ? 6 * scale + indentPx : 6 * scale;

    const fontSize = Math.max(scale < 0.6 ? 7 : 10, (style.fontSize || 13) * scale);

    // Compute exact spanned dimensions if this is a merged master cell
    let mergedWidthPx: number | undefined;
    let mergedHeightPx: number | undefined;
    if (masterSpan) {
      let wSum = 0;
      for (let c = masterSpan.minCol; c <= masterSpan.maxCol; c++) {
        wSum += (columnWidths[numToChar(c)] || DEFAULT_COL_WIDTH) * scale;
      }
      let hSum = 0;
      for (let r = masterSpan.minRow; r <= masterSpan.maxRow; r++) {
        if (!hiddenRowSet.has(r)) {
          hSum += (rowHeights[r] || DEFAULT_ROW_HEIGHT) * scale;
        }
      }
      mergedWidthPx = wSum;
      mergedHeightPx = Math.max((rowHeights[masterSpan.minRow] || DEFAULT_ROW_HEIGHT) * scale, hSum);
    }

    const resolvedAlignItems =
      style.verticalAlign === 'top' ? 'flex-start' : style.verticalAlign === 'bottom' ? 'flex-end' : 'center';
    const resolvedJustify =
      style.align === 'center' || style.align === 'centerAcross'
        ? 'center'
        : style.align === 'right'
        ? 'flex-end'
        : 'flex-start';

    const showFilter = Boolean(cellData?.filterButton && !isEditing);
    const isFilterSet = Boolean(
      columnFilters[colIdx] && (columnFilters[colIdx].selectedValues !== null || columnFilters[colIdx].condition)
    );
    const rightActionInset = showFilter || hasListValidation ? 22 * scale : 0;

    const baseStyle: React.CSSProperties = {
      width: mergedWidthPx ? `${mergedWidthPx}px` : '100%',
      height: mergedHeightPx ? `${mergedHeightPx}px` : '100%',
      paddingLeft: verticalText ? 0 : `${paddingLeft}px`,
      paddingRight: verticalText ? 0 : `${paddingRight + rightActionInset}px`,
      paddingTop: style.wrapText ? `${3 * scale}px` : undefined,
      paddingBottom: style.wrapText ? `${3 * scale}px` : undefined,
      display: 'flex',
      alignItems: resolvedAlignItems,
      justifyContent: resolvedJustify,
      overflow: isEditing ? 'visible' : 'hidden',
      position: masterSpan ? 'absolute' : 'relative',
      top: masterSpan ? 0 : undefined,
      left: masterSpan ? 0 : undefined,
      zIndex: masterSpan ? 15 : undefined,
      cursor: isEditing ? 'text' : 'cell',
      fontFamily: style.fontFamily || '"DM Sans", "Plus Jakarta Sans", system-ui, sans-serif',
      fontVariantNumeric: 'tabular-nums',
      fontSize: `${fontSize}px`,
      lineHeight: 1.25,
      fontWeight: style.bold ? '700' : '400',
      fontStyle: style.italic ? 'italic' : 'normal',
      textDecoration: style.underline ? 'underline' : 'none',
      backgroundColor: style.bg || (masterSpan ? '#ffffff' : 'transparent'),
      color: style.color || 'inherit',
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

    if (style.strikethrough) {
      baseStyle.textDecoration = `${baseStyle.textDecoration} line-through`;
    }

    const borderThickness = Math.max(1, 1 * scale);
    const thickBorderThickness = Math.max(2, 2 * scale);
    const doubleBorderThickness = Math.max(3, 3 * scale);

    if (style.borders) {
      const getBWidth = (s?: string) =>
        s === 'thick'
          ? `${thickBorderThickness}px`
          : s === 'double'
          ? `${doubleBorderThickness}px`
          : `${borderThickness}px`;
      const getBStyle = (s?: string) => (s === 'double' ? 'double' : s === 'dashed' ? 'dashed' : 'solid');
      if (style.borders.bottom)
        baseStyle.borderBottom = `${getBWidth(style.borders.bottom.style)} ${getBStyle(style.borders.bottom.style)} ${
          style.borders.bottom.color || '#000'
        }`;
      if (style.borders.top)
        baseStyle.borderTop = `${getBWidth(style.borders.top.style)} ${getBStyle(style.borders.top.style)} ${
          style.borders.top.color || '#000'
        }`;
      if (style.borders.left)
        baseStyle.borderLeft = `${getBWidth(style.borders.left.style)} ${getBStyle(style.borders.left.style)} ${
          style.borders.left.color || '#000'
        }`;
      if (style.borders.right)
        baseStyle.borderRight = `${getBWidth(style.borders.right.style)} ${getBStyle(style.borders.right.style)} ${
          style.borders.right.color || '#000'
        }`;
    } else if (masterSpan) {
      baseStyle.borderRight = '1px solid var(--lattice-border)';
      baseStyle.borderBottom = '1px solid var(--lattice-border)';
    }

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

    const safeHref = cellData?.link
      ? /^https?:\/\//i.test(cellData.link)
        ? cellData.link
        : `https://${cellData.link}`
      : undefined;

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
            return;
          }
          if (isTouch) {
            const now = Date.now();
            if (isActive || now - lastTapRef.current < 320) {
              lastTapRef.current = 0;
              onCellClick(cellId, false);
              onCellDoubleClick?.(cellId);
              return;
            }
            lastTapRef.current = now;
            onCellClick(cellId, false);
          } else if (e.shiftKey) {
            onCellClick(cellId, true);
          }
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (isFormulaPointingEnabled && !isEditing) return;
          if (isTouch) {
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
      >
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
            'absolute inset-0 bg-slate-400 pointer-events-none z-[5]',
            isInFill && !isInSelection ? 'opacity-20' : 'opacity-0'
          )}
          style={{ transition: 'opacity 0.15s ease-out' }}
        />

        {isEditing ? (
          <input
            ref={inputRef}
            type="text"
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
              if (hasInlineSuggestions && onInlineAutocompleteKeyDown && onInlineAutocompleteKeyDown(e.key)) {
                e.preventDefault();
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
            onBlur={() => {
              if (skipNextBlurRef.current) {
                skipNextBlurRef.current = false;
                return;
              }
              if (isIncompleteFormula(editingValue)) {
                onIncompleteFormulaBlur?.(cellId);
                requestAnimationFrame(() => {
                  inputRef.current?.focus();
                });
                return;
              }
              onCommitInlineEdit(cellId, editingValue);
            }}
            className={cn(
              'absolute top-0 left-0 min-w-full h-full z-[80] bg-white text-slate-900 px-1.5 outline-none ring-2 font-sans text-inherit shadow-md rounded-[2px]',
              guardHighlight ? 'ring-amber-500' : 'ring-blue-600'
            )}
            style={{
              fontVariantNumeric: 'tabular-nums',
              width: editingValue.length > 10 ? `${Math.min(360, editingValue.length * 8.5 + 28)}px` : '100%'
            }}
          />
        ) : sparklineConfig ? (
          <div className="relative z-0 w-full h-full flex items-center justify-center">
            <SparklineCell config={sparklineConfig} cells={cells} />
          </div>
        ) : cellData?.isCheckbox ? (
          <div className="relative z-10 w-full h-full flex items-center justify-center">
            <input
              type="checkbox"
              checked={String(cellData.value).toUpperCase() === 'TRUE'}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => onCellChange(cellId, e.target.checked ? 'TRUE' : 'FALSE')}
              aria-label={`Checkbox ${cellId}`}
              className="w-4 h-4 accent-blue-600 rounded border-slate-300 cursor-pointer"
            />
          </div>
        ) : (
          <div
            className={cn(
              'relative z-0 w-full flex',
              style.wrapText ? 'whitespace-pre-wrap break-words' : 'h-full items-center truncate'
            )}
            style={{
              alignItems: resolvedAlignItems,
              justifyContent: resolvedJustify,
              textAlign: style.align === 'center' || style.align === 'centerAcross' ? 'center' : style.align === 'right' ? 'right' : 'left'
            }}
          >
            {safeHref ? (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="text-blue-600 underline hover:text-blue-800 truncate inline-flex items-center gap-1"
              >
                <span>{displayValue || cellData?.link}</span>
              </a>
            ) : (
              displayValue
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
            <ExternalLink size={Math.max(10, 10 * scale)} />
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
              width: Math.max(16, 17 * scale),
              height: Math.max(16, 17 * scale)
            }}
          >
            {isFilterSet ? <FilterIcon size={Math.max(9, 10 * scale)} /> : <ChevronDown size={Math.max(10, 11 * scale)} />}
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
              className="absolute right-0.5 top-1/2 -translate-y-1/2 z-[26] w-5 h-5 flex items-center justify-center rounded bg-blue-50 border border-blue-200 text-blue-600 hover:bg-blue-100 transition-colors"
            >
              <ChevronDown size={12} />
            </button>

            {showValidationMenu &&
              valMenuPos &&
              createPortal(
                <div
                  ref={validationMenuRef}
                  onMouseDown={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                  className={cn(
                    'fixed z-[2010] bg-white border border-slate-200 shadow-xl rounded-xl py-1 flex flex-col overflow-y-auto ring-1 ring-slate-900/5 max-w-[calc(100vw-16px)]',
                    valMenuPos.ready && 'animate-in fade-in zoom-in-95 duration-100'
                  )}
                  style={{
                    top: valMenuPos.top,
                    bottom: valMenuPos.bottom,
                    left: valMenuPos.left,
                    width: valMenuPos.width ?? 180,
                    maxHeight: valMenuPos.maxHeight,
                    transformOrigin: valMenuPos.transformOrigin,
                    opacity: valMenuPos.ready ? 1 : 0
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
                </div>,
                document.body
              )}
          </>
        )}

        {cellData?.comment && !isEditing && (
          <>
            <div
              className="absolute top-0 right-0 w-0 h-0 border-l-transparent border-t-rose-500 z-[20] cursor-help hover:scale-125 transition-transform"
              style={{
                borderLeftWidth: `${6 * scale}px`,
                borderTopWidth: `${6 * scale}px`
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (cellRef.current) setCommentRect(cellRef.current.getBoundingClientRect());
                setIsCommentClicked(!isCommentClicked);
              }}
            />
            {(isHovered || isCommentClicked) && commentRect && (
              <CommentTooltip text={cellData.comment} rect={commentRect} />
            )}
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
    if (prev.showFormulas !== next.showFormulas) return false;
    if (prev.activeFilterCellId !== next.activeFilterCellId) return false;
    if (prev.mergeMap.masters[cellId] && (prev.columnWidths !== next.columnWidths || prev.rowHeights !== next.rowHeights)) {
      return false;
    }

    const wasEditing = prev.editingCellId === cellId;
    const isEditing = next.editingCellId === cellId;
    if (wasEditing !== isEditing) return false;
    if (isEditing && prev.editingValue !== next.editingValue) return false;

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
  charts = [],
  centerActiveCell,
  scale = 1,
  showGridlines = true,
  showFormulas = false,
  freezeHeaderRow = false,
  onSelectAll,
  onCellClick,
  onCellChange,
  onNavigate,
  onCellDoubleClick,
  onColumnResize,
  onSelectionDrag,
  onExpandGrid,
  onFill,
  onScrollToActiveCell,
  onContextMenu,
  onApplyColumnFilter,
  onSortColumn,
  onUpdateChart,
  onDeleteChart,
  formulaSession,
  onFormulaSessionChange,
  onFormulaPointRange,
  activeSheetName = 'Budget 2024',
  isExternalEditBlocking = false,
  onLiveEditChange,
  onIncompleteFormulaBlur,
  guardPulseCount = 0
}) => {
  const [isTouch, setIsTouch] = useState(false);
  const gridRef = useRef<DataGridHandle>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [domSelectionRect, setDomSelectionRect] = useState<DomSelectionRect | null>(null);
  const [formulaRefBoxes, setFormulaRefBoxes] = useState<
    Array<{ span: FormulaReferenceSpan; top: number; left: number; width: number; height: number }>
  >([]);

  const [editingCellId, setEditingCellId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState<string>('');
  const inlineInitialValueRef = useRef<string>('');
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

  const [resizingHandle, setResizingHandle] = useState<'tl' | 'br' | null>(null);
  const resizeAnchorRef = useRef<string | null>(null);
  const lastResizeTargetRef = useRef<string | null>(null);

  const [scrollPos, setScrollPos] = useState({ left: 0, top: 0 });
  const [isScrolling, setIsScrolling] = useState(false);
  const scrollTimeout = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Column Filter Popover State
  const [activeFilterMenu, setActiveFilterMenu] = useState<{
    cellId: string;
    colIdx: number;
    rowIdx: number;
  } | null>(null);
  const activeFilterAnchorRef = useRef<HTMLElement | null>(null);

  const handleOpenFilterMenu = useCallback(
    (cellId: string, colIdx: number, rowIdx: number, anchorEl: HTMLElement) => {
      activeFilterAnchorRef.current = anchorEl;
      setActiveFilterMenu((prev) => (prev?.cellId === cellId ? null : { cellId, colIdx, rowIdx }));
    },
    []
  );

  const mergeMap = useMemo(() => buildMergeMap(merges), [merges]);
  const hiddenRowSet = useMemo(() => new Set(hiddenRows), [hiddenRows]);

  // Synchronize external updates back to inline grid editor (when formula pointing updates draft)
  useEffect(() => {
    if (!editingCellId || !formulaSession || formulaSession.source !== 'grid' || formulaSession.cellId !== editingCellId) {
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
    requestAnimationFrame(() => {
      const inputEl = containerRef.current?.querySelector('[data-grid-inline-editor="true"]') as HTMLInputElement | null;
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
  }, [formulaSession, editingCellId, editingValue, onLiveEditChange]);

  // Pulse amber outline and keep focus when user tries to leave an unfinished inline Grid edit
  useEffect(() => {
    if (guardPulseCount > 0 && editingCellId) {
      setShowGridGuardHighlight(true);
      requestAnimationFrame(() => {
        const inputEl = containerRef.current?.querySelector('[data-grid-inline-editor="true"]') as HTMLInputElement | null;
        if (inputEl && document.activeElement !== inputEl) {
          inputEl.focus();
        }
      });
      const timer = setTimeout(() => setShowGridGuardHighlight(false), 1500);
      return () => clearTimeout(timer);
    }
  }, [guardPulseCount, editingCellId]);

  const refreshInlineAssist = useCallback((val: string, cursor: number) => {
    if (!val || !val.startsWith('=')) {
      setInlineSuggestions([]);
      setInlineTriggerToken(null);
      return;
    }

    const inputEl = containerRef.current?.querySelector('[data-grid-inline-editor="true"]') as HTMLInputElement | null;
    if (inputEl) {
      const rect = inputEl.getBoundingClientRect();
      setInlineEditorRect({ top: rect.top, left: rect.left, bottom: rect.bottom, width: rect.width });
    }

    let start = cursor;
    while (start > 0 && !/[\s=+\-*/(),]/.test(val[start - 1])) {
      start--;
    }
    const token = val.slice(start, cursor);
    if (token.length >= 1 && /^[a-zA-Z]+$/.test(token)) {
      const matches = FUNCTION_NAMES.filter((fn) => fn.startsWith(token.toUpperCase()));
      if (matches.length > 0) {
        setInlineSuggestions(matches);
        setInlineTriggerToken({ start, end: cursor, text: token });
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
    }
    setInlineSuggestions([]);
    setInlineTriggerToken(null);
  }, []);

  const handleStartInlineEdit = useCallback(
    (id: string, initialValue?: string) => {
      if (isExternalEditBlocking) {
        onIncompleteFormulaBlur?.(id);
        return;
      }
      const baseline = cells[id]?.raw || '';
      const val = initialValue !== undefined ? initialValue : baseline;
      inlineInitialValueRef.current = baseline;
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
    [isExternalEditBlocking, onIncompleteFormulaBlur, cells, onLiveEditChange, onFormulaSessionChange, refreshInlineAssist]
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

      onFormulaSessionChange?.({
        cellId: editingCellId,
        draft: nextVal,
        cursor: nextCursor,
        source: 'grid',
      });

      requestAnimationFrame(() => {
        const inputEl = containerRef.current?.querySelector('[data-grid-inline-editor="true"]') as HTMLInputElement | null;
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
    [inlineTriggerToken, editingCellId, editingValue, onFormulaSessionChange]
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
      onCellChange(id, finalValue);
      setEditingCellId(null);
      setShowGridGuardHighlight(false);
      setInlineSuggestions([]);
      setInlineTriggerToken(null);
      setInlineEditorRect(null);
      onLiveEditChange?.(null);
      onFormulaSessionChange?.(null);
      if (nextDir) {
        onNavigate(nextDir, false);
      }
    },
    [onCellChange, onNavigate, onLiveEditChange, onFormulaSessionChange]
  );

  const handleCancelInlineEdit = useCallback(() => {
    setEditingCellId(null);
    setShowGridGuardHighlight(false);
    setInlineSuggestions([]);
    setInlineTriggerToken(null);
    setInlineEditorRect(null);
    onLiveEditChange?.(null);
    onFormulaSessionChange?.(null);
  }, [onLiveEditChange, onFormulaSessionChange]);

  const inlineActiveFunctionHelp = useMemo(() => {
    if (!editingCellId || !editingValue.startsWith('=')) return null;
    return getActiveFunctionContext(editingValue, inlineCursorPos);
  }, [editingCellId, editingValue, inlineCursorPos]);

  const inlineLivePreview = useMemo(() => {
    if (!editingCellId || !editingValue.startsWith('=')) return null;
    return previewFormulaInHF(editingValue, activeSheetName);
  }, [editingCellId, editingValue, activeSheetName]);

  // Determine whether clicking/dragging grid cells should point cell/range references into active formula
  const activeFormulaDraft = editingCellId ? editingValue : formulaSession?.draft || '';
  const activeFormulaCursor = editingCellId ? inlineCursorRef.current : formulaSession?.cursor ?? 0;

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

  // Desktop F2 and type-to-edit support on active cell
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (editingCellId || !activeCell || isExternalEditBlocking) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'F2') {
        e.preventDefault();
        handleStartInlineEdit(activeCell);
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === '?') return;
        e.preventDefault();
        handleStartInlineEdit(activeCell, e.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeCell, editingCellId, isExternalEditBlocking, handleStartInlineEdit]);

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

  // Gesture handling for main grid interaction (Selection & Excel-Style Formula Pointing)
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
          event.target.closest('[data-grid-inline-editor="true"]') ||
          event.target.closest('[data-chart-id]'))
      ) {
        return;
      }
      if (resizingHandle) return;

      if (first) {
        const el = document.elementFromPoint(x, y);
        const cellEl = el?.closest('[data-cell-id]');
        if (cellEl) {
          const id = cellEl.getAttribute('data-cell-id')!;
          if (isFormulaPointingEnabled && onFormulaPointRange) {
            onFormulaPointRange(id, id, false);
            return { startId: id, lastId: id, isPointing: true };
          }
          onCellClick(id, state.shiftKey);
          return { startId: id, lastId: id, isPointing: false };
        }
        return null;
      }

      if (down && memo?.startId) {
        const el = document.elementFromPoint(x, y);
        const cellEl = el?.closest('[data-cell-id]');
        if (cellEl) {
          const id = cellEl.getAttribute('data-cell-id')!;
          if (memo.isPointing && onFormulaPointRange) {
            if (id !== memo.lastId) {
              memo.lastId = id;
              onFormulaPointRange(memo.startId, id, false);
            }
          } else if (id !== memo.startId && onSelectionDrag) {
            onSelectionDrag(memo.startId, id);
          }
        }
      }

      if (last && memo?.isPointing && onFormulaPointRange) {
        onFormulaPointRange(memo.startId, memo.lastId || memo.startId, true);
      }
    },
    {
      pointer: { keys: false },
      preventScroll: true,
      enabled: (!isTouch || isFormulaPointingEnabled) && !resizingHandle && (!editingCellId || isFormulaPointingEnabled)
    }
  );

  useEffect(() => {
    const checkTouch = () => setIsTouch(window.matchMedia('(pointer: coarse)').matches);
    const markTouch = () => setIsTouch(true);
    checkTouch();
    window.addEventListener('resize', checkTouch);
    window.addEventListener('touchstart', markTouch, { passive: true, once: true });
    return () => {
      window.removeEventListener('resize', checkTouch);
      window.removeEventListener('touchstart', markTouch);
    };
  }, []);

  const selectionSet = useMemo(() => new Set(selectionRange || []), [selectionRange]);
  const fillSet = useMemo(() => new Set(fillTargetRange || []), [fillTargetRange]);
  const activeCoords = useMemo(() => parseCellId(activeCell || ''), [activeCell]);

  const handleMouseEnter = useCallback((_id: string) => {}, []);

  const renderRowHeaderCell = useCallback(
    (rowId: number) => {
      const isRowActive = activeCoords?.row === rowId;
      return (
        <Tooltip content={`Row ${rowId + 1}`}>
          <div
            className={cn(
              'flex items-center justify-center w-full h-full font-semibold select-none cursor-e-resize transition-colors duration-150 tabular-nums',
              isRowActive ? 'bg-blue-50 text-blue-700 font-bold' : 'bg-slate-50 text-slate-500 hover:bg-slate-200/70'
            )}
            style={{ fontSize: `${11 * scale}px` }}
            onClick={() => onCellClick(getCellId(0, rowId), false)}
          >
            {rowId + 1}
          </div>
        </Tooltip>
      );
    },
    [activeCoords, scale, onCellClick]
  );

  const columns = useMemo((): Column<{ id: number }, { id: number }>[] => {
    return [
      {
        key: 'row-header',
        name: '',
        width: 46 * scale,
        frozen: true,
        resizable: false,
        renderCell: (props: RenderCellProps<{ id: number }, { id: number }>) => renderRowHeaderCell(props.row.id),
        renderSummaryCell: (props: RenderSummaryCellProps<{ id: number }, { id: number }>) =>
          renderRowHeaderCell(props.row.id),
        renderHeaderCell: () => (
          <div
            className="w-full h-full bg-slate-50 flex items-end justify-end p-0.5 cursor-pointer hover:bg-slate-200 transition-colors"
            onClick={() => (onSelectAll ? onSelectAll() : onCellClick('A1', false))}
          >
            <svg viewBox="0 0 10 10" className="w-3 h-3 fill-slate-400 mr-0.5 mb-0.5">
              <path d="M10 10H0L10 0z" />
            </svg>
          </div>
        )
      },
      ...Array.from({ length: size.cols }, (_, i) => {
        const colChar = numToChar(i);
        const sharedRendererProps = {
          cells,
          styles,
          mergeMap,
          validations,
          sparklines,
          columnFilters,
          columnWidths,
          rowHeights,
          hiddenRowSet,
          showFormulas,
          activeCell,
          selectionSet,
          fillSet,
          isFilling,
          isTouch,
          scale,
          editingCellId,
          editingValue,
          onEditValueChange: handleInlineValueChange,
          onInlineCursorChange: handleInlineCursorChange,
          onStartInlineEdit: handleStartInlineEdit,
          onCommitInlineEdit: handleCommitInlineEdit,
          onCancelInlineEdit: handleCancelInlineEdit,
          hasInlineSuggestions: inlineSuggestions.length > 0,
          onInlineAutocompleteKeyDown: handleInlineAutocompleteKeyDown,
          onCellDoubleClick,
          onCellChange,
          onNavigate,
          onMouseEnter: handleMouseEnter,
          onCellClick,
          isFormulaPointingEnabled,
          guardHighlight: showGridGuardHighlight,
          onIncompleteFormulaBlur,
          onContextMenu,
          activeFilterCellId: activeFilterMenu?.cellId ?? null,
          onOpenFilterMenu: handleOpenFilterMenu
        };
        return {
          key: i.toString(),
          name: colChar,
          resizable: true,
          width: (columnWidths[colChar] || 100) * scale,
          renderCell: (props: RenderCellProps<{ id: number }, { id: number }>) => (
            <CustomCellRenderer row={props.row} column={props.column} {...sharedRendererProps} />
          ),
          renderSummaryCell: (props: RenderSummaryCellProps<{ id: number }, { id: number }>) => (
            <CustomCellRenderer row={props.row} column={props.column} {...sharedRendererProps} />
          ),
          renderHeaderCell: (props) => {
            const isColActive = activeCoords?.col === i;
            return (
              <Tooltip content={`Column ${props.column.name}`}>
                <div
                  className={cn(
                    'flex items-center justify-center w-full h-full font-semibold cursor-s-resize transition-colors duration-150',
                    isColActive ? 'bg-blue-50 text-blue-700 font-bold' : 'bg-slate-50 text-slate-600 hover:bg-slate-200/70'
                  )}
                  style={{ fontSize: `${12 * scale}px` }}
                  onClick={() => onCellClick(getCellId(i, 0), false)}
                >
                  {props.column.name}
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
    showFormulas,
    activeCell,
    selectionSet,
    fillSet,
    isFilling,
    isTouch,
    scale,
    activeCoords,
    editingCellId,
    editingValue,
    activeFilterMenu,
    isFormulaPointingEnabled,
    showGridGuardHighlight,
    onIncompleteFormulaBlur,
    onFormulaPointRange,
    renderRowHeaderCell,
    handleInlineValueChange,
    handleInlineCursorChange,
    handleStartInlineEdit,
    handleCommitInlineEdit,
    handleCancelInlineEdit,
    handleOpenFilterMenu,
    onCellDoubleClick,
    onCellChange,
    onNavigate,
    handleMouseEnter,
    onCellClick,
    onSelectAll,
    onContextMenu
  ]);

  const topSummaryRows = useMemo(() => (freezeHeaderRow ? [{ id: 0 }] : undefined), [freezeHeaderRow]);

  const rows = useMemo(() => {
    const out: { id: number }[] = [];
    for (let r = freezeHeaderRow ? 1 : 0; r < size.rows; r++) {
      if (!hiddenRowSet.has(r)) {
        out.push({ id: r });
      }
    }
    return out;
  }, [size.rows, hiddenRowSet, freezeHeaderRow]);

  useEffect(() => {
    if (centerActiveCell && activeCell && gridRef.current) {
      const coords = parseCellId(activeCell);
      if (coords) {
        const targetColIdx = coords.col + 1;
        const visibleRowIdx = rows.findIndex((r) => r.id === coords.row);
        const scrollRowIdx = visibleRowIdx >= 0 ? visibleRowIdx : Math.min(coords.row, rows.length - 1);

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
  }, [centerActiveCell, activeCell, rows, columns.length, onScrollToActiveCell]);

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

  // Active pointed range bounds (used on mobile Grid Pick Mode so handles drag the pointed range)
  const activePointBounds = useMemo(() => {
    if (formulaSession?.isPickingOnGrid && formulaReferences.length > 0) {
      const last = formulaReferences[formulaReferences.length - 1];
      return {
        minRow: last.minRow,
        maxRow: last.maxRow,
        minCol: last.minCol,
        maxCol: last.maxCol,
      };
    }
    return null;
  }, [formulaSession?.isPickingOnGrid, formulaReferences]);

  const effectiveSelectionBounds = activePointBounds || selectionBounds;

  const selectionRect = useMemo(() => {
    if (!effectiveSelectionBounds) return null;

    let y = 0;
    for (let r = 0; r < effectiveSelectionBounds.minRow; r++) {
      if (!hiddenRowSet.has(r)) {
        y += (rowHeights[r] ?? DEFAULT_ROW_HEIGHT) * scale;
      }
    }
    let h = 0;
    for (let r = effectiveSelectionBounds.minRow; r <= effectiveSelectionBounds.maxRow; r++) {
      if (!hiddenRowSet.has(r)) {
        h += (rowHeights[r] ?? DEFAULT_ROW_HEIGHT) * scale;
      }
    }

    let x = 0;
    for (let c = 0; c < effectiveSelectionBounds.minCol; c++) {
      x += (columnWidths[numToChar(c)] ?? DEFAULT_COL_WIDTH) * scale;
    }
    let w = 0;
    for (let c = effectiveSelectionBounds.minCol; c <= effectiveSelectionBounds.maxCol; c++) {
      w += (columnWidths[numToChar(c)] ?? DEFAULT_COL_WIDTH) * scale;
    }

    return { x, y, w, h };
  }, [effectiveSelectionBounds, rowHeights, columnWidths, hiddenRowSet, scale]);

  // Synchronize selection box + color-coded formula reference highlights with rendered DOM cells
  useLayoutEffect(() => {
    let animId: number;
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

    animId = requestAnimationFrame(updateRect);
    return () => cancelAnimationFrame(animId);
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
  const handleFillStart = useCallback(() => {
    if (selectionRange && selectionRange.length > 0) {
      setIsFilling(true);
      setFillStartRange(selectionRange);
      setFillTargetRange(selectionRange);
    }
  }, [selectionRange]);

  const handleFillMove = useCallback(
    (x: number, y: number) => {
      if (fillStartRange && selectionBounds) {
        const el = document.elementFromPoint(x, y);
        const cellEl = el?.closest('[data-cell-id]');

        if (cellEl) {
          const id = cellEl.getAttribute('data-cell-id');
          if (!id) return;

          const hoverCoords = parseCellId(id);
          if (!hoverCoords) return;

          const { row: hRow, col: hCol } = hoverCoords;
          const { minRow, maxRow, minCol, maxCol } = selectionBounds;

          let tMinR = minRow,
            tMaxR = maxRow,
            tMinC = minCol,
            tMaxC = maxCol;

          if (hRow > maxRow) tMaxR = hRow;
          else if (hRow < minRow) tMinR = hRow;

          if (hCol > maxCol) tMaxC = hCol;
          else if (hCol < minCol) tMinC = hCol;

          const startId = getCellId(tMinC, tMinR);
          const endId = getCellId(tMaxC, tMaxR);
          setFillTargetRange(getRange(startId, endId));
        }
      }
    },
    [fillStartRange, selectionBounds]
  );

  const handleFillEnd = useCallback(() => {
    if (isFilling && fillStartRange && fillTargetRange && onFill) {
      onFill(fillStartRange, fillTargetRange);
    }
    setIsFilling(false);
    setFillStartRange(null);
    setFillTargetRange(null);
  }, [isFilling, fillStartRange, fillTargetRange, onFill]);

  // --- GLOBAL SELECTION RESIZE LOGIC (MOBILE & POINT MODE HANDLES) ---
  const handleResizeInit = useCallback(
    (_e: React.PointerEvent, handleType: 'tl' | 'br') => {
      if (!effectiveSelectionBounds) return;
      const { minRow, maxRow, minCol, maxCol } = effectiveSelectionBounds;
      const anchorRow = handleType === 'tl' ? maxRow : minRow;
      const anchorCol = handleType === 'tl' ? maxCol : minCol;
      resizeAnchorRef.current = getCellId(anchorCol, anchorRow);
      setResizingHandle(handleType);
    },
    [effectiveSelectionBounds]
  );

  useEffect(() => {
    if (!resizingHandle || !resizeAnchorRef.current) return;

    const handlePointerMove = (e: PointerEvent) => {
      e.preventDefault();

      const SCROLL_ZONE = 50;
      const SCROLL_SPEED = 15;
      const viewportHeight = window.innerHeight;
      const viewportWidth = window.innerWidth;

      let scrollX = 0;
      let scrollY = 0;

      if (e.clientY < SCROLL_ZONE + 100) scrollY = -SCROLL_SPEED;
      else if (e.clientY > viewportHeight - SCROLL_ZONE) scrollY = SCROLL_SPEED;

      if (e.clientX < SCROLL_ZONE) scrollX = -SCROLL_SPEED;
      else if (e.clientX > viewportWidth - SCROLL_ZONE) scrollX = SCROLL_SPEED;

      if ((scrollX !== 0 || scrollY !== 0) && gridRef.current?.element) {
        gridRef.current.element.scrollBy(scrollX, scrollY);
      }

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
  }, [resizingHandle, onSelectionDrag, formulaSession?.isPickingOnGrid, onFormulaPointRange]);

  const activeFilterValues = useMemo(() => {
    if (!activeFilterMenu) return [];
    return extractUniqueColumnValues(cells, activeFilterMenu.rowIdx, activeFilterMenu.colIdx);
  }, [activeFilterMenu, cells]);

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
      className={cn(
        'w-full h-full text-sm bg-white select-none relative',
        !showGridlines && 'lattice-no-gridlines',
        isFormulaPointingEnabled && 'touch-none'
      )}
      {...bindGridGestures()}
    >
      {/* Excel-Style Color-Coded Formula Reference Highlights */}
      {formulaRefBoxes.map(({ span, top, left, width, height }, idx) => (
        <div
          key={`${span.ref}-${idx}`}
          data-formula-ref-box={span.ref}
          className="absolute pointer-events-none z-[58] box-border rounded-[2px]"
          style={{
            top,
            left,
            width,
            height,
            border: `2px dashed ${span.color}`,
            backgroundColor: span.fillColor,
          }}
        >
          <span
            className="absolute -top-4 left-0 px-1 py-0 text-[9px] font-mono font-bold text-white rounded-t-sm shadow-2xs leading-tight"
            style={{ backgroundColor: span.color }}
          >
            {span.ref}
          </span>
        </div>
      ))}

      {/* Selection Overlay */}
      <SelectionOverlay
        rect={selectionRect}
        domRect={domSelectionRect}
        scroll={scrollPos}
        scale={scale}
        isScrolling={isScrolling}
        isTouch={isTouch}
        showHandles={!!formulaSession?.isPickingOnGrid}
        onFillStart={handleFillStart}
        onFillMove={handleFillMove}
        onFillEnd={handleFillEnd}
        onResizeInit={handleResizeInit}
      />

      <DataGrid
        ref={gridRef}
        columns={columns}
        rows={rows}
        topSummaryRows={topSummaryRows}
        summaryRowHeight={(rowHeights[0] || DEFAULT_ROW_HEIGHT) * scale}
        rowHeight={(row) => (rowHeights[row.id] || DEFAULT_ROW_HEIGHT) * scale}
        headerRowHeight={32 * scale}
        onColumnResize={(col, width) => {
          if (col && typeof col.name === 'string') onColumnResize(col.name, Math.round(width / scale));
        }}
        className={cn('rdg-light fill-grid h-full', !showGridlines && 'lattice-no-gridlines')}
        style={{ blockSize: '100%', border: 'none' }}
        rowKeyGetter={(r) => r.id}
        onScroll={handleScroll}
      />

      {/* Column Filter Popover */}
      {activeFilterMenu && (
        <Suspense fallback={null}>
          <FilterMenu
            isOpen={true}
            onClose={() => setActiveFilterMenu(null)}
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
      {charts.length > 0 && onUpdateChart && onDeleteChart && (
        <SheetChartOverlay
          charts={charts}
          cells={cells}
          onUpdateChart={onUpdateChart}
          onDeleteChart={onDeleteChart}
        />
      )}

      {/* Inline Cell Formula Autocomplete */}
      {editingCellId && (
        <AutocompleteList
          suggestions={inlineSuggestions}
          selectedIndex={inlineSelectedIndex}
          onSelect={applyInlineSuggestion}
          position={inlineAcPosition}
        />
      )}

      {/* Inline Cell Active Function Signature & Live Result */}
      {editingCellId &&
        editingValue.startsWith('=') &&
        inlineSuggestions.length === 0 &&
        inlineEditorRect &&
        (inlineActiveFunctionHelp || inlineLivePreview) &&
        createPortal(
          <div
            className="fixed z-[9997] bg-white/95 backdrop-blur-md text-slate-800 border border-slate-200 shadow-xl rounded-xl px-2.5 py-1.5 text-xs font-mono flex items-center flex-wrap gap-2 pointer-events-none max-w-[calc(100vw-16px)] ring-1 ring-slate-900/5"
            style={{
              top:
                inlineEditorRect.bottom + 42 >
                (typeof window !== 'undefined' ? (window.visualViewport?.height ?? window.innerHeight) : 768)
                  ? Math.max(8, inlineEditorRect.top - 36)
                  : inlineEditorRect.bottom + 4,
              left: Math.max(
                8,
                Math.min(
                  (typeof window !== 'undefined' ? (window.visualViewport?.width ?? window.innerWidth) : 1024) - 340,
                  inlineEditorRect.left
                )
              )
            }}
          >
            {inlineActiveFunctionHelp && (
              <span className="inline-flex items-center flex-wrap gap-0.5">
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
                  'text-[11px] font-semibold tabular-nums',
                  inlineLivePreview.isError ? 'text-rose-600' : 'text-emerald-700'
                )}
              >
                = {inlineLivePreview.value || '0'}
              </span>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};

export default Grid;
