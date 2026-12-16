import React, { useState, useRef } from 'react';
import { Ban, Square, Grid2X2, Palette } from 'lucide-react';
import { cn } from '../../../utils';
import { BorderRangeConfig, CellBorder, CellStyle } from '../../../types';
import GroupBox from './GroupBox';
import { BORDER_LINE_STYLES, STANDARD_COLORS, THEME_COLORS } from './constants';

interface BorderTabProps {
  style: CellStyle;
  onChange: (key: keyof CellStyle, val: any) => void;
  isMobile: boolean;
  selectionCount?: number;
  borderConfig?: BorderRangeConfig | null;
  onBorderConfigChange?: (cfg: BorderRangeConfig, previewBorders: CellStyle['borders']) => void;
}

type LineStyleId = CellBorder['style'];
type EdgeKey =
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'insideHorizontal'
  | 'insideVertical'
  | 'diagonalUp'
  | 'diagonalDown';

const BorderTab: React.FC<BorderTabProps> = ({
  style,
  onChange,
  isMobile,
  selectionCount = 1,
  borderConfig,
  onBorderConfigChange,
}) => {
  const [lineStyle, setLineStyle] = useState<LineStyleId>('thin');
  const [lineColor, setLineColor] = useState<string>('#000000');
  const [showColorPalette, setShowColorPalette] = useState(false);
  const nativeColorRef = useRef<HTMLInputElement>(null);

  const isMultiCell = selectionCount > 1;
  const currentBorders = style.borders || {};

  // Build unified active edge view combining initial CellStyle['borders'] + any BorderRangeConfig edits
  const activeEdges: Record<EdgeKey, CellBorder | null | undefined> = {
    top: borderConfig && 'top' in borderConfig ? borderConfig.top : currentBorders.top,
    bottom: borderConfig && 'bottom' in borderConfig ? borderConfig.bottom : currentBorders.bottom,
    left: borderConfig && 'left' in borderConfig ? borderConfig.left : currentBorders.left,
    right: borderConfig && 'right' in borderConfig ? borderConfig.right : currentBorders.right,
    insideHorizontal: borderConfig?.insideHorizontal,
    insideVertical: borderConfig?.insideVertical,
    diagonalUp:
      borderConfig && 'diagonalUp' in borderConfig ? borderConfig.diagonalUp : currentBorders.diagonalUp,
    diagonalDown:
      borderConfig && 'diagonalDown' in borderConfig ? borderConfig.diagonalDown : currentBorders.diagonalDown,
  };

  const commitConfig = (nextCfg: BorderRangeConfig) => {
    const previewBorders: CellStyle['borders'] = {};
    (['top', 'bottom', 'left', 'right', 'diagonalUp', 'diagonalDown'] as const).forEach((side) => {
      const val = side in nextCfg ? nextCfg[side] : currentBorders[side];
      if (val && val.style !== 'none') {
        previewBorders[side] = val;
      }
    });

    if (onBorderConfigChange) {
      onBorderConfigChange(nextCfg, Object.keys(previewBorders).length ? previewBorders : undefined);
    } else {
      onChange('borders', Object.keys(previewBorders).length ? previewBorders : undefined);
    }
  };

  const toggleEdge = (edge: EdgeKey) => {
    const baseCfg: BorderRangeConfig = borderConfig ? { ...borderConfig, clearAll: false } : {};
    const existing = activeEdges[edge];

    if (lineStyle === 'none') {
      baseCfg[edge] = null;
      commitConfig(baseCfg);
      return;
    }

    if (existing && existing.style === lineStyle && existing.color === lineColor) {
      baseCfg[edge] = null;
    } else {
      baseCfg[edge] = { style: lineStyle, color: lineColor };
    }
    commitConfig(baseCfg);
  };

  const applyPreset = (preset: 'none' | 'outline' | 'inside') => {
    if (preset === 'none') {
      commitConfig({
        clearAll: true,
        top: null,
        bottom: null,
        left: null,
        right: null,
        insideHorizontal: null,
        insideVertical: null,
        diagonalUp: null,
        diagonalDown: null,
      });
      return;
    }

    const baseCfg: BorderRangeConfig = borderConfig ? { ...borderConfig, clearAll: false } : {};
    const b: CellBorder | null = lineStyle === 'none' ? null : { style: lineStyle, color: lineColor };

    if (preset === 'outline') {
      baseCfg.top = b;
      baseCfg.bottom = b;
      baseCfg.left = b;
      baseCfg.right = b;
    } else if (preset === 'inside' && isMultiCell) {
      baseCfg.insideHorizontal = b;
      baseCfg.insideVertical = b;
    }
    commitConfig(baseCfg);
  };

  const getEdgeCss = (edge: EdgeKey): string => {
    const b = activeEdges[edge];
    if (!b || b.style === 'none') return '1px dashed #e2e8f0';
    const width = b.style === 'thick' || b.style === 'double' ? '3px' : b.style === 'medium' ? '2px' : '1px';
    const borderType =
      b.style === 'double'
        ? 'double'
        : b.style === 'dashed'
          ? 'dashed'
          : b.style === 'dotted'
            ? 'dotted'
            : 'solid';
    return `${width} ${borderType} ${b.color}`;
  };

  const isEdgeOn = (edge: EdgeKey) => Boolean(activeEdges[edge] && activeEdges[edge]!.style !== 'none');

  const renderStyleLinePreview = (id: LineStyleId) => {
    if (id === 'none') {
      return <span className="text-[11.5px] text-slate-500">None</span>;
    }
    const borderCss =
      id === 'thin'
        ? 'border-b border-[var(--lt-text-primary)]'
        : id === 'medium'
          ? 'border-b-2 border-[var(--lt-text-primary)]'
          : id === 'thick'
            ? 'border-b-[3px] border-[var(--lt-text-primary)]'
            : id === 'dashed'
              ? 'border-b-2 border-dashed border-[var(--lt-text-primary)]'
              : id === 'dotted'
                ? 'border-b-2 border-dotted border-[var(--lt-text-primary)]'
                : 'border-b-[4px] border-double border-[var(--lt-text-primary)]';
    return <div className={cn('w-full h-0', borderCss)} />;
  };

  return (
    <div className={cn('grid h-full min-h-0', isMobile ? 'grid-cols-1 gap-4' : 'grid-cols-[235px_1fr] gap-4')}>
      {/* Left Column: Line Style & Color */}
      <GroupBox label="Line" className="h-full">
        <div className="flex flex-col gap-3.5 h-full">
          <div className="flex flex-col gap-1.5">
            <span className="text-[11.5px] font-semibold text-slate-600">Style:</span>
            <div className="border border-slate-200 rounded-lg bg-white p-1 flex flex-col gap-0.5">
              {BORDER_LINE_STYLES.map((item) => {
                const active = lineStyle === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLineStyle(item.id)}
                    className={cn(
                      'w-full h-8 px-3 rounded-md flex items-center justify-between gap-3 transition-colors duration-150',
                      active ? 'bg-blue-50 ring-1 ring-blue-500' : 'hover:bg-slate-50'
                    )}
                    aria-pressed={active}
                    aria-label={`${item.label} line style`}
                  >
                    <div className="flex-1 flex items-center">{renderStyleLinePreview(item.id)}</div>
                    <span className="text-[10.5px] text-slate-500 font-medium">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 mt-auto relative">
            <span className="text-[11.5px] font-semibold text-slate-600">Color:</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-expanded={showColorPalette}
                onClick={() => setShowColorPalette((v) => !v)}
                className="flex-1 h-9 px-2.5 bg-white border border-slate-200 hover:border-slate-300 rounded-lg flex items-center justify-between text-[12px] text-slate-800"
              >
                <span className="flex items-center gap-2">
                  <span
                    className="w-4 h-4 rounded-sm border border-slate-300"
                    style={{ backgroundColor: lineColor }}
                  />
                  <span className="font-mono">{lineColor === '#000000' ? 'Automatic' : lineColor}</span>
                </span>
                <Palette size={13} className="text-slate-400" />
              </button>

              <input
                ref={nativeColorRef}
                type="color"
                aria-label="Custom border color"
                value={/^#[0-9a-f]{6}$/i.test(lineColor) ? lineColor : '#000000'}
                onChange={(e) => setLineColor(e.target.value.toUpperCase())}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => nativeColorRef.current?.click()}
                className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11.5px] font-medium text-slate-700"
              >
                Hex
              </button>
            </div>

            {showColorPalette && (
              <div className="p-2.5 rounded-xl border border-slate-200 bg-white shadow-lg flex flex-col gap-2">
                <div className="grid grid-cols-10 gap-1">
                  {THEME_COLORS.slice(0, 30).map((hex, i) => (
                    <button
                      key={`bdr-theme-${hex}-${i}`}
                      type="button"
                      aria-label={`Border color ${hex}`}
                      onClick={() => {
                        setLineColor(hex);
                        setShowColorPalette(false);
                      }}
                      className={cn(
                        'aspect-square rounded-[2px] border border-slate-200/80',
                        lineColor === hex && 'ring-2 ring-blue-600 ring-offset-1'
                      )}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <div className="grid grid-cols-10 gap-1 pt-1 border-t border-slate-100">
                  {STANDARD_COLORS.map((hex, i) => (
                    <button
                      key={`bdr-std-${hex}-${i}`}
                      type="button"
                      aria-label={`Standard border color ${hex}`}
                      onClick={() => {
                        setLineColor(hex);
                        setShowColorPalette(false);
                      }}
                      className={cn(
                        'aspect-square rounded-[2px] border border-slate-200/80',
                        lineColor === hex && 'ring-2 ring-blue-600 ring-offset-1'
                      )}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </GroupBox>

      {/* Right Column: Presets + Interactive Diagram */}
      <div className="flex flex-col gap-3.5 min-h-0">
        <GroupBox label="Presets">
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => applyPreset('none')}
              className="py-2 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex flex-col items-center gap-1.5 transition-colors"
            >
              <Ban size={18} className="text-slate-500" />
              <span className="text-[11.5px] font-semibold text-slate-700">None</span>
            </button>

            <button
              type="button"
              onClick={() => applyPreset('outline')}
              className="py-2 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex flex-col items-center gap-1.5 transition-colors"
            >
              <Square size={18} className="text-slate-800" strokeWidth={2.4} />
              <span className="text-[11.5px] font-semibold text-slate-700">Outline</span>
            </button>

            <button
              type="button"
              disabled={!isMultiCell}
              onClick={() => applyPreset('inside')}
              title={isMultiCell ? 'Apply interior grid borders' : 'Select 2 or more cells for Inside borders'}
              className={cn(
                'py-2 px-3 rounded-lg border flex flex-col items-center gap-1.5 transition-colors',
                isMultiCell
                  ? 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                  : 'border-slate-100 bg-slate-50 text-slate-300 cursor-not-allowed'
              )}
            >
              <Grid2X2 size={18} />
              <span className="text-[11.5px] font-semibold">Inside</span>
            </button>
          </div>
        </GroupBox>

        <GroupBox
          label="Border"
          className="flex-1 min-h-0"
          rightSlot={
            <span className="text-[10.5px] text-slate-400">
              {isMultiCell ? 'Range preview (outer + inside)' : 'Single cell preview'}
            </span>
          }
        >
          <div className="flex flex-col items-center justify-center flex-1 gap-3 py-1">
            {/* Edge toggle bar + Interactive diagram */}
            <div className="flex items-center gap-4">
              {/* Left quick edge buttons */}
              <div className="flex flex-col gap-2">
                {(
                  [
                    { key: 'top', label: 'Top', icon: '▀' },
                    { key: 'insideHorizontal', label: 'Inside H', icon: '─', disabled: !isMultiCell },
                    { key: 'bottom', label: 'Bottom', icon: '▄' },
                    { key: 'diagonalDown', label: 'Diag \\', icon: '╲' },
                  ] as const
                ).map((btn) => (
                  <button
                    key={btn.key}
                    type="button"
                    disabled={'disabled' in btn && btn.disabled}
                    onClick={() => toggleEdge(btn.key)}
                    className={cn(
                      'w-16 h-8 px-2 rounded-md border text-[11px] font-medium flex items-center justify-between transition-colors',
                      'disabled' in btn && btn.disabled
                        ? 'bg-slate-50 border-slate-100 text-slate-300 cursor-not-allowed'
                        : isEdgeOn(btn.key)
                          ? 'bg-blue-50 border-blue-500 text-blue-700 font-semibold'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    )}
                  >
                    <span className="font-mono text-[12px]">{btn.icon}</span>
                    <span>{btn.label}</span>
                  </button>
                ))}
              </div>

              {/* Interactive Cell / Range Preview Box */}
              <div
                data-preserve-fill="true"
                className="relative w-36 h-36 bg-white select-none"
                style={{
                  borderTop: getEdgeCss('top'),
                  borderBottom: getEdgeCss('bottom'),
                  borderLeft: getEdgeCss('left'),
                  borderRight: getEdgeCss('right'),
                }}
              >
                {/* Inside horizontal & vertical dividers for multi-cell */}
                {isMultiCell ? (
                  <>
                    <div
                      className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-0 pointer-events-none"
                      style={{ borderTop: getEdgeCss('insideHorizontal') }}
                    />
                    <div
                      className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-0 pointer-events-none"
                      style={{ borderLeft: getEdgeCss('insideVertical') }}
                    />
                  </>
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <span className="text-[12px] font-medium text-slate-400">Text</span>
                  </div>
                )}

                {/* Diagonals */}
                {(isEdgeOn('diagonalUp') || isEdgeOn('diagonalDown')) && (
                  <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
                    {isEdgeOn('diagonalUp') && (
                      <line
                        x1="0"
                        y1="100"
                        x2="100"
                        y2="0"
                        stroke={activeEdges.diagonalUp?.color || '#000000'}
                        strokeWidth={
                          activeEdges.diagonalUp?.style === 'thick'
                            ? 3
                            : activeEdges.diagonalUp?.style === 'medium'
                              ? 2
                              : 1.2
                        }
                        strokeDasharray={
                          activeEdges.diagonalUp?.style === 'dashed'
                            ? '6 4'
                            : activeEdges.diagonalUp?.style === 'dotted'
                              ? '2 3'
                              : undefined
                        }
                      />
                    )}
                    {isEdgeOn('diagonalDown') && (
                      <line
                        x1="0"
                        y1="0"
                        x2="100"
                        y2="100"
                        stroke={activeEdges.diagonalDown?.color || '#000000'}
                        strokeWidth={
                          activeEdges.diagonalDown?.style === 'thick'
                            ? 3
                            : activeEdges.diagonalDown?.style === 'medium'
                              ? 2
                              : 1.2
                        }
                        strokeDasharray={
                          activeEdges.diagonalDown?.style === 'dashed'
                            ? '6 4'
                            : activeEdges.diagonalDown?.style === 'dotted'
                              ? '2 3'
                              : undefined
                        }
                      />
                    )}
                  </svg>
                )}

                {/* Direct click hotspots */}
                <button
                  type="button"
                  aria-label="Toggle top border"
                  onClick={() => toggleEdge('top')}
                  className="absolute top-0 left-3 right-3 h-4 hover:bg-blue-500/10 cursor-pointer"
                />
                <button
                  type="button"
                  aria-label="Toggle bottom border"
                  onClick={() => toggleEdge('bottom')}
                  className="absolute bottom-0 left-3 right-3 h-4 hover:bg-blue-500/10 cursor-pointer"
                />
                <button
                  type="button"
                  aria-label="Toggle left border"
                  onClick={() => toggleEdge('left')}
                  className="absolute left-0 top-3 bottom-3 w-4 hover:bg-blue-500/10 cursor-pointer"
                />
                <button
                  type="button"
                  aria-label="Toggle right border"
                  onClick={() => toggleEdge('right')}
                  className="absolute right-0 top-3 bottom-3 w-4 hover:bg-blue-500/10 cursor-pointer"
                />
                {isMultiCell && (
                  <>
                    <button
                      type="button"
                      aria-label="Toggle inside horizontal border"
                      onClick={() => toggleEdge('insideHorizontal')}
                      className="absolute left-4 right-4 top-1/2 -translate-y-1/2 h-4 hover:bg-blue-500/10 cursor-pointer"
                    />
                    <button
                      type="button"
                      aria-label="Toggle inside vertical border"
                      onClick={() => toggleEdge('insideVertical')}
                      className="absolute top-4 bottom-4 left-1/2 -translate-x-1/2 w-4 hover:bg-blue-500/10 cursor-pointer"
                    />
                  </>
                )}
              </div>

              {/* Right quick edge buttons */}
              <div className="flex flex-col gap-2">
                {(
                  [
                    { key: 'left', label: 'Left', icon: '▌' },
                    { key: 'insideVertical', label: 'Inside V', icon: '│', disabled: !isMultiCell },
                    { key: 'right', label: 'Right', icon: '▐' },
                    { key: 'diagonalUp', label: 'Diag /', icon: '╱' },
                  ] as const
                ).map((btn) => (
                  <button
                    key={btn.key}
                    type="button"
                    disabled={'disabled' in btn && btn.disabled}
                    onClick={() => toggleEdge(btn.key)}
                    className={cn(
                      'w-16 h-8 px-2 rounded-md border text-[11px] font-medium flex items-center justify-between transition-colors',
                      'disabled' in btn && btn.disabled
                        ? 'bg-slate-50 border-slate-100 text-slate-300 cursor-not-allowed'
                        : isEdgeOn(btn.key)
                          ? 'bg-blue-50 border-blue-500 text-blue-700 font-semibold'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    )}
                  >
                    <span className="font-mono text-[12px]">{btn.icon}</span>
                    <span>{btn.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[11px] text-slate-500 text-center">
              Choose a line style and color, then click presets, buttons, or diagram edges.
            </p>
          </div>
        </GroupBox>
      </div>
    </div>
  );
};

export default BorderTab;
