import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Sparkles,
  Check,
  Eraser,
} from 'lucide-react';
import {
  ConditionalFormatDatePreset,
  ConditionalFormatIconStyle,
  ConditionalFormatRule,
  ConditionalFormatRuleType,
} from '../../types';
import { CF_STYLE_PRESETS, cn, useBackdropDismiss, useOverlayLayer } from '../../utils';

export interface ConditionalFormatDialogProps {
  isOpen: boolean;
  onClose: () => void;
  rules: ConditionalFormatRule[];
  currentSelectionRef: string;
  initialMode?: 'manage' | 'new';
  initialRuleType?: ConditionalFormatRuleType;
  onSaveRules: (nextRules: ConditionalFormatRule[]) => void;
  onClearScope?: (scope: 'selection' | 'sheet') => void;
  onNotify?: (message: string, variant?: 'info' | 'success' | 'warning' | 'error') => void;
}

const RULE_TYPE_LABELS: Array<{ value: ConditionalFormatRuleType; label: string }> = [
  { value: 'greaterThan', label: 'Cell Value Greater Than' },
  { value: 'lessThan', label: 'Cell Value Less Than' },
  { value: 'between', label: 'Cell Value Between' },
  { value: 'equal', label: 'Cell Value Equal To' },
  { value: 'containsText', label: 'Text That Contains' },
  { value: 'dateOccurring', label: 'Date Occurring' },
  { value: 'topN', label: 'Top N Items' },
  { value: 'topPercent', label: 'Top N%' },
  { value: 'bottomN', label: 'Bottom N Items' },
  { value: 'bottomPercent', label: 'Bottom N%' },
  { value: 'aboveAverage', label: 'Above Average' },
  { value: 'belowAverage', label: 'Below Average' },
  { value: 'duplicate', label: 'Duplicate Values' },
  { value: 'unique', label: 'Unique Values' },
  { value: 'databar', label: 'Data Bar' },
  { value: 'colorscale', label: 'Color Scale Gradient' },
  { value: 'iconset', label: 'Icon Set Indicators' },
];

const DATE_PRESET_LABELS: Array<{ value: ConditionalFormatDatePreset; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'last7Days', label: 'Last 7 Days' },
  { value: 'thisMonth', label: 'This Month' },
  { value: 'lastMonth', label: 'Last Month' },
];

const ICON_STYLE_LABELS: Array<{ value: ConditionalFormatIconStyle; label: string }> = [
  { value: 'arrows', label: '3 Directional Arrows' },
  { value: 'trafficLights', label: '3 Status Circles' },
  { value: 'stars', label: '3 Star Ratings' },
  { value: 'signalDots', label: '3 Signal Bars' },
];

const COLOR_SCALE_OPTIONS: Array<{ id: string; label: string; stops: [string, string] | [string, string, string] }> = [
  { id: 'gyr', label: 'Green - Amber - Coral', stops: ['#22c55e', '#facc15', '#ef4444'] },
  { id: 'ryg', label: 'Coral - Amber - Green', stops: ['#ef4444', '#facc15', '#22c55e'] },
  { id: 'slateCobalt', label: 'Slate - Cobalt', stops: ['#e2e8f0', '#2563eb'] },
  { id: 'mintEmerald', label: 'Soft Mint - Emerald', stops: ['#ecfdf5', '#059669'] },
];

const summarizeRule = (rule: ConditionalFormatRule): string => {
  const baseLabel = RULE_TYPE_LABELS.find((t) => t.value === rule.type)?.label || rule.type;
  switch (rule.type) {
    case 'greaterThan':
      return `Value > ${rule.value1 ?? '0'}`;
    case 'lessThan':
      return `Value < ${rule.value1 ?? '0'}`;
    case 'between':
      return `Between ${rule.value1 ?? '0'} and ${rule.value2 ?? '100'}`;
    case 'equal':
      return `Equals "${rule.value1 ?? ''}"`;
    case 'containsText':
      return `Contains "${rule.value1 ?? ''}"`;
    case 'dateOccurring':
      return `Date: ${DATE_PRESET_LABELS.find((d) => d.value === rule.datePreset)?.label || 'Today'}`;
    case 'topN':
      return `Top ${rule.rank ?? 10} items`;
    case 'topPercent':
      return `Top ${rule.rank ?? 10}%`;
    case 'bottomN':
      return `Bottom ${rule.rank ?? 10} items`;
    case 'bottomPercent':
      return `Bottom ${rule.rank ?? 10}%`;
    case 'databar':
      return `Data Bar (${rule.barGradient === false ? 'Solid' : 'Gradient'})`;
    case 'colorscale':
      return `Color Scale (${rule.scaleColors?.length || 3} stops)`;
    case 'iconset':
      return `Icons: ${ICON_STYLE_LABELS.find((i) => i.value === rule.iconStyle)?.label || 'Arrows'}`;
    default:
      return baseLabel;
  }
};

