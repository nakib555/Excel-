import React, { useRef, useState } from 'react';
import { Ban, Check, Eraser } from 'lucide-react';
import { cn, getFillPatternCss } from '../../../utils';
import { CellStyle, FillPatternType } from '../../../types';
import GroupBox from './GroupBox';
import ModernSelect from './ModernSelect';
import { FILL_PATTERN_OPTIONS, STANDARD_COLORS, THEME_COLORS } from './constants';

interface FillTabProps {
  style: CellStyle;
  onChange: (key: keyof CellStyle, val: any) => void;
  isMobile: boolean;
}

const FillTab: React.FC<FillTabProps> = ({ style, onChange, isMobile }) => {
  const colorInputRef = useRef<HTMLInputElement>(null);
  const [hexDraft, setHexDraft] = useState(style.bg || '');

  const currentBg = style.bg;
  const currentPattern: FillPatternType = style.fillPattern || 'none';
  const currentPatternColor = style.fillPatternColor || 'automatic';

  const selectBg = (hex: string | undefined) => {
    onChange('bg', hex);
    setHexDraft(hex || '');
  };

  const handleHexApply = (raw: string) => {
    setHexDraft(raw);
    const cleaned = raw.trim();
    if (/^#[0-9a-f]{6}$/i.test(cleaned)) {
      onChange('bg', cleaned.toUpperCase());
    }
  };

  const renderColorOption = (option: any) => (
    <div className="flex items-center gap-2.5">
      <div
        className="w-4 h-4 rounded-sm border border-slate-300 flex-shrink-0"
        style={{ backgroundColor: option.value === 'automatic' ? '#0f172a' : option.value }}
      />
      <span className="font-mono text-[12px] text-slate-700 truncate">{option.label}</span>
    </div>
  );

  const renderPatternOption = (option: any) => (
    <div className="flex items-center gap-2.5 w-full">
      <div className="w-10 h-5 border border-slate-300 bg-white relative overflow-hidden rounded-[2px] flex-shrink-0">
        <div
          className="absolute inset-0"
          style={getFillPatternCss(option.value, currentPatternColor)}
        />
      </div>
      <span className="text-[12px] font-medium text-slate-700 truncate">{option.label}</span>
    </div>
  );

  const activePatternCss = getFillPatternCss(currentPattern, currentPatternColor);

  return (
    <div className={cn('grid h-full min-h-0', isMobile ? 'grid-cols-1 gap-4' : 'grid-cols-[1.45fr_1fr] gap-4')}>
      {/* Left Pane: Background Color */}
      <GroupBox label="Background Color" className="h-full">
        <div className="flex flex-col gap-3.5 h-full">
          <button
            type="button"
            onClick={() => selectBg(undefined)}
            className={cn(
              'w-full h-9 px-3 rounded-lg border flex items-center justify-between text-[12.5px] font-medium transition-colors duration-150',
              !currentBg
                ? 'bg-blue-50 border-blue-500 text-blue-700 font-semibold'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            )}
          >
            <span className="flex items-center gap-2">
              <Ban size={14} className={!currentBg ? 'text-blue-600' : 'text-slate-400'} />
              <span>No Color</span>
            </span>
            {!currentBg && <Check size={14} className="text-blue-600" />}
          </button>

          <div className="flex flex-col gap-1.5">
            <span className="text-[10.5px] font-semibold text-slate-500 uppercase tracking-wider">
              Theme Colors
            </span>
            <div className="grid grid-cols-10 gap-1">
              {THEME_COLORS.map((hex, idx) => (
                <button
                  key={`fill-theme-${hex}-${idx}`}
                  type="button"
                  aria-label={`Fill color ${hex}`}
                  title={hex}
                  onClick={() => selectBg(hex)}
                  className={cn(
                    'aspect-square rounded-[2px] border border-slate-200/90 transition-transform duration-150 hover:scale-110 hover:z-10',
                    currentBg?.toUpperCase() === hex.toUpperCase() && 'ring-2 ring-blue-600 ring-offset-1 z-10'
                  )}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[10.5px] font-semibold text-slate-500 uppercase tracking-wider">
              Standard Colors
            </span>
            <div className="grid grid-cols-10 gap-1">
              {STANDARD_COLORS.map((hex, idx) => (
                <button
                  key={`fill-std-${hex}-${idx}`}
                  type="button"
                  aria-label={`Standard fill color ${hex}`}
                  title={hex}
                  onClick={() => selectBg(hex)}
                  className={cn(
                    'aspect-square rounded-[2px] border border-slate-200/90 transition-transform duration-150 hover:scale-110 hover:z-10',
                    currentBg?.toUpperCase() === hex.toUpperCase() && 'ring-2 ring-blue-600 ring-offset-1 z-10'
                  )}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2 border-t border-slate-100 mt-auto">
            <input
              ref={colorInputRef}
              type="color"
              aria-label="Custom fill color picker"
              value={currentBg && /^#[0-9a-f]{6}$/i.test(currentBg) ? currentBg : '#3B82F6'}
              onChange={(e) => selectBg(e.target.value.toUpperCase())}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => colorInputRef.current?.click()}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12px] font-medium text-slate-700 transition-colors"
            >
              More Colors...
            </button>
            <input
              type="text"
              aria-label="Fill hex color code"
              value={hexDraft}
              onChange={(e) => handleHexApply(e.target.value)}
              placeholder="#FFFFFF"
              className="flex-1 h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-[12px] font-mono text-slate-800 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
        </div>
      </GroupBox>

      {/* Right Pane: Pattern & Sample */}
      <div className="flex flex-col gap-3.5 min-h-0">
        <GroupBox
          label="Pattern"
          rightSlot={
            currentPattern !== 'none' ? (
              <button
                type="button"
                onClick={() => {
                  onChange('fillPattern', 'none');
                  onChange('fillPatternColor', undefined);
                }}
                className="text-[11px] font-medium text-slate-500 hover:text-slate-800 flex items-center gap-1"
              >
                <Eraser size={11} />
                Clear
              </button>
            ) : undefined
          }
        >
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-[11.5px] font-medium text-slate-600">Pattern Color:</span>
              <ModernSelect
                value={currentPatternColor}
                onChange={(val) => onChange('fillPatternColor', val === 'automatic' ? undefined : val)}
                options={[
                  { value: 'automatic', label: 'Automatic' },
                  ...Array.from(new Set([...STANDARD_COLORS, ...THEME_COLORS.slice(0, 20)])).map((c) => ({
                    value: c,
                    label: c,
                  })),
                ]}
                renderOption={renderColorOption}
                placeholder="Automatic"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11.5px] font-medium text-slate-600">Pattern Style:</span>
              <ModernSelect
                value={currentPattern}
                onChange={(val) => onChange('fillPattern', val)}
                options={FILL_PATTERN_OPTIONS}
                renderOption={renderPatternOption}
                placeholder="None"
              />
            </div>
          </div>
        </GroupBox>

        <GroupBox label="Sample" className="flex-1 min-h-0">
          <div className="flex flex-col gap-2.5 h-full">
            <div
              className="flex-1 min-h-[110px] border border-slate-300 rounded-lg relative overflow-hidden"
              style={{
                backgroundColor: '#ffffff',
                backgroundImage:
                  'linear-gradient(45deg, #f1f5f9 25%, transparent 25%), linear-gradient(-45deg, #f1f5f9 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f1f5f9 75%), linear-gradient(-45deg, transparent 75%, #f1f5f9 75%)',
                backgroundSize: '16px 16px',
                backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
              }}
            >
              <div
                className="absolute inset-3 border border-slate-300 rounded"
                style={{ backgroundColor: currentBg || 'transparent' }}
              />
              {currentPattern !== 'none' && (
                <div className="absolute inset-3 rounded pointer-events-none" style={activePatternCss} />
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
              <span>{currentBg ? `Fill: ${currentBg}` : 'No background fill'}</span>
              <span>
                {currentPattern !== 'none'
                  ? FILL_PATTERN_OPTIONS.find((p) => p.value === currentPattern)?.label
                  : 'Solid'}
              </span>
            </div>
          </div>
        </GroupBox>
      </div>
    </div>
  );
};

export default FillTab;
