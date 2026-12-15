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
    <div className={cn('grid h-full min-h-0', isMobile ? 'grid-cols-1 gap-4' : 'grid-cols-[1fr_250px] gap-4')}>
      {/* Left Column */}
      <div className="flex flex-col gap-3.5 min-h-0">
        <GroupBox label="Text Alignment">
          <div className="flex flex-col gap-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-3 items-end">
              <div className="flex flex-col gap-1.5">
                <label className="text-[11.5px] font-medium text-slate-600">Horizontal:</label>
                <ModernSelect
                  value={style.align || 'general'}
                  options={HORIZONTAL_ALIGN_OPTIONS}
                  onChange={(val) => onChange('align', val)}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="align-indent-input"
                  className={cn('text-[11.5px] font-medium', indentEnabled ? 'text-slate-600' : 'text-slate-400')}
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
                    'h-9 px-2.5 border rounded-lg text-[13px] font-mono tabular-nums outline-none transition-colors',
                    indentEnabled
                      ? 'bg-white border-slate-200 text-slate-800 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15'
                      : 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                  )}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11.5px] font-medium text-slate-600">Vertical:</label>
              <ModernSelect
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
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-white border-slate-300 group-hover:border-slate-400'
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
                  <span className="text-[12.5px] font-medium text-slate-800">{ctrl.label}</span>
                  <span className="text-[11px] text-slate-500">{ctrl.desc}</span>
                </span>
              </label>
            ))}
          </div>
        </GroupBox>

        <GroupBox label="Right-to-Left">
          <div className="flex flex-col gap-1.5">
            <label className="text-[11.5px] font-medium text-slate-600">Text direction:</label>
            <ModernSelect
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
      <GroupBox label="Orientation" className="h-full">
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
                'w-12 h-[156px] rounded-lg border flex flex-col items-center justify-center gap-1 text-[10px] font-mono font-bold tracking-widest transition-colors duration-150 select-none',
                style.verticalText
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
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
                fill="#f8fafc"
                stroke="#e2e8f0"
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
                    stroke={isMajor ? '#64748b' : '#cbd5e1'}
                    strokeWidth={isMajor ? 1.5 : 1}
                  />
                );
              })}

              {/* Center horizontal axis */}
              <line x1={cx} y1={cy} x2={cx + r} y2={cy} stroke="#e2e8f0" strokeDasharray="3 3" strokeWidth="1" />

              {/* Active text angle baseline & handle */}
              {!style.verticalText && (
                <>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={tipX}
                    y2={tipY}
                    stroke="#2563eb"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <circle cx={tipX} cy={tipY} r="5.5" fill="#ffffff" stroke="#2563eb" strokeWidth="2.5" />
                </>
              )}

              {/* Origin hub */}
              <circle cx={cx} cy={cy} r="4" fill="#334155" />

              {/* Endpoint labels */}
              <text x={cx + 6} y={cy - r - 6} fontSize="9.5" fill="#64748b" fontFamily="monospace">
                +90°
              </text>
              <text x={cx + r + 5} y={cy + 3} fontSize="9.5" fill="#64748b" fontFamily="monospace">
                0°
              </text>
              <text x={cx + 6} y={cy + r + 12} fontSize="9.5" fill="#64748b" fontFamily="monospace">
                -90°
              </text>
            </svg>
          </div>

          {/* Quick presets & Degrees input */}
          <div className="w-full flex flex-col gap-2.5 pt-2 border-t border-slate-100">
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
                      'px-1.5 py-1 rounded text-[11px] font-mono tabular-nums border transition-colors',
                      active
                        ? 'bg-blue-600 border-blue-600 text-white font-semibold'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    )}
                  >
                    {ang}°
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="align-degrees-input" className="text-[12px] font-medium text-slate-600 flex-1">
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
                className="w-20 h-8 px-2 bg-white border border-slate-200 rounded-lg text-[13px] font-mono tabular-nums text-right text-slate-800 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
              <button
                type="button"
                aria-label="Reset orientation"
                onClick={() => {
                  onChange('textRotation', 0);
                  onChange('verticalText', false);
                }}
                className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 transition-colors flex items-center justify-center"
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
