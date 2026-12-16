import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Check, RotateCcw, AlignVerticalSpaceBetween } from 'lucide-react';
import { cn } from '../../../utils';
import { CellStyle } from '../../../types';
import ModernSelect from './ModernSelect';
import GroupBox from './GroupBox';
import { HORIZONTAL_ALIGN_OPTIONS, VERTICAL_ALIGN_OPTIONS } from './constants';

interface AlignmentTabProps {
  style: CellStyle;
  onChange: (key: keyof CellStyle, val: any) => void;
  isMobile: boolean;
  selectionCount?: number;
  isSelectionMerged?: boolean;
  mergeToggled?: boolean | null;
  onMergeToggle?: (merged: boolean) => void;
}

const QUICK_ANGLES = [-90, -45, 0, 45, 90] as const;

const AlignmentTab: React.FC<AlignmentTabProps> = ({
  style,
  onChange,
  isMobile,
  selectionCount = 1,
  isSelectionMerged = false,
  mergeToggled = null,
  onMergeToggle,
}) => {
  const indentEnabled =
    style.align === 'left' || style.align === 'right' || style.align === 'distributed';
  const isMergedChecked =
    mergeToggled !== null && mergeToggled !== undefined
      ? mergeToggled
      : Boolean(style.mergeCells ?? isSelectionMerged);

  const dialRef = useRef<SVGSVGElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const calculateAngle = useCallback((clientX: number, clientY: number) => {
    if (!dialRef.current) return 0;
    const rect = dialRef.current.getBoundingClientRect();
    // Center of semicircle gauge sits on the left-center (cx = 28, cy = 90 in a 140x180 viewBox)
    const originX = rect.left + (28 / 140) * rect.width;
    const originY = rect.top + rect.height / 2;
    const dx = Math.max(1, clientX - originX);
    const dy = originY - clientY; // upward = positive
    const deg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
    return Math.max(-90, Math.min(90, deg));
  }, []);

  const handleDialStart = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    setIsDragging(true);
    const pt = 'touches' in e ? e.touches[0] : e;
    const angle = calculateAngle(pt.clientX, pt.clientY);
    onChange('verticalText', false);
    onChange('textRotation', angle);
  };

  useEffect(() => {
    if (!isDragging) return;
    const handleMove = (e: MouseEvent | TouchEvent) => {
      const pt = 'touches' in e ? e.touches[0] : e;
      if (!pt) return;
      const angle = calculateAngle(pt.clientX, pt.clientY);
      onChange('verticalText', false);
      onChange('textRotation', angle);
    };
    const handleEnd = () => setIsDragging(false);

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('touchmove', handleMove, { passive: false });
    window.addEventListener('mouseup', handleEnd);
    window.addEventListener('touchend', handleEnd);
    window.addEventListener('touchcancel', handleEnd);
    window.addEventListener('blur', handleEnd);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('touchmove', handleMove);
      window.removeEventListener('mouseup', handleEnd);
      window.removeEventListener('touchend', handleEnd);
      window.removeEventListener('touchcancel', handleEnd);
      window.removeEventListener('blur', handleEnd);
    };
  }, [isDragging, calculateAngle, onChange]);

  const currentAngle = style.verticalText ? 0 : style.textRotation || 0;
  const rad = (currentAngle * Math.PI) / 180;
  const r = 74;
  const cx = 28;
  const cy = 90;
  const tipX = cx + Math.cos(rad) * r;
  const tipY = cy - Math.sin(rad) * r;

  const textControls = [
    {
      key: 'wrapText' as const,
      label: 'Wrap text',
      desc: 'Wrap lines cleanly inside cell width',
      checked: Boolean(style.wrapText),
      onToggle: (checked: boolean) => {
        if (checked) onChange('shrinkToFit', false);
        onChange('wrapText', checked);
      },
    },
    {
      key: 'shrinkToFit' as const,
      label: 'Shrink to fit',
      desc: 'Scale text down to fit column width',
      checked: Boolean(style.shrinkToFit),
      onToggle: (checked: boolean) => {
        if (checked) onChange('wrapText', false);
        onChange('shrinkToFit', checked);
      },
    },
    {
      key: 'mergeCells' as const,
      label: 'Merge cells',
      desc:
        selectionCount > 1
          ? `Combine ${selectionCount} selected cells`
          : isSelectionMerged
            ? 'Uncheck to unmerge selection'
            : 'Select 2+ cells to combine',
      checked: isMergedChecked,
      onToggle: (checked: boolean) => {
        if (onMergeToggle) onMergeToggle(checked);
        else onChange('mergeCells', checked);
      },
    },
  ];

  return (
    <div className={cn('grid', isMobile ? 'grid-cols-1 gap-4 h-auto pb-2' : 'grid-cols-[1fr_250px] gap-4 h-full min-h-0')}>
      {/* Left Column */}
      <div className="flex flex-col gap-3.5 min-h-0">
        <GroupBox label="Text Alignment">
          <div className="flex flex-col gap-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-3 items-end">
              <div className="flex flex-col gap-1.5">
                <label className="text-[11.5px] font-medium text-[var(--lt-text-secondary)]">Horizontal:</label>
                <ModernSelect
                  ariaLabel="Horizontal alignment"
                  value={style.align || 'general'}
                  options={HORIZONTAL_ALIGN_OPTIONS}
                  onChange={(val) => onChange('align', val)}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="align-indent-input"
                  className={cn('text-[11.5px] font-medium', indentEnabled ? 'text-[var(--lt-text-secondary)]' : 'text-[var(--lt-text-muted)]')}
                >
                  Indent:
                </label>
                <input
                  id="align-indent-input"
                  type="number"
                  min={0}
                  max={15}
                  disabled={!indentEnabled}
                  value={indentEnabled ? style.indent || 0 : 0}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    onChange('indent', Number.isNaN(v) ? 0 : Math.max(0, Math.min(15, v)));
                  }}
                  className={cn(
                    'h-10 sm:h-9 px-2.5 border rounded-lg text-[13px] font-mono tabular-nums outline-none transition-colors',
                    indentEnabled
                      ? 'bg-[var(--lt-bg-surface)] border-[var(--lt-border)] text-[var(--lt-text-primary)] focus:border-[var(--lt-accent)] focus:ring-2 focus:ring-[var(--lt-accent-ring)]'
                      : 'bg-[var(--lt-bg-subtle)] border-[var(--lt-border)] text-[var(--lt-text-muted)] opacity-70 cursor-not-allowed'
                  )}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11.5px] font-medium text-[var(--lt-text-secondary)]">Vertical:</label>
              <ModernSelect
                ariaLabel="Vertical alignment"
                value={style.verticalAlign || 'bottom'}
                options={VERTICAL_ALIGN_OPTIONS}
                onChange={(val) => onChange('verticalAlign', val)}
              />
            </div>
          </div>
        </GroupBox>

        <GroupBox label="Text Control">
          <div className="flex flex-col gap-2.5">
            {textControls.map((ctrl) => (
              <label key={ctrl.key} className="flex items-start gap-2.5 cursor-pointer select-none group">
                <span
                  className={cn(
                    'mt-0.5 w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 transition-colors',
                    ctrl.checked
                      ? 'bg-[var(--lt-accent)] border-[var(--lt-accent)] text-white'
                      : 'bg-[var(--lt-bg-surface)] border-[var(--lt-border-strong)]'
                  )}
                >
                  {ctrl.checked && <Check size={11} strokeWidth={3} />}
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={ctrl.checked}
                    onChange={(e) => ctrl.onToggle(e.target.checked)}
                  />
                </span>
                <span className="flex flex-col leading-tight">
                  <span className="text-[12.5px] font-medium text-[var(--lt-text-primary)]">{ctrl.label}</span>
                  <span className="text-[11px] text-[var(--lt-text-muted)]">{ctrl.desc}</span>
                </span>
              </label>
            ))}
          </div>
        </GroupBox>

        <GroupBox label="Right-to-Left">
          <div className="flex flex-col gap-1.5">
            <label className="text-[11.5px] font-medium text-[var(--lt-text-secondary)]">Text direction:</label>
            <ModernSelect
              ariaLabel="Text direction"
              value={style.textDirection || 'context'}
              options={[
                { value: 'context', label: 'Context' },
                { value: 'ltr', label: 'Left-to-Right' },
                { value: 'rtl', label: 'Right-to-Left' },
              ]}
              onChange={(val) => onChange('textDirection', val)}
            />
          </div>
        </GroupBox>
      </div>

      {/* Right Column: Excel Semicircle Orientation Dial */}
      <GroupBox label="Orientation" className={isMobile ? 'h-auto' : 'h-full'}>
        <div className="flex flex-col items-center justify-between h-full gap-3">
          <div className="flex items-center justify-center gap-3 w-full">
            {/* Stacked Vertical Text Button */}
            <button
              type="button"
              aria-pressed={Boolean(style.verticalText)}
              onClick={() => {
                const next = !style.verticalText;
                onChange('verticalText', next);
                if (next) onChange('textRotation', 0);
              }}
              className={cn(
                'w-12 h-[156px] rounded-lg border flex flex-col items-center justify-center gap-1 text-[10px] font-mono font-bold tracking-widest transition-colors duration-150 select-none cursor-pointer',
                style.verticalText
                  ? 'bg-[var(--lt-accent)] border-[var(--lt-accent)] text-white'
                  : 'bg-[var(--lt-bg-subtle)] border-[var(--lt-border)] text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]'
              )}
              title="Stack text vertically"
            >
              <AlignVerticalSpaceBetween size={12} className="mb-1 opacity-75" />
              <span>T</span>
              <span>E</span>
              <span>X</span>
              <span>T</span>
            </button>

            {/* Semicircle SVG Gauge (-90° to +90°) */}
            <svg
              ref={dialRef}
              viewBox="0 0 140 180"
              onMouseDown={handleDialStart}
              onTouchStart={handleDialStart}
              className={cn(
                'w-[140px] h-[180px] select-none touch-none',
                isDragging ? 'cursor-grabbing' : 'cursor-pointer'
              )}
              role="slider"
              aria-label="Text orientation degrees"
              aria-valuemin={-90}
              aria-valuemax={90}
              aria-valuenow={currentAngle}
            >
              {/* Arc track */}
              <path
                d={`M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r}`}
                fill="var(--lt-bg-subtle)"
                stroke="var(--lt-border)"
                strokeWidth="1.5"
              />

              {/* Degree ticks every 15°, major every 45° */}
              {Array.from({ length: 13 }, (_, idx) => {
                const deg = -90 + idx * 15;
                const a = (deg * Math.PI) / 180;
                const isMajor = deg % 45 === 0;
                const innerR = isMajor ? r - 10 : r - 5;
                const x1 = cx + Math.cos(a) * innerR;
                const y1 = cy - Math.sin(a) * innerR;
                const x2 = cx + Math.cos(a) * r;
                const y2 = cy - Math.sin(a) * r;
                return (
                  <line
                    key={deg}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={isMajor ? 'var(--lt-text-muted)' : 'var(--lt-border-strong)'}
                    strokeWidth={isMajor ? 1.5 : 1}
                  />
                );
              })}

              {/* Center horizontal axis */}
              <line x1={cx} y1={cy} x2={cx + r} y2={cy} stroke="var(--lt-border)" strokeDasharray="3 3" strokeWidth="1" />

              {/* Active text angle baseline & handle */}
              {!style.verticalText && (
                <>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={tipX}
                    y2={tipY}
                    stroke="var(--lt-accent)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <circle cx={tipX} cy={tipY} r="5.5" fill="var(--lt-bg-surface)" stroke="var(--lt-accent)" strokeWidth="2.5" />
                </>
              )}

              {/* Origin hub */}
              <circle cx={cx} cy={cy} r="4" fill="var(--lt-text-secondary)" />

              {/* Endpoint labels */}
              <text x={cx + 6} y={cy - r - 6} fontSize="9.5" fill="var(--lt-text-muted)" fontFamily="monospace">
                +90°
              </text>
              <text x={cx + r + 5} y={cy + 3} fontSize="9.5" fill="var(--lt-text-muted)" fontFamily="monospace">
                0°
              </text>
              <text x={cx + 6} y={cy + r + 12} fontSize="9.5" fill="var(--lt-text-muted)" fontFamily="monospace">
                -90°
              </text>
            </svg>
          </div>

          {/* Quick presets & Degrees input */}
          <div className="w-full flex flex-col gap-2.5 pt-2 border-t border-[var(--lt-border)]">
            <div className="flex items-center gap-1 justify-between">
              {QUICK_ANGLES.map((ang) => {
                const active = !style.verticalText && currentAngle === ang;
                return (
                  <button
                    key={ang}
                    type="button"
                    onClick={() => {
                      onChange('verticalText', false);
                      onChange('textRotation', ang);
                    }}
                    className={cn(
                      'px-1.5 py-1 rounded text-[11px] font-mono tabular-nums border transition-colors cursor-pointer',
                      active
                        ? 'bg-[var(--lt-accent)] border-[var(--lt-accent)] text-white font-semibold'
                        : 'bg-[var(--lt-bg-surface)] border-[var(--lt-border)] text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]'
                    )}
                  >
                    {ang}°
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="align-degrees-input" className="text-[12px] font-medium text-[var(--lt-text-secondary)] flex-1">
                Degrees:
              </label>
              <input
                id="align-degrees-input"
                type="number"
                min={-90}
                max={90}
                value={currentAngle}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  const clamped = Number.isNaN(v) ? 0 : Math.max(-90, Math.min(90, v));
                  onChange('verticalText', false);
                  onChange('textRotation', clamped);
                }}
                className="w-20 h-8 px-2 bg-[var(--lt-bg-surface)] border border-[var(--lt-border)] rounded-lg text-[13px] font-mono tabular-nums text-right text-[var(--lt-text-primary)] focus:outline-none focus:border-[var(--lt-accent)] focus:ring-2 focus:ring-[var(--lt-accent-ring)]"
              />
              <button
                type="button"
                aria-label="Reset orientation"
                onClick={() => {
                  onChange('textRotation', 0);
                  onChange('verticalText', false);
                }}
                className="h-8 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] hover:bg-[var(--lt-bg-hover)] text-[var(--lt-text-secondary)] transition-colors flex items-center justify-center cursor-pointer"
                title="Reset Orientation"
              >
                <RotateCcw size={13} />
              </button>
            </div>
          </div>
        </div>
      </GroupBox>
    </div>
  );
};

export default AlignmentTab;