const ConditionalFormatDialog: React.FC<ConditionalFormatDialogProps> = ({
  isOpen,
  onClose,
  rules,
  currentSelectionRef,
  initialMode = 'manage',
  initialRuleType = 'greaterThan',
  onSaveRules,
  onClearScope,
  onNotify,
}) => {
  const [mode, setMode] = useState<'manage' | 'new'>(initialMode);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [draftRules, setDraftRules] = useState<ConditionalFormatRule[]>(rules);

  // Rule form fields
  const [ruleType, setRuleType] = useState<ConditionalFormatRuleType>(initialRuleType);
  const [rangeInput, setRangeInput] = useState<string>(currentSelectionRef || 'A1');
  const [value1, setValue1] = useState<string>('50');
  const [value2, setValue2] = useState<string>('100');
  const [rankCount, setRankCount] = useState<string>('10');
  const [datePreset, setDatePreset] = useState<ConditionalFormatDatePreset>('today');
  const [presetId, setPresetId] = useState<string>('coral');
  const [barColor, setBarColor] = useState<string>('#2563eb');
  const [barGradient, setBarGradient] = useState<boolean>(true);
  const [scaleId, setScaleId] = useState<string>('gyr');
  const [iconStyle, setIconStyle] = useState<ConditionalFormatIconStyle>('arrows');
  const [stopIfTrue, setStopIfTrue] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const value1InputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDraftRules(rules);
    setMode(initialMode);
    setEditingRuleId(null);
    setRuleType(initialRuleType);
    setRangeInput(currentSelectionRef || 'A1');
    setValue1(initialRuleType === 'containsText' ? '' : '50');
    setValue2('100');
    setRankCount('10');
    setDatePreset('today');
    setPresetId(
      initialRuleType === 'aboveAverage' || initialRuleType === 'topN' || initialRuleType === 'topPercent' || initialRuleType === 'unique'
        ? 'sage'
        : 'coral'
    );
    setBarColor('#2563eb');
    setBarGradient(true);
    setScaleId('gyr');
    setIconStyle('arrows');
    setStopIfTrue(false);
    setFormError(null);
    if (initialMode === 'new') {
      window.setTimeout(() => value1InputRef.current?.focus(), 60);
    }
  }, [isOpen, rules, initialMode, initialRuleType, currentSelectionRef]);

  useOverlayLayer({
    isOpen,
    onClose,
    trapFocus: true,
    restoreFocus: true,
    containerRef: dialogRef,
  });

  const backdropHandlers = useBackdropDismiss(onClose, isOpen);

  if (!isOpen) return null;

  const openEditorForNew = (presetType: ConditionalFormatRuleType = 'greaterThan') => {
    setEditingRuleId(null);
    setRuleType(presetType);
    setRangeInput(currentSelectionRef || 'A1');
    setValue1(presetType === 'containsText' ? '' : '50');
    setValue2('100');
    setRankCount('10');
    setPresetId('coral');
    setStopIfTrue(false);
    setFormError(null);
    setMode('new');
  };

  const openEditorForExisting = (rule: ConditionalFormatRule) => {
    setEditingRuleId(rule.id);
    setRuleType(rule.type);
    setRangeInput(rule.range);
    setValue1(rule.value1 ?? '');
    setValue2(rule.value2 ?? '');
    setRankCount(String(rule.rank ?? 10));
    setDatePreset(rule.datePreset || 'today');
    const matchedPreset = CF_STYLE_PRESETS.find(
      (p) => p.style.bg === rule.style?.bg && p.style.color === rule.style?.color
    );
    setPresetId(matchedPreset?.id || 'coral');
    setBarColor(rule.barColor || '#2563eb');
    setBarGradient(rule.barGradient !== false);
    const matchedScale = COLOR_SCALE_OPTIONS.find(
      (s) => s.stops.join(',') === (rule.scaleColors || []).join(',')
    );
    setScaleId(matchedScale?.id || 'gyr');
    setIconStyle(rule.iconStyle || 'arrows');
    setStopIfTrue(Boolean(rule.stopIfTrue));
    setFormError(null);
    setMode('new');
  };

  const handleSaveRuleForm = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanRange = rangeInput.trim().toUpperCase().replace(/\$/g, '');
    if (!cleanRange || !/[A-Z]+\d+/.test(cleanRange)) {
      setFormError('Enter a valid target range such as A1:B10.');
      return;
    }

    if (
      (ruleType === 'greaterThan' ||
        ruleType === 'lessThan' ||
        ruleType === 'between') &&
      (value1.trim() === '' || Number.isNaN(Number(value1.trim())))
    ) {
      setFormError('Enter a numeric threshold value.');
      return;
    }
    if (ruleType === 'between' && (value2.trim() === '' || Number.isNaN(Number(value2.trim())))) {
      setFormError('Enter a numeric upper bound value.');
      return;
    }
    if ((ruleType === 'containsText' || ruleType === 'equal') && value1.trim() === '') {
      setFormError('Enter a comparison value or text.');
      return;
    }

    const preset = CF_STYLE_PRESETS.find((p) => p.id === presetId) || CF_STYLE_PRESETS[0];
    const scaleOpt = COLOR_SCALE_OPTIONS.find((s) => s.id === scaleId) || COLOR_SCALE_OPTIONS[0];

    const builtRule: ConditionalFormatRule = {
      id: editingRuleId || `cf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: ruleType,
      range: cleanRange,
      enabled: true,
      priority: editingRuleId
        ? draftRules.find((r) => r.id === editingRuleId)?.priority ?? 1
        : draftRules.length + 1,
      stopIfTrue,
      ...(ruleType === 'greaterThan' ||
      ruleType === 'lessThan' ||
      ruleType === 'between' ||
      ruleType === 'equal' ||
      ruleType === 'containsText'
        ? { value1: value1.trim() }
        : {}),
      ...(ruleType === 'between' ? { value2: value2.trim() } : {}),
      ...(ruleType === 'dateOccurring' ? { datePreset } : {}),
      ...(ruleType === 'topN' ||
      ruleType === 'topPercent' ||
      ruleType === 'bottomN' ||
      ruleType === 'bottomPercent'
        ? { rank: Math.max(1, Math.min(1000, Number(rankCount) || 10)) }
        : {}),
      ...(ruleType === 'databar' ? { barColor, barGradient } : {}),
      ...(ruleType === 'colorscale' ? { scaleColors: scaleOpt.stops } : {}),
      ...(ruleType === 'iconset' ? { iconStyle } : {}),
      ...(ruleType !== 'databar' && ruleType !== 'colorscale' && ruleType !== 'iconset'
        ? { style: { ...preset.style } }
        : {}),
    };

    const nextList = editingRuleId
      ? draftRules.map((r) => (r.id === editingRuleId ? builtRule : r))
      : [...draftRules, builtRule];

    const normalized = nextList.map((r, idx) => ({ ...r, priority: idx + 1 }));
    setDraftRules(normalized);
    onSaveRules(normalized);
    onNotify?.(editingRuleId ? 'Updated formatting rule.' : 'Added live formatting rule.', 'success');
    if (initialMode === 'new' && !editingRuleId) {
      onClose();
    } else {
      setMode('manage');
      setEditingRuleId(null);
    }
  };

  const commitDraftOrder = (next: ConditionalFormatRule[]) => {
    const normalized = next.map((r, idx) => ({ ...r, priority: idx + 1 }));
    setDraftRules(normalized);
    onSaveRules(normalized);
  };

  const moveRule = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= draftRules.length) return;
    const copy = [...draftRules];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    commitDraftOrder(copy);
  };

  const toggleEnabled = (id: string) => {
    commitDraftOrder(
      draftRules.map((r) => (r.id === id ? { ...r, enabled: r.enabled === false } : r))
    );
  };

  const toggleStopIfTrue = (id: string) => {
    commitDraftOrder(
      draftRules.map((r) => (r.id === id ? { ...r, stopIfTrue: !r.stopIfTrue } : r))
    );
  };

  const deleteRule = (id: string) => {
    commitDraftOrder(draftRules.filter((r) => r.id !== id));
  };

  const needsValue1 =
    ruleType === 'greaterThan' ||
    ruleType === 'lessThan' ||
    ruleType === 'between' ||
    ruleType === 'equal' ||
    ruleType === 'containsText';
  const needsValue2 = ruleType === 'between';
  const needsRank =
    ruleType === 'topN' ||
    ruleType === 'topPercent' ||
    ruleType === 'bottomN' ||
    ruleType === 'bottomPercent';
  const needsPresetStyle =
    ruleType !== 'databar' && ruleType !== 'colorscale' && ruleType !== 'iconset';

  return createPortal(
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-3 sm:p-4"
      {...backdropHandlers}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cf-dialog-title"
        className="w-full max-w-2xl rounded-xl border border-[var(--lt-border)] bg-[var(--lt-bg-elevated)] text-[var(--lt-text-primary)] shadow-2xl overflow-hidden flex flex-col max-h-[86vh]"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--lt-border)] bg-[var(--lt-bg-surface)]">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-[var(--lt-accent-text)]" />
            <h2 id="cf-dialog-title" className="text-sm font-semibold">
              {mode === 'new'
                ? editingRuleId
                  ? 'Edit Conditional Formatting Rule'
                  : 'New Conditional Formatting Rule'
                : 'Conditional Formatting Rules Manager'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Conditional Formatting Dialog"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-4 py-2 border-b border-[var(--lt-border)] bg-[var(--lt-bg-subtle)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('manage')}
              className={cn(
                'px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
                mode === 'manage'
                  ? 'bg-[var(--lt-accent)] text-white'
                  : 'text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]'
              )}
            >
              Manage Rules ({draftRules.length})
            </button>
            <button
              type="button"
              onClick={() => openEditorForNew()}
              className={cn(
                'inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
                mode === 'new'
                  ? 'bg-[var(--lt-accent)] text-white'
                  : 'text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]'
              )}
            >
              <Plus size={13} />
              {editingRuleId ? 'Editing Rule' : 'New Rule'}
            </button>
          </div>
          {mode === 'manage' && draftRules.length > 0 && onClearScope && (
            <button
              type="button"
              onClick={() => {
                onClearScope('sheet');
                setDraftRules([]);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
            >
              <Eraser size={13} />
              Clear Sheet Rules
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {mode === 'new' ? (
            <form onSubmit={handleSaveRuleForm} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)] mb-1">
                    Rule Type
                  </label>
                  <select
                    value={ruleType}
                    onChange={(e) => {
                      setRuleType(e.target.value as ConditionalFormatRuleType);
                      setFormError(null);
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-xs text-[var(--lt-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--lt-accent)]"
                  >
                    {RULE_TYPE_LABELS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)] mb-1">
                    Applies To Range
                  </label>
                  <input
                    type="text"
                    value={rangeInput}
                    onChange={(e) => {
                      setRangeInput(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="e.g. B2:B20"
                    className="w-full h-9 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-xs font-mono text-[var(--lt-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--lt-accent)]"
                  />
                </div>
              </div>

              {(needsValue1 || needsValue2) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)] mb-1">
                      {ruleType === 'between'
                        ? 'Minimum Value'
                        : ruleType === 'containsText'
                        ? 'Search Text'
                        : 'Threshold Value'}
                    </label>
                    <input
                      ref={value1InputRef}
                      type="text"
                      value={value1}
                      onChange={(e) => {
                        setValue1(e.target.value);
                        setFormError(null);
                      }}
                      placeholder={ruleType === 'containsText' ? 'e.g. Urgent' : 'e.g. 50'}
                      className="w-full h-9 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-xs font-mono text-[var(--lt-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--lt-accent)]"
                    />
                  </div>
                  {needsValue2 && (
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)] mb-1">
                        Maximum Value
                      </label>
                      <input
                        type="text"
                        value={value2}
                        onChange={(e) => {
                          setValue2(e.target.value);
                          setFormError(null);
                        }}
                        placeholder="e.g. 100"
                        className="w-full h-9 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-xs font-mono text-[var(--lt-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--lt-accent)]"
                      />
                    </div>
                  )}
                </div>
              )}

              {needsRank && (
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)] mb-1">
                    {ruleType.includes('Percent') ? 'Percentage (1–100)' : 'Item Count'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={ruleType.includes('Percent') ? 100 : 1000}
                    value={rankCount}
                    onChange={(e) => setRankCount(e.target.value)}
                    className="w-40 h-9 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-xs font-mono text-[var(--lt-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--lt-accent)]"
                  />
                </div>
              )}

              {ruleType === 'dateOccurring' && (
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)] mb-1">
                    Date Window
                  </label>
                  <select
                    value={datePreset}
                    onChange={(e) => setDatePreset(e.target.value as ConditionalFormatDatePreset)}
                    className="w-full sm:w-64 h-9 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-xs text-[var(--lt-text-primary)]"
                  >
                    {DATE_PRESET_LABELS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {ruleType === 'databar' && (
                <div className="flex flex-wrap items-center gap-4 p-3 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)]">
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--lt-text-secondary)] mb-1">
                      Bar Accent Color
                    </label>
                    <div className="flex items-center gap-2">
                      {['#2563eb', '#16a34a', '#dc2626', '#9333ea', '#ea580c'].map((col) => (
                        <button
                          key={col}
                          type="button"
                          data-preserve-fill="true"
                          onClick={() => setBarColor(col)}
                          aria-label={`Bar color ${col}`}
                          className={cn(
                            'w-6 h-6 rounded-full border-2 transition-transform',
                            barColor === col ? 'border-[var(--lt-text-primary)] scale-110' : 'border-transparent'
                          )}
                          style={{ backgroundColor: col }}
                        />
                      ))}
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--lt-text-primary)] cursor-pointer mt-3 sm:mt-0">
                    <input
                      type="checkbox"
                      checked={barGradient}
                      onChange={(e) => setBarGradient(e.target.checked)}
                      className="rounded accent-[var(--lt-accent)]"
                    />
                    Gradient Fill
                  </label>
                </div>
              )}

              {ruleType === 'colorscale' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {COLOR_SCALE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setScaleId(opt.id)}
                      className={cn(
                        'flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition-colors',
                        scaleId === opt.id
                          ? 'border-[var(--lt-accent)] bg-[var(--lt-accent-subtle)] text-[var(--lt-text-primary)] font-medium'
                          : 'border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-[var(--lt-text-secondary)]'
                      )}
                    >
                      <span>{opt.label}</span>
                      <span
                        data-preserve-fill="true"
                        className="w-16 h-3 rounded-sm border border-black/15"
                        style={{ background: `linear-gradient(90deg, ${opt.stops.join(', ')})` }}
                      />
                    </button>
                  ))}
                </div>
              )}

              {ruleType === 'iconset' && (
                <div className="grid grid-cols-2 gap-2.5">
                  {ICON_STYLE_LABELS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setIconStyle(opt.value)}
                      className={cn(
                        'px-3 py-2 rounded-lg border text-left text-xs transition-colors',
                        iconStyle === opt.value
                          ? 'border-[var(--lt-accent)] bg-[var(--lt-accent-subtle)] text-[var(--lt-text-primary)] font-medium'
                          : 'border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-[var(--lt-text-secondary)]'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              {needsPresetStyle && (
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--lt-text-secondary)] mb-1.5">
                    Format Highlight Preset
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {CF_STYLE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        data-preserve-fill="true"
                        onClick={() => setPresetId(preset.id)}
                        className={cn(
                          'flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition-all',
                          presetId === preset.id
                            ? 'ring-2 ring-[var(--lt-accent)] border-[var(--lt-accent)]'
                            : 'border-[var(--lt-border)] hover:opacity-90'
                        )}
                        style={{
                          backgroundColor: preset.style.bg,
                          color: preset.style.color,
                          fontWeight: preset.style.bold ? 700 : 500,
                        }}
                      >
                        <span>{preset.label}</span>
                        {presetId === preset.id && <Check size={13} />}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <label className="inline-flex items-center gap-2 text-xs text-[var(--lt-text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={stopIfTrue}
                  onChange={(e) => setStopIfTrue(e.target.checked)}
                  className="rounded accent-[var(--lt-accent)]"
                />
                Stop evaluating lower-priority rules if this rule matches
              </label>

              {formError && (
                <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{formError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--lt-border)]">
                <button
                  type="button"
                  onClick={() => (rules.length > 0 ? setMode('manage') : onClose())}
                  className="px-3.5 py-1.5 rounded-lg border border-[var(--lt-border)] text-xs font-medium text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[var(--lt-accent-cta)] text-white text-xs font-semibold hover:opacity-95 transition-opacity"
                >
                  {editingRuleId ? 'Save Rule' : 'Apply Rule'}
                </button>
              </div>
            </form>
          ) : draftRules.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm font-medium text-[var(--lt-text-primary)]">
                No conditional formatting rules on this sheet yet.
              </p>
              <p className="text-xs text-[var(--lt-text-secondary)] max-w-md mx-auto">
                Add dynamic highlight rules, color scales, data bars, or status icons that automatically update when cell values change.
              </p>
              <button
                type="button"
                onClick={() => openEditorForNew()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--lt-accent-cta)] text-white text-xs font-semibold hover:opacity-95"
              >
                <Plus size={14} />
                Create First Rule
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {draftRules.map((rule, idx) => (
                <div
                  key={rule.id}
                  className={cn(
                    'flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)]',
                    rule.enabled === false && 'opacity-55'
                  )}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={rule.enabled !== false}
                      onChange={() => toggleEnabled(rule.id)}
                      aria-label={`Enable rule ${summarizeRule(rule)}`}
                      className="mt-0.5 rounded accent-[var(--lt-accent)]"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-[var(--lt-text-primary)]">
                          {summarizeRule(rule)}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[var(--lt-bg-subtle)] border border-[var(--lt-border)] text-[10px] font-mono text-[var(--lt-text-secondary)]">
                          {rule.range}
                        </span>
                        {rule.style?.bg && (
                          <span
                            data-preserve-fill="true"
                            className="px-1.5 py-0.5 rounded text-[10px]"
                            style={{ backgroundColor: rule.style.bg, color: rule.style.color || '#0f172a' }}
                          >
                            Aa
                          </span>
                        )}
                      </div>
                      <label className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-[var(--lt-text-muted)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(rule.stopIfTrue)}
                          onChange={() => toggleStopIfTrue(rule.id)}
                          className="rounded accent-[var(--lt-accent)]"
                        />
                        Stop if true (Priority #{idx + 1})
                      </label>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => moveRule(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Move rule up"
                      className="p-1.5 rounded hover:bg-[var(--lt-bg-hover)] disabled:opacity-30 text-[var(--lt-text-secondary)]"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveRule(idx, 1)}
                      disabled={idx === draftRules.length - 1}
                      aria-label="Move rule down"
                      className="p-1.5 rounded hover:bg-[var(--lt-bg-hover)] disabled:opacity-30 text-[var(--lt-text-secondary)]"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditorForExisting(rule)}
                      className="px-2 py-1 rounded text-[11px] font-medium border border-[var(--lt-border)] hover:bg-[var(--lt-bg-hover)] text-[var(--lt-text-primary)]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteRule(rule.id)}
                      aria-label="Delete rule"
                      className="p-1.5 rounded text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {mode === 'manage' && (
          <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[var(--lt-border)] bg-[var(--lt-bg-surface)]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-[var(--lt-accent-cta)] text-white text-xs font-semibold hover:opacity-95"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default ConditionalFormatDialog;
