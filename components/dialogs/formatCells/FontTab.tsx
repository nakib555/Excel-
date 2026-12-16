import React, { useMemo, useState, useRef } from 'react';
import { Check, Search, Palette } from 'lucide-react';
import { cn } from '../../../utils';
import { CellStyle, UnderlineStyle } from '../../../types';
import ModernSelect from './ModernSelect';
import ScrollableList from './ScrollableList';
import GroupBox from './GroupBox';
import {
  FONT_SIZES,
  SPREADSHEET_FONTS,
  STANDARD_COLORS,
  THEME_COLORS,
  UNDERLINE_STYLE_OPTIONS,
} from './constants';

interface FontTabProps {
  style: CellStyle;
  onChange: (key: keyof CellStyle, val: any) => void;
  isMobile: boolean;
  sampleValue?: string;
}

const FONT_STYLE_OPTIONS = [
  { value: 'Regular', label: 'Regular', bold: false, italic: false },
  { value: 'Italic', label: 'Italic', bold: false, italic: true },
  { value: 'Bold', label: 'Bold', bold: true, italic: false },
  { value: 'Bold Italic', label: 'Bold Italic', bold: true, italic: true },
] as const;

const FontTab: React.FC<FontTabProps> = ({ style, onChange, isMobile, sampleValue = '' }) => {
  const [fontFilter, setFontFilter] = useState('');
  const [showColorPalette, setShowColorPalette] = useState(false);
  const nativeColorRef = useRef<HTMLInputElement>(null);

  const activeFont = style.fontFamily || 'Calibri';
  const activeSize = style.fontSize || 11;
  const currentStyleVal =
    style.bold && style.italic
      ? 'Bold Italic'
      : style.bold
        ? 'Bold'
        : style.italic
          ? 'Italic'
          : 'Regular';

  const currentUnderline: UnderlineStyle =
    style.underlineStyle && style.underlineStyle !== 'none'
      ? style.underlineStyle
      : style.underline
        ? 'single'
        : 'none';

  const filteredFonts = useMemo(() => {
    const base = SPREADSHEET_FONTS.includes(activeFont)
      ? SPREADSHEET_FONTS
      : [activeFont, ...SPREADSHEET_FONTS];
    if (!fontFilter.trim()) return base;
    const q = fontFilter.trim().toLowerCase();
    return base.filter((f) => f.toLowerCase().includes(q));
  }, [fontFilter, activeFont]);

  const handleStyleSelect = (val: string) => {
    const match = FONT_STYLE_OPTIONS.find((s) => s.value === val);
    if (!match) return;
    onChange('bold', match.bold);
    onChange('italic', match.italic);
  };

  const handleUnderlineChange = (val: UnderlineStyle) => {
    onChange('underlineStyle', val);
    onChange('underline', val !== 'none');
  };

  const previewText = sampleValue.trim() || 'AaBbCcYyZz';

  const getUnderlinePreviewStyle = (): React.CSSProperties => {
    const lineColor = style.color || 'var(--lt-text-primary)';
    switch (currentUnderline) {
      case 'single':
        return { textDecorationLine: style.strikethrough ? 'underline line-through' : 'underline' };
      case 'double':
        return {
          textDecorationLine: style.strikethrough ? 'underline line-through' : 'underline',
          textDecorationStyle: 'double',
        };
      case 'singleAccounting':
        return {
          borderBottom: `1px solid ${lineColor}`,
          paddingBottom: '2px',
          textDecorationLine: style.strikethrough ? 'line-through' : undefined,
        };
      case 'doubleAccounting':
        return {
          borderBottom: `3px double ${lineColor}`,
          paddingBottom: '2px',
          textDecorationLine: style.strikethrough ? 'line-through' : undefined,
        };
      case 'none':
      default:
        return {
          textDecorationLine: style.strikethrough ? 'line-through' : undefined,
        };
    }
  };

  return (
    <div className="flex flex-col h-full gap-4 min-h-0">
      {/* Top Row: Font / Font Style / Size */}
      <div className={cn('grid gap-3.5', isMobile ? 'grid-cols-1' : 'grid-cols-[1.6fr_1.15fr_0.85fr]')}>
        {/* Font Family */}
        <div className="flex flex-col gap-1.5">
          <span className="text-[11.5px] font-semibold text-slate-600">Font:</span>
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={fontFilter}
              onChange={(e) => setFontFilter(e.target.value)}
              placeholder="Filter typefaces..."
              className="w-full h-8 pl-8 pr-2.5 text-[12px] bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
          {isMobile ? (
            <ModernSelect
              searchable
              value={activeFont}
              options={filteredFonts.map((f) => ({
                value: f,
                label: <span style={{ fontFamily: f }}>{f}</span>,
                searchTerms: f,
              }))}
              onChange={(val) => onChange('fontFamily', val)}
            />
          ) : (
            <ScrollableList
              ariaLabel="Font family"
              items={filteredFonts}
              selected={activeFont}
              onSelect={(val) => onChange('fontFamily', val)}
              itemStyle={(item) => ({ fontFamily: String(item) })}
              className="h-[136px]"
            />
          )}
        </div>

        {/* Font Style */}
        <div className="flex flex-col gap-1.5">
          <span className="text-[11.5px] font-semibold text-slate-600">Font style:</span>
          <div className="h-8 px-2.5 flex items-center bg-slate-50 border border-slate-200 rounded-lg text-[12px] font-medium text-slate-700">
            {currentStyleVal}
          </div>
          {isMobile ? (
            <ModernSelect
              value={currentStyleVal}
              options={FONT_STYLE_OPTIONS.map((s) => ({
                value: s.value,
                label: (
                  <span style={{ fontWeight: s.bold ? 700 : 400, fontStyle: s.italic ? 'italic' : 'normal' }}>
                    {s.label}
                  </span>
                ),
              }))}
              onChange={handleStyleSelect}
            />
          ) : (
            <ScrollableList
              ariaLabel="Font style"
              items={FONT_STYLE_OPTIONS.map((s) => ({
                value: s.value,
                label: s.label,
                style: {
                  fontWeight: s.bold ? 700 : 400,
                  fontStyle: s.italic ? 'italic' : 'normal',
                },
              }))}
              selected={currentStyleVal}
              onSelect={handleStyleSelect}
              className="h-[136px]"
            />
          )}
        </div>

        {/* Size */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="font-size-input" className="text-[11.5px] font-semibold text-slate-600">
            Size:
          </label>
          <input
            id="font-size-input"
            type="number"
            min={8}
            max={72}
            value={activeSize}
            onChange={(e) => {
              const parsed = parseInt(e.target.value, 10);
              if (!Number.isNaN(parsed)) {
                onChange('fontSize', Math.max(8, Math.min(72, parsed)));
              }
            }}
            className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-[12.5px] font-mono tabular-nums text-slate-800 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
          />
          {isMobile ? (
            <ModernSelect
              value={activeSize}
              options={FONT_SIZES.map((s) => ({ value: s, label: String(s) }))}
              onChange={(val) => onChange('fontSize', Number(val))}
            />
          ) : (
            <ScrollableList
              ariaLabel="Font size"
              items={FONT_SIZES}
              selected={activeSize}
              onSelect={(val) => onChange('fontSize', Number(val))}
              className="h-[136px]"
              tabular
            />
          )}
        </div>
      </div>

      {/* Middle Row: Underline + Color | Effects */}
      <div className={cn('grid gap-4 items-start', isMobile ? 'grid-cols-1' : 'grid-cols-2')}>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-[11.5px] font-semibold text-slate-600">Underline:</span>
            <ModernSelect
              value={currentUnderline}
              options={UNDERLINE_STYLE_OPTIONS}
              onChange={(val) => handleUnderlineChange(val as UnderlineStyle)}
            />
          </div>

          <div className="flex flex-col gap-1.5 relative">
            <span className="text-[11.5px] font-semibold text-slate-600">Color:</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-expanded={showColorPalette}
                onClick={() => setShowColorPalette((v) => !v)}
                className="flex-1 h-9 bg-white border border-slate-200 hover:border-slate-300 rounded-lg px-3 flex items-center justify-between text-[12.5px] text-slate-800 transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <span
                    className="w-4 h-4 rounded-sm border border-slate-300 flex-shrink-0"
                    style={{ backgroundColor: style.color || '#000000' }}
                  />
                  <span className="font-mono text-[12px]">
                    {!style.color || style.color === '#000000' ? 'Automatic' : style.color}
                  </span>
                </span>
                <Palette size={14} className="text-slate-400" />
              </button>

              <input
                ref={nativeColorRef}
                type="color"
                aria-label="Custom font color"
                value={style.color && /^#[0-9a-f]{6}$/i.test(style.color) ? style.color : '#000000'}
                onChange={(e) => onChange('color', e.target.value.toUpperCase())}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => nativeColorRef.current?.click()}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12px] font-medium text-slate-700 transition-colors"
              >
                Custom...
              </button>
            </div>

            {showColorPalette && (
              <div className="p-2.5 rounded-xl border border-slate-200 bg-white shadow-lg flex flex-col gap-2.5 z-30">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onChange('color', undefined);
                      setShowColorPalette(false);
                    }}
                    className="px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-50 text-[11.5px] font-medium text-slate-700 flex items-center gap-2"
                  >
                    <span className="w-3.5 h-3.5 rounded-sm bg-black border border-slate-300" />
                    Automatic
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowColorPalette(false)}
                    className="text-[11px] font-medium text-slate-500 hover:text-slate-800 px-1.5"
                  >
                    Done
                  </button>
                </div>

                <div className="grid grid-cols-10 gap-1">
                  {THEME_COLORS.map((hex, i) => (
                    <button
                      key={`font-theme-${hex}-${i}`}
                      type="button"
                      aria-label={`Font color ${hex}`}
                      onClick={() => {
                        onChange('color', hex);
                        setShowColorPalette(false);
                      }}
                      className={cn(
                        'aspect-square rounded-[2px] border border-slate-200/80 transition-transform duration-150 hover:scale-110',
                        style.color === hex && 'ring-2 ring-blue-600 ring-offset-1'
                      )}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>

                <div className="grid grid-cols-10 gap-1 pt-1 border-t border-slate-100">
                  {STANDARD_COLORS.map((hex, i) => (
                    <button
                      key={`font-std-${hex}-${i}`}
                      type="button"
                      aria-label={`Standard font color ${hex}`}
                      onClick={() => {
                        onChange('color', hex);
                        setShowColorPalette(false);
                      }}
                      className={cn(
                        'aspect-square rounded-[2px] border border-slate-200/80 transition-transform duration-150 hover:scale-110',
                        style.color === hex && 'ring-2 ring-blue-600 ring-offset-1'
                      )}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Effects */}
        <GroupBox label="Effects">
          <div className="flex flex-col gap-2.5">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <span
                className={cn(
                  'w-4 h-4 rounded border flex items-center justify-center transition-colors',
                  style.strikethrough ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-300'
                )}
              >
                {style.strikethrough && <Check size={11} strokeWidth={3} />}
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={Boolean(style.strikethrough)}
                  onChange={(e) => onChange('strikethrough', e.target.checked)}
                />
              </span>
              <span className="text-[12.5px] font-medium text-slate-700">Strikethrough</span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <span
                className={cn(
                  'w-4 h-4 rounded border flex items-center justify-center transition-colors',
                  style.script === 'superscript'
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-white border-slate-300'
                )}
              >
                {style.script === 'superscript' && <Check size={11} strokeWidth={3} />}
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={style.script === 'superscript'}
                  onChange={(e) => onChange('script', e.target.checked ? 'superscript' : 'normal')}
                />
              </span>
              <span className="text-[12.5px] font-medium text-slate-700">
                Superscript <span className="text-[10.5px] text-slate-400">x²</span>
              </span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <span
                className={cn(
                  'w-4 h-4 rounded border flex items-center justify-center transition-colors',
                  style.script === 'subscript'
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-white border-slate-300'
                )}
              >
                {style.script === 'subscript' && <Check size={11} strokeWidth={3} />}
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={style.script === 'subscript'}
                  onChange={(e) => onChange('script', e.target.checked ? 'subscript' : 'normal')}
                />
              </span>
              <span className="text-[12.5px] font-medium text-slate-700">
                Subscript <span className="text-[10.5px] text-slate-400">x₂</span>
              </span>
            </label>
          </div>
        </GroupBox>
      </div>

      {/* Preview Box */}
      <GroupBox label="Preview" className="mt-auto">
        <div className="h-[64px] flex items-center justify-center overflow-hidden px-3">
          <span
            className="truncate max-w-full leading-none"
            style={{
              fontFamily: activeFont,
              fontSize:
                style.script && style.script !== 'normal'
                  ? `${Math.min(22, Math.max(10, Math.round(activeSize * 0.95)))}px`
                  : `${Math.min(30, Math.max(11, Math.round(activeSize * 1.25)))}px`,
              fontWeight: style.bold ? 700 : 400,
              fontStyle: style.italic ? 'italic' : 'normal',
              color: style.color || 'var(--lt-text-primary)',
              verticalAlign:
                style.script === 'superscript'
                  ? 'super'
                  : style.script === 'subscript'
                    ? 'sub'
                    : undefined,
              transform:
                style.script === 'superscript'
                  ? 'translateY(-4px)'
                  : style.script === 'subscript'
                    ? 'translateY(4px)'
                    : undefined,
              ...getUnderlinePreviewStyle(),
            }}
          >
            {previewText}
          </span>
        </div>
      </GroupBox>
    </div>
  );
};

export default FontTab;
