import React, { useMemo } from 'react';
import { ChevronUp, ChevronDown, Check } from 'lucide-react';
import { CellStyle, NumberFormatType } from '../../../types';
import { cn, formatCellValueWithMeta } from '../../../utils';
import ModernSelect from './ModernSelect';
import ScrollableList from './ScrollableList';
import GroupBox from './GroupBox';
import {
  CURRENCY_OPTIONS,
  CUSTOM_FORMAT_PRESETS,
  DATE_FORMAT_OPTIONS,
  FRACTION_PRECISION_LIST,
  LOCALE_OPTIONS,
  NEGATIVE_FORMAT_OPTIONS,
  TIME_FORMAT_OPTIONS,
} from './constants';

interface NumberTabProps {
  style: CellStyle;
  onChange: (key: keyof CellStyle, val: any) => void;
  isMobile: boolean;
  sampleRawValue?: string;
  sampleValue?: string;
}

const CATEGORIES = [
  'General',
  'Number',
  'Currency',
  'Accounting',
  'Date',
  'Time',
  'Percentage',
  'Fraction',
  'Scientific',
  'Text',
  'Custom',
] as const;

type CategoryName = (typeof CATEGORIES)[number];

const CATEGORY_DESCRIPTIONS: Record<CategoryName, string> = {
  General: 'General format cells have no specific number format.',
  Number: 'Used for general display of numbers with configurable decimals, separators, and negative style.',
  Currency: 'Used for general monetary values with symbol, locale, and negative style.',
  Accounting: 'Aligns currency symbols and decimal points cleanly in columns.',
  Date: 'Displays numeric date serials as localized calendar dates.',
  Time: 'Displays fractional serial numbers as 12-hour or 24-hour times.',
  Percentage: 'Multiplies the cell value by 100 and displays the result with a percent symbol.',
  Fraction: 'Displays decimal values as approximated fractions.',
  Scientific: 'Displays numbers in exponential scientific notation.',
  Text: 'Treats cell values strictly as literal text, even when numbers are entered.',
  Custom: 'Create or select a standard spreadsheet custom format string.',
};

const getCategoryFromFormat = (fmt?: NumberFormatType): CategoryName => {
  switch (fmt) {
    case 'number':
    case 'comma':
      return 'Number';
    case 'currency':
      return 'Currency';
    case 'accounting':
      return 'Accounting';
    case 'shortDate':
    case 'longDate':
    case 'monthDay':
    case 'isoDate':
    case 'dateTime':
      return 'Date';
    case 'time':
    case 'time24':
      return 'Time';
    case 'percent':
      return 'Percentage';
    case 'fraction':
      return 'Fraction';
    case 'scientific':
      return 'Scientific';
    case 'text':
      return 'Text';
    case 'custom':
      return 'Custom';
    case 'general':
    default:
      return 'General';
  }
};

