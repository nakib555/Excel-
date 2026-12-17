import React, { useState } from 'react';
import { Ban, Check, Eraser, Palette } from 'lucide-react';
import { cn, getFillPatternCss } from '../../../utils';
import { CellStyle, FillPatternType } from '../../../types';
import ColorsStudioModal from '../../color/ColorsStudioModal';
import { pushRecentColor } from '../../../app/color/colorUtils';
import GroupBox from './GroupBox';
import ModernSelect from './ModernSelect';
import { FILL_PATTERN_OPTIONS, STANDARD_COLORS, THEME_COLORS } from './constants';

interface FillTabProps {
  style: CellStyle;
  onChange: (key: keyof CellStyle, val: any) => void;
  isMobile: boolean;
}

const FillTab: React.FC<FillTabProps> = ({ style, onChange, isMobile }) => {
  const [isStudioOpen, setIsStudioOpen] = useState(false);
  const [hexDraft, setHexDraft] = useState(style.bg || '');

  const currentBg = style.bg;
  const currentPattern: FillPatternType = style.fillPattern || 'none';
  const currentPatternColor = style.fillPatternColor || 'automatic';

  const selectBg = (hex: string | undefined) => {
    onChange('bg', hex);
    setHexDraft(hex || '');
    if (hex) {
      pushRecentColor(hex);
    }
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
        className="w-4 h-4 rounded-sm border border-[var(--lt-border-strong)] flex-shrink-0"
        style={{ backgroundColor: option.value === 'automatic' ? 'var(--lt-text-primary)' : option.value }}
      />
      <span className="font-mono text-[12px] text-[var(--lt-text-primary)] truncate">{option.label}</span>
    </div>
  );

  const renderPatternOption = (option: any) => (
    <div className="flex items-center gap-2.5 w-full">
      <div className="w-10 h-5 border border-[var(--lt-border-strong)] bg-[var(--lt-grid-bg)] relative overflow-hidden rounded-[2px] flex-shrink-0">
        <div
          className="absolute inset-0"
          style={getFillPatternCss(option.value, currentPatternColor)}
        />
      </div>
      <span className="text-[12px] font-medium text-[var(--lt-text-primary)] truncate">{option.label}</span>
    </div>
  );

  const activePatternCss = getFillPatternCss(currentPattern, currentPatternColor);

  return (
    <div className={cn('grid', isMobile ? 'grid-cols-1 gap-4 h-auto pb-2' : 'grid-cols-[1.45fr_1fr] gap-4 h-full min-h-0')}>
      {/* Left Pane: Background Color */}
      <GroupBox label="Background Color" className={isMobile ? 'h-auto' : 'h-full'}>
        <div className="flex flex-col gap-3.5 h-full">
          <button
            type="button"
            onClick={() => selectBg(undefined)}
            className={cn(
              'w-full h-9 px-3 rounded-lg border flex items-center justify-between text-[12.5px] font-medium transition-colors duration-150 cursor-pointer',
              !currentBg
                ? 'bg-[var(--lt-accent-soft)] border-[var(--lt-accent)] text-[var(--lt-accent-text)] font-semibold'
                : 'bg-[var(--lt-bg-surface)] border-[var(--lt-border)] text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)]'
            )}
          >
            <span className="flex items-center gap-2">
              <Ban size={14} className={!currentBg ? 'text-[var(--lt-accent)]' : 'text-[var(--lt-text-muted)]'} />
              <span>No Color</span>
            </span>
            {!currentBg && <Check size={14} className="text-[var(--lt-accent)]" />}
          </button>

          <div className="flex flex-col gap-1.5">
            <span className="text-[10.5px] font-semibold text-[var(--lt-text-muted)] uppercase tracking-wider">
              Theme Colors
            </span>
            <div className="grid grid-cols-10 gap-1">
              {THEME_COLORS.map((hex, idx) => (
                <button
                  key={`fill-theme-${hex}-${idx}`}
                  type="button"
                  data-preserve-fill="true"
                  data-swatch="true"
                  aria-label={`Fill color ${hex}`}
                  title={hex}
                  onClick={() => selectBg(hex)}
                  className={cn(
                    'aspect-square rounded-[2px] border border-[var(--lt-border)] transition-transform duration-150 hover:scale-110 hover:z-10 cursor-pointer',
                    currentBg?.toUpperCase() === hex.toUpperCase() && 'ring-2 ring-[var(--lt-accent)] ring-offset-1 z-10'
                  )}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[10.5px] font-semibold text-[var(--lt-text-muted)] uppercase tracking-wider">
              Standard Colors
            </span>
            <div className="grid grid-cols-10 gap-1">
              {STANDARD_COLORS.map((hex, idx) => (
                <button
                  key={`fill-std-${hex}-${idx}`}
                  type="button"
                  data-preserve-fill="true"
                  data-swatch="true"
                  aria-label={`Standard fill color ${hex}`}
                  title={hex}
                  onClick={() => selectBg(hex)}
                  className={cn(
                    'aspect-square rounded-[2px] border border-[var(--lt-border)] transition-transform duration-150 hover:scale-110 hover:z-10 cursor-pointer',
                    currentBg?.toUpperCase() === hex.toUpperCase() && 'ring-2 ring-[var(--lt-accent)] ring-offset-1 z-10'
                  )}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2 border-t border-[var(--lt-border)] mt-auto">
            <button
              type="button"
              onClick={() => setIsStudioOpen(true)}
              className="h-9 px-3 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] hover:bg-[var(--lt-bg-hover)] text-[12px] font-medium text-[var(--lt-text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Palette size={13} className="text-[var(--lt-accent-text)]" />
              <span>More Colors...</span>
            </button>
            <input
              type="text"
              aria-label="Fill hex color code"
              value={hexDraft}
              onChange={(e) => handleHexApply(e.target.value)}
              placeholder="#FFFFFF"
              className="flex-1 h-9 px-2.5 bg-[var(--lt-bg-surface)] border border-[var(--lt-border)] rounded-lg text-[12px] font-mono text-[var(--lt-text-primary)] placeholder:text-[var(--lt-text-muted)] focus:outline-none focus:border-[var(--lt-accent)] focus:ring-2 focus:ring-[var(--lt-accent-ring)]"
            />
          </div>

          <ColorsStudioModal
            isOpen={isStudioOpen}
            onClose={() => setIsStudioOpen(false)}
            title="Fill Color"
            role="fill"
            initialColor={currentBg}
            referenceColor={style.color || '#0F172A'}
            allowAutomatic
            automaticLabel="No Color"
            onApply={(hex) => selectBg(hex)}
            onResetAutomatic={() => selectBg(undefined)}
          />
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
                className="text-[11px] font-medium text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] flex items-center gap-1 cursor-pointer"
              >
                <Eraser size={11} />
                Clear
              </button>
            ) : undefined
          }
        >
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-[11.5px] font-medium text-[var(--lt-text-secondary)]">Pattern Color:</span>
              <ModernSelect
                ariaLabel="Pattern color"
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
              <span className="text-[11.5px] font-medium text-[var(--lt-text-secondary)]">Pattern Style:</span>
              <ModernSelect
                ariaLabel="Pattern style"
                value={currentPattern}
                onChange={(val) => onChange('fillPattern', val)}
                options={FILL_PATTERN_OPTIONS}
                renderOption={renderPatternOption}
                placeholder="None"
              />
            </div>
          </div>
        </GroupBox>

        <GroupBox label="Sample" className={isMobile ? 'h-auto' : 'flex-1 min-h-0'}>
          <div className="flex flex-col gap-2.5 h-full">
            <div
              className="flex-1 min-h-[110px] border border-[var(--lt-border-strong)] rounded-lg relative overflow-hidden"
              style={{
                backgroundColor: 'var(--lt-grid-bg)',
                backgroundImage:
                  'linear-gradient(45deg, var(--lt-bg-subtle) 25%, transparent 25%), linear-gradient(-45deg, var(--lt-bg-subtle) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, var(--lt-bg-subtle) 75%), linear-gradient(-45deg, transparent 75%, var(--lt-bg-subtle) 75%)',
                backgroundSize: '16px 16px',
                backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
              }}
            >
              <div
                data-preserve-fill="true"
                data-swatch="true"
                className="absolute inset-3 border border-[var(--lt-border-strong)] rounded"
                style={{ backgroundColor: currentBg || 'transparent' }}
              />
              {currentPattern !== 'none' && (
                <div className="absolute inset-3 rounded pointer-events-none" style={activePatternCss} />
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] text-[var(--lt-text-muted)] font-mono">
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