const NumberTab: React.FC<NumberTabProps> = ({
  style,
  onChange,
  isMobile,
  sampleRawValue = '',
  sampleValue = '',
}) => {
  const category = getCategoryFromFormat(style.format);
  const decimals = style.decimalPlaces ?? 2;

  const handleCategorySelect = (nextCategory: CategoryName) => {
    switch (nextCategory) {
      case 'General':
        onChange('format', 'general');
        break;
      case 'Number':
        onChange('format', style.format === 'comma' ? 'comma' : 'number');
        break;
      case 'Currency':
        onChange('format', 'currency');
        if (style.currencySymbol === undefined) onChange('currencySymbol', 'USD');
        break;
      case 'Accounting':
        onChange('format', 'accounting');
        if (style.currencySymbol === undefined) onChange('currencySymbol', 'USD');
        break;
      case 'Date':
        onChange(
          'format',
          ['shortDate', 'longDate', 'monthDay', 'isoDate', 'dateTime'].includes(style.format || '')
            ? style.format
            : 'shortDate'
        );
        break;
      case 'Time':
        onChange(
          'format',
          ['time', 'time24', 'dateTime'].includes(style.format || '') ? style.format : 'time'
        );
        break;
      case 'Percentage':
        onChange('format', 'percent');
        break;
      case 'Fraction':
        onChange('format', 'fraction');
        if (style.fractionDigits === undefined) onChange('fractionDigits', 2);
        break;
      case 'Scientific':
        onChange('format', 'scientific');
        break;
      case 'Text':
        onChange('format', 'text');
        break;
      case 'Custom':
        onChange('format', 'custom');
        if (!style.formatString) onChange('formatString', '#,##0.00');
        break;
    }
  };

  const effectiveSampleInput = useMemo(() => {
    const trimmed = sampleValue.trim();
    if (trimmed) return trimmed;
    if (category === 'Percentage') return '0.1234';
    if (category === 'Date' || category === 'Time') return '46095.5631';
    if (category === 'Fraction') return '12.375';
    if (style.negativeFormat && style.negativeFormat !== 'minus') return '-1234.56';
    return '1234.5678';
  }, [sampleValue, category, style.negativeFormat]);

  const sampleMeta = useMemo(
    () => formatCellValueWithMeta(effectiveSampleInput, style),
    [effectiveSampleInput, style]
  );

  const negativePreviewMeta = useMemo(() => {
    if (category !== 'Number' && category !== 'Currency') return null;
    const negVal = sampleValue.trim().startsWith('-') ? sampleValue.trim() : '-1234.56';
    return formatCellValueWithMeta(negVal, style);
  }, [category, sampleValue, style]);

  const currencySelectValue = style.currencySymbol === '' ? '__NONE__' : style.currencySymbol || 'USD';

  const selectedFractionItem = useMemo(() => {
    const cur = style.fractionDigits ?? 2;
    return FRACTION_PRECISION_LIST.find((f) => f.digits === cur)?.id || 'd2';
  }, [style.fractionDigits]);

  const renderDecimalStepper = () => (
    <div className="flex items-center justify-between gap-4">
      <label htmlFor="num-decimal-places" className="text-[12.5px] font-medium text-[var(--lt-text-secondary)]">
        Decimal places:
      </label>
      <div className="flex items-center w-24 h-9 bg-[var(--lt-bg-surface)] border border-[var(--lt-border)] rounded-lg overflow-hidden focus-within:border-[var(--lt-accent)] focus-within:ring-2 focus-within:ring-[var(--lt-accent-ring)]">
        <input
          id="num-decimal-places"
          type="number"
          min={0}
          max={10}
          value={decimals}
          onChange={(e) => {
            const parsed = parseInt(e.target.value, 10);
            onChange('decimalPlaces', Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(10, parsed)));
          }}
          className="w-full h-full px-2.5 text-[13px] font-mono tabular-nums text-[var(--lt-text-primary)] bg-transparent outline-none"
        />
        <div className="flex flex-col border-l border-[var(--lt-border)] h-full">
          <button
            type="button"
            aria-label="Increase decimal places"
            onClick={() => onChange('decimalPlaces', Math.min(10, decimals + 1))}
            className="flex-1 w-6 flex items-center justify-center hover:bg-[var(--lt-bg-hover)] text-[var(--lt-text-muted)] border-b border-[var(--lt-border)] cursor-pointer"
          >
            <ChevronUp size={11} />
          </button>
          <button
            type="button"
            aria-label="Decrease decimal places"
            onClick={() => onChange('decimalPlaces', Math.max(0, decimals - 1))}
            className="flex-1 w-6 flex items-center justify-center hover:bg-[var(--lt-bg-hover)] text-[var(--lt-text-muted)] cursor-pointer"
          >
            <ChevronDown size={11} />
          </button>
        </div>
      </div>
    </div>
  );

  const renderNegativeList = () => (
    <div className="flex flex-col gap-1.5">
      <span className="text-[12px] font-medium text-[var(--lt-text-secondary)]">Negative numbers:</span>
      <div className="border border-[var(--lt-border)] rounded-lg bg-[var(--lt-bg-surface)] p-1 flex flex-col gap-0.5 tabular-nums">
        {NEGATIVE_FORMAT_OPTIONS.map((opt) => {
          const active = (style.negativeFormat || 'minus') === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange('negativeFormat', opt.value)}
              className={cn(
                'w-full px-3 py-1.5 rounded-md text-left text-[12.5px] font-mono transition-colors duration-150 flex items-center justify-between cursor-pointer',
                active
                  ? 'bg-[var(--lt-accent)] text-white font-semibold'
                  : 'hover:bg-[var(--lt-bg-hover)]',
                !active && opt.isRed && 'text-rose-500',
                !active && !opt.isRed && 'text-[var(--lt-text-primary)]'
              )}
            >
              <span>{opt.label}</span>
              {opt.isRed && (
                <span className={cn('text-[10px] uppercase tracking-wider', active ? 'text-white/85' : 'text-rose-500')}>
                  Red
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderSettingsPane = () => {
    switch (category) {
      case 'Number':
        return (
          <div className="flex flex-col gap-4">
            {renderDecimalStepper()}
            <label className="flex items-center gap-2.5 cursor-pointer select-none py-1">
              <span
                className={cn(
                  'w-4 h-4 rounded border flex items-center justify-center transition-colors',
                  style.format === 'comma'
                    ? 'bg-[var(--lt-accent)] border-[var(--lt-accent)] text-white'
                    : 'bg-[var(--lt-bg-surface)] border-[var(--lt-border-strong)]'
                )}
              >
                {style.format === 'comma' && <Check size={11} strokeWidth={3} />}
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={style.format === 'comma'}
                  onChange={(e) => onChange('format', e.target.checked ? 'comma' : 'number')}
                />
              </span>
              <span className="text-[12.5px] font-medium text-[var(--lt-text-primary)]">Use 1000 Separator (,)</span>
            </label>
            {renderNegativeList()}
          </div>
        );

      case 'Currency':
      case 'Accounting':
        return (
          <div className="flex flex-col gap-4">
            {renderDecimalStepper()}

            <div className="flex items-center justify-between gap-4">
              <span className="text-[12.5px] font-medium text-slate-700">Symbol:</span>
              <div className="w-56">
                <ModernSelect
                  value={currencySelectValue}
                  options={CURRENCY_OPTIONS.map((c) => ({ value: c.value, label: c.label }))}
                  onChange={(val) => onChange('currencySymbol', val === '__NONE__' ? '' : val)}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-[12.5px] font-medium text-slate-700">Locale:</span>
              <div className="w-56">
                <ModernSelect
                  value={style.locale || 'en-US'}
                  options={LOCALE_OPTIONS}
                  onChange={(val) => onChange('locale', val)}
                />
              </div>
            </div>

            {category === 'Currency' && renderNegativeList()}
          </div>
        );

      case 'Date':
      case 'Time': {
        const typeOptions = category === 'Date' ? DATE_FORMAT_OPTIONS : TIME_FORMAT_OPTIONS;
        const selectedVal = typeOptions.some((o) => o.value === style.format)
          ? (style.format as string)
          : typeOptions[0].value;
        return (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-slate-600">Type:</span>
              <ScrollableList
                ariaLabel={`${category} formats`}
                items={typeOptions.map((o) => ({ value: o.value, label: o.label }))}
                selected={selectedVal}
                onSelect={(val) => onChange('format', val)}
                className="max-h-[168px]"
                tabular
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-slate-600">Locale (location):</span>
              <ModernSelect
                value={style.locale || 'en-US'}
                options={LOCALE_OPTIONS}
                onChange={(val) => onChange('locale', val)}
              />
            </div>
          </div>
        );
      }

      case 'Percentage':
      case 'Scientific':
        return <div className="flex flex-col gap-4">{renderDecimalStepper()}</div>;

      case 'Fraction':
        return (
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-slate-600">Type:</span>
            <ScrollableList
              ariaLabel="Fraction precision"
              items={FRACTION_PRECISION_LIST.map((f) => ({ value: f.id, label: f.label }))}
              selected={selectedFractionItem}
              onSelect={(id) => {
                const match = FRACTION_PRECISION_LIST.find((f) => f.id === id);
                if (match) onChange('fractionDigits', match.digits);
              }}
              className="max-h-[215px]"
              tabular
            />
          </div>
        );

      case 'Custom':
        return (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="custom-format-input" className="text-[12px] font-medium text-[var(--lt-text-secondary)]">
                Type:
              </label>
              <input
                id="custom-format-input"
                type="text"
                value={style.formatString || ''}
                onChange={(e) => {
                  onChange('format', 'custom');
                  onChange('formatString', e.target.value);
                }}
                placeholder="e.g. #,##0.00;[Red](#,##0.00)"
                className="w-full h-9 px-3 bg-[var(--lt-bg-surface)] border border-[var(--lt-border)] rounded-lg text-[12.5px] font-mono text-[var(--lt-text-primary)] placeholder:text-[var(--lt-text-muted)] focus:outline-none focus:border-[var(--lt-accent)] focus:ring-2 focus:ring-[var(--lt-accent-ring)]"
              />
            </div>

            <ScrollableList
              ariaLabel="Custom format presets"
              items={CUSTOM_FORMAT_PRESETS.map((p) => ({
                value: p.code,
                label: <span className="font-mono">{p.code}</span>,
                secondary: p.desc,
              }))}
              selected={style.formatString || ''}
              onSelect={(code) => {
                onChange('format', 'custom');
                onChange('formatString', code);
              }}
              className="max-h-[175px]"
            />
          </div>
        );

      case 'General':
      case 'Text':
      default:
        return (
          <p className="text-[12.5px] text-[var(--lt-text-secondary)] leading-relaxed">
            {CATEGORY_DESCRIPTIONS[category]}
          </p>
        );
    }
  };

  return (
    <div className={cn('grid', isMobile ? 'grid-cols-1 gap-4 h-auto pb-2' : 'grid-cols-[190px_1fr] gap-4 h-full min-h-0')}>
      {/* Category List */}
      <div className="flex flex-col gap-1.5 min-h-0">
        <span className="text-[11px] font-semibold text-[var(--lt-text-muted)] uppercase tracking-wider px-0.5">
          Category
        </span>
        {isMobile ? (
          <ModernSelect
            ariaLabel="Number format category"
            value={category}
            options={CATEGORIES.map((c) => ({ value: c, label: c }))}
            onChange={(val) => handleCategorySelect(val as CategoryName)}
          />
        ) : (
          <ScrollableList
            ariaLabel="Number format category"
            items={[...CATEGORIES]}
            selected={category}
            onSelect={(val) => handleCategorySelect(val as CategoryName)}
            className="flex-1 min-h-[340px]"
          />
        )}
      </div>

      {/* Right Settings & Sample Pane */}
      <div className="flex flex-col gap-3.5 min-h-0">
        <GroupBox
          label="Sample"
          rightSlot={
            sampleRawValue && sampleRawValue !== sampleValue ? (
              <span className="text-[11px] font-mono text-[var(--lt-text-muted)] truncate max-w-[200px]">
                {sampleRawValue}
              </span>
            ) : undefined
          }
        >
          <div className="flex items-center justify-between gap-4 min-h-[36px]">
            <span
              className={cn(
                'text-[18px] font-mono font-medium tabular-nums truncate',
                sampleMeta.isNegativeRed ? 'text-rose-500' : 'text-[var(--lt-text-primary)]'
              )}
            >
              {sampleMeta.text || '—'}
            </span>
            {negativePreviewMeta && (
              <div className="text-right flex-shrink-0 border-l border-[var(--lt-border)] pl-3">
                <div className="text-[10px] uppercase tracking-wider text-[var(--lt-text-muted)] font-semibold">Negative</div>
                <div
                  className={cn(
                    'text-[13px] font-mono tabular-nums',
                    negativePreviewMeta.isNegativeRed ? 'text-rose-500 font-semibold' : 'text-[var(--lt-text-secondary)]'
                  )}
                >
                  {negativePreviewMeta.text}
                </div>
              </div>
            )}
          </div>
        </GroupBox>

        <GroupBox label={`${category} Options`} className={isMobile ? 'h-auto' : 'flex-1 min-h-0'}>
          <div className="flex flex-col justify-between h-full gap-4">
            <div>{renderSettingsPane()}</div>
            {category !== 'General' && category !== 'Text' && (
              <p className="text-[11px] text-[var(--lt-text-muted)] border-t border-[var(--lt-border)] pt-2.5 mt-auto">
                {CATEGORY_DESCRIPTIONS[category]}
              </p>
            )}
          </div>
        </GroupBox>
      </div>
    </div>
  );
};

export default NumberTab;
