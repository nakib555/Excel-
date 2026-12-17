import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bookmark,
  Check,
  Copy,
  Palette,
  RotateCcw,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { cn, useBackdropDismiss, useOverlayLayer } from '../../utils';
import {
  adjustColorToAA,
  buildSpectralHoneycomb,
  clamp,
  DOCUMENT_READY_PRESETS,
  getColorName,
  getColorSchemes,
  getContrastRatio,
  getLighterToDarkerSteps,
  getWcagBadge,
  GRAYSCALE_16_STEPS,
  hexToHsl,
  hexToHsv,
  hexToRgb,
  hslToHex,
  hsvToHex,
  loadRecentColors,
  loadSavedPalette,
  normalizeHex,
  pushRecentColor,
  rgbToHex,
  saveSavedPalette,
} from '../../app/color/colorUtils';

export type StudioColorRole = 'font' | 'fill' | 'border' | 'general';
type StudioTab = 'custom' | 'standard' | 'harmonies';
type ColorModel = 'rgb' | 'hsl';

export interface ColorsStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  role?: StudioColorRole;
  initialColor?: string | null;
  referenceColor?: string | null;
  allowAutomatic?: boolean;
  automaticLabel?: string;
  onApply: (color: string) => void;
  onResetAutomatic?: () => void;
  initialTab?: StudioTab;
}

const DEFAULT_FALLBACK_HEX = '#2563EB';

export const ColorsStudioModal: React.FC<ColorsStudioModalProps> = ({
  isOpen,
  onClose,
  title = 'Colors',
  role = 'general',
  initialColor,
  referenceColor,
  allowAutomatic = true,
  automaticLabel = 'Automatic',
  onApply,
  onResetAutomatic,
  initialTab = 'custom',
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const squareRef = useRef<HTMLDivElement>(null);

  const normalizedInitial = useMemo(
    () => normalizeHex(initialColor) || (role === 'fill' ? '#FEF3C7' : role === 'font' ? '#0F172A' : DEFAULT_FALLBACK_HEX),
    [initialColor, role]
  );

  const [activeTab, setActiveTab] = useState<StudioTab>(initialTab);
  const [colorModel, setColorModel] = useState<ColorModel>('rgb');
  const [draftHex, setDraftHex] = useState<string>(normalizedInitial);
  const [hexInput, setHexInput] = useState<string>(normalizedInitial);
  const [hsvState, setHsvState] = useState(() => hexToHsv(normalizedInitial));
  const [savedPalette, setSavedPalette] = useState<string[]>(() => loadSavedPalette());
  const [recentColors, setRecentColors] = useState<string[]>(() => loadRecentColors());
  const [contrastRefMode, setContrastRefMode] = useState<'white' | 'dark'>(() => {
    const refNorm = normalizeHex(referenceColor);
    if (refNorm) {
      return getContrastRatio('#FFFFFF', refNorm) > getContrastRatio('#0F172A', refNorm) ? 'dark' : 'white';
    }
    return 'white';
  });
  const [copiedRgb, setCopiedRgb] = useState(false);

  // Sync fresh working color each time modal opens
  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setDraftHex(normalizedInitial);
    setHexInput(normalizedInitial);
    setHsvState(hexToHsv(normalizedInitial));
    setSavedPalette(loadSavedPalette());
    setRecentColors(loadRecentColors());
  }, [isOpen, normalizedInitial, initialTab]);

  useOverlayLayer({
    isOpen,
    onClose,
    containerRef: modalRef,
    trapFocus: true,
    restoreFocus: true,
  });

  const backdropHandlers = useBackdropDismiss(onClose, isOpen);

  const setColorFromHex = useCallback((hex: string, preserveHue?: number) => {
    const norm = normalizeHex(hex);
    if (!norm) return;
    setDraftHex(norm);
    setHexInput(norm);
    const nextHsv = hexToHsv(norm);
    if (typeof preserveHue === 'number' && (nextHsv.s === 0 || nextHsv.v === 0)) {
      nextHsv.h = preserveHue;
    }
    setHsvState(nextHsv);
  }, []);

  const setColorFromHsv = useCallback((nextH: number, nextS: number, nextV: number) => {
    const clampedH = ((Math.round(nextH) % 360) + 360) % 360;
    const clampedS = clamp(Math.round(nextS), 0, 100);
    const clampedV = clamp(Math.round(nextV), 0, 100);
    setHsvState({ h: clampedH, s: clampedS, v: clampedV });
    const hex = hsvToHex(clampedH, clampedS, clampedV);
    setDraftHex(hex);
    setHexInput(hex);
  }, []);

  // Drag handler for 2D SV square
  const updateFromSquarePointer = useCallback(
    (clientX: number, clientY: number) => {
      const rect = squareRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const ratioX = clamp((clientX - rect.left) / rect.width, 0, 1);
      const ratioY = clamp((clientY - rect.top) / rect.height, 0, 1);
      setColorFromHsv(hsvState.h, ratioX * 100, (1 - ratioY) * 100);
    },
    [hsvState.h, setColorFromHsv]
  );

  const handleSquarePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromSquarePointer(e.clientX, e.clientY);
  };

  const handleSquarePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId) && e.buttons === 0) return;
    updateFromSquarePointer(e.clientX, e.clientY);
  };

  const rgb = useMemo(() => hexToRgb(draftHex), [draftHex]);
  const hsl = useMemo(() => hexToHsl(draftHex), [draftHex]);
  const colorName = useMemo(() => getColorName(draftHex), [draftHex]);
  const isSaved = useMemo(() => savedPalette.includes(draftHex), [savedPalette, draftHex]);

  const activeContrastRefHex = useMemo(() => {
    const customRef = normalizeHex(referenceColor);
    if (customRef && contrastRefMode === 'white') {
      // Allow explicit toggle between White (#FFFFFF) and Dark (#0F172A) cleanly
    }
    return contrastRefMode === 'white' ? '#FFFFFF' : '#0F172A';
  }, [contrastRefMode, referenceColor]);

  const contrastRatio = useMemo(
    () => getContrastRatio(draftHex, activeContrastRefHex),
    [draftHex, activeContrastRefHex]
  );
  const wcagBadge = useMemo(() => getWcagBadge(contrastRatio), [contrastRatio]);

  const honeycombCells = useMemo(() => buildSpectralHoneycomb(5, 11.8), []);
  const lighterToDarker = useMemo(() => getLighterToDarkerSteps(draftHex, 9), [draftHex]);
  const colorSchemes = useMemo(() => getColorSchemes(draftHex), [draftHex]);

  const handleToggleSave = () => {
    const next = isSaved
      ? savedPalette.filter((c) => c !== draftHex)
      : [draftHex, ...savedPalette];
    setSavedPalette(saveSavedPalette(next));
  };

  const handleAdjustToAA = () => {
    const adjusted = adjustColorToAA(draftHex, activeContrastRefHex, 4.5);
    setColorFromHex(adjusted, hsvState.h);
  };

  const handleCopyRgb = async () => {
    const text = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
    try {
      await navigator.clipboard?.writeText(text);
    } catch {
      // Ignore clipboard unavailability
    }
    setCopiedRgb(true);
    setTimeout(() => setCopiedRgb(false), 1400);
  };

  const handleHexInputChange = (val: string) => {
    setHexInput(val.toUpperCase());
    const cleaned = val.trim();
    if (/^#?[0-9a-f]{6}$/i.test(cleaned)) {
      const normalized = normalizeHex(cleaned);
      if (normalized) {
        setDraftHex(normalized);
        setHsvState(hexToHsv(normalized));
      }
    }
  };

  const handleConfirmApply = () => {
    const updatedRecent = pushRecentColor(draftHex);
    setRecentColors(updatedRecent);
    onApply(draftHex);
    onClose();
  };

  const handleResetClick = () => {
    if (allowAutomatic && onResetAutomatic) {
      onResetAutomatic();
      onClose();
      return;
    }
    setColorFromHex(normalizedInitial);
  };

  const pureHueHex = useMemo(() => hsvToHex(hsvState.h, 100, 100), [hsvState.h]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="colors-studio-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onMouseDown={backdropHandlers.onMouseDown}
          onClick={backdropHandlers.onClick}
          className="fixed inset-0 z-[11050] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4"
        >
          <motion.div
            key="colors-studio-dialog"
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-label="Colors Studio"
            data-colors-studio-modal="true"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[540px] max-h-[92dvh] bg-[var(--lt-bg-surface)] text-[var(--lt-text-primary)] border border-[var(--lt-border)] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 sm:px-5 py-3 border-b border-[var(--lt-border)] flex items-center justify-between gap-3 bg-[var(--lt-bg-surface)] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[var(--lt-accent-soft)] border border-[var(--lt-accent-border)] text-[var(--lt-accent-text)] flex items-center justify-center shrink-0">
                  <Palette size={16} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-[15px] font-bold leading-tight truncate">Colors</h2>
                  <p className="text-[11px] text-[var(--lt-text-muted)] truncate">{title}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Colors dialog"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)] hover:bg-[var(--lt-bg-hover)] transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Segmented Tab Bar */}
            <div className="px-4 sm:px-5 pt-2.5 pb-2 border-b border-[var(--lt-border-subtle)] bg-[var(--lt-bg-subtle)] shrink-0">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--lt-bg-surface)] border border-[var(--lt-border)]">
                {(
                  [
                    { id: 'custom', label: 'Custom' },
                    { id: 'standard', label: 'Standard' },
                    { id: 'harmonies', label: 'Harmonies & Saved' },
                  ] as const
                ).map((t) => {
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-studio-tab={t.id}
                      onClick={() => setActiveTab(t.id)}
                      className={cn(
                        'py-1.5 px-2 rounded-lg text-[11.5px] sm:text-xs font-semibold transition-all truncate cursor-pointer',
                        active
                          ? 'bg-[var(--lt-accent)] text-white shadow-xs'
                          : 'text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)] hover:text-[var(--lt-text-primary)]'
                      )}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Main Scrollable Content */}
            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin p-4 sm:p-5 space-y-4">
              {activeTab === 'custom' && (
                <div className="space-y-4">
                  {/* 2D Saturation / Brightness Canvas */}
                  <div
                    ref={squareRef}
                    data-preserve-fill="true"
                    data-swatch="true"
                    onPointerDown={handleSquarePointerDown}
                    onPointerMove={handleSquarePointerMove}
                    role="slider"
                    aria-label="Color saturation and lightness selector"
                    tabIndex={0}
                    className="relative w-full h-40 sm:h-48 cursor-crosshair touch-none select-none"
                  >
                    <div
                      data-preserve-fill="true"
                      className="absolute inset-0 rounded-xl border border-[var(--lt-border-strong)] overflow-hidden pointer-events-none shadow-inner"
                      style={{ backgroundColor: pureHueHex }}
                    >
                      <div
                        data-preserve-fill="true"
                        className="absolute inset-0 pointer-events-none"
                        style={{ background: 'linear-gradient(to right, #ffffff 0%, rgba(255,255,255,0) 100%)' }}
                      />
                      <div
                        data-preserve-fill="true"
                        className="absolute inset-0 pointer-events-none"
                        style={{ background: 'linear-gradient(to top, #000000 0%, rgba(0,0,0,0) 100%)' }}
                      />
                    </div>
                    <div
                      data-preserve-fill="true"
                      data-swatch="true"
                      className="absolute w-4 h-4 -ml-2 -mt-2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45),0_2px_6px_rgba(0,0,0,0.35)] pointer-events-none"
                      style={{
                        left: `${hsvState.s}%`,
                        top: `${100 - hsvState.v}%`,
                        backgroundColor: draftHex,
                      }}
                    />
                  </div>

                  {/* Hue Rainbow Slider */}
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--lt-text-muted)] w-8 shrink-0">
                      Hue
                    </span>
                    <div className="relative flex-1 h-5 flex items-center">
                      <div
                        data-preserve-fill="true"
                        className="w-full h-3 rounded-full border border-[var(--lt-border-strong)]"
                        style={{
                          background:
                            'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
                        }}
                      />
                      <input
                        type="range"
                        aria-label="Hue angle"
                        min={0}
                        max={359}
                        value={hsvState.h}
                        onChange={(e) => setColorFromHsv(Number(e.target.value), hsvState.s, hsvState.v)}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                      <div
                        data-preserve-fill="true"
                        className="absolute w-4 h-4 -ml-2 rounded-full border-2 border-white shadow-md pointer-events-none"
                        style={{
                          left: `${(hsvState.h / 359) * 100}%`,
                          backgroundColor: pureHueHex,
                        }}
                      />
                    </div>
                    <span className="w-11 text-right font-mono text-xs font-semibold tabular-nums text-[var(--lt-text-secondary)]">
                      {hsvState.h}°
                    </span>
                  </div>

                  {/* Hex Input, Copy RGB, Model Switch & Save Toggle */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center flex-1 min-w-[140px] h-9 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-subtle)] px-2.5 gap-2">
                      <span
                        data-preserve-fill="true"
                        data-swatch="true"
                        className="w-4 h-4 rounded border border-black/15 shrink-0"
                        style={{ backgroundColor: draftHex }}
                      />
                      <input
                        type="text"
                        aria-label="Hex color value"
                        value={hexInput}
                        onChange={(e) => handleHexInputChange(e.target.value)}
                        onBlur={() => setHexInput(draftHex)}
                        className="w-full bg-transparent text-xs font-mono font-semibold text-[var(--lt-text-primary)] outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={handleCopyRgb}
                      title="Copy RGB value"
                      className="h-9 px-2.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] hover:bg-[var(--lt-bg-hover)] text-[11px] font-mono text-[var(--lt-text-secondary)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedRgb ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                      <span>{copiedRgb ? 'Copied' : `${rgb.r}, ${rgb.g}, ${rgb.b}`}</span>
                    </button>

                    <div className="flex items-center p-0.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-subtle)]">
                      {(['rgb', 'hsl'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setColorModel(m)}
                          className={cn(
                            'px-2.5 py-1 rounded-md text-[11px] font-bold uppercase cursor-pointer transition-colors',
                            colorModel === m
                              ? 'bg-[var(--lt-bg-surface)] text-[var(--lt-accent-text)] shadow-2xs'
                              : 'text-[var(--lt-text-muted)] hover:text-[var(--lt-text-primary)]'
                          )}
                        >
                          {m}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handleToggleSave}
                      aria-pressed={isSaved}
                      className={cn(
                        'h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                        isSaved
                          ? 'bg-[var(--lt-accent-soft)] border-[var(--lt-accent-border)] text-[var(--lt-accent-text)]'
                          : 'bg-[var(--lt-bg-surface)] border-[var(--lt-border)] text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)]'
                      )}
                    >
                      <Bookmark size={13} className={isSaved ? 'fill-current' : ''} />
                      <span>{isSaved ? 'Saved' : 'Save'}</span>
                    </button>
                  </div>

                  {/* RGB or HSL Channel Sliders + Numeric Fields */}
                  {colorModel === 'rgb' ? (
                    <div className="space-y-2.5 p-3 rounded-xl border border-[var(--lt-border)] bg-[var(--lt-bg-subtle)]">
                      {(
                        [
                          {
                            key: 'r' as const,
                            label: 'Red',
                            val: rgb.r,
                            grad: `linear-gradient(to right, ${rgbToHex(0, rgb.g, rgb.b)}, ${rgbToHex(255, rgb.g, rgb.b)})`,
                            onChange: (n: number) => setColorFromHex(rgbToHex(n, rgb.g, rgb.b), hsvState.h),
                          },
                          {
                            key: 'g' as const,
                            label: 'Green',
                            val: rgb.g,
                            grad: `linear-gradient(to right, ${rgbToHex(rgb.r, 0, rgb.b)}, ${rgbToHex(rgb.r, 255, rgb.b)})`,
                            onChange: (n: number) => setColorFromHex(rgbToHex(rgb.r, n, rgb.b), hsvState.h),
                          },
                          {
                            key: 'b' as const,
                            label: 'Blue',
                            val: rgb.b,
                            grad: `linear-gradient(to right, ${rgbToHex(rgb.r, rgb.g, 0)}, ${rgbToHex(rgb.r, rgb.g, 255)})`,
                            onChange: (n: number) => setColorFromHex(rgbToHex(rgb.r, rgb.g, n), hsvState.h),
                          },
                        ]
                      ).map((ch) => (
                        <div key={ch.key} className="flex items-center gap-3">
                          <span className="text-xs font-semibold text-[var(--lt-text-secondary)] w-11 shrink-0">
                            {ch.label}
                          </span>
                          <div className="relative flex-1 h-5 flex items-center">
                            <div
                              data-preserve-fill="true"
                              className="w-full h-2.5 rounded-full border border-black/15"
                              style={{ background: ch.grad }}
                            />
                            <input
                              type="range"
                              aria-label={`${ch.label} channel`}
                              min={0}
                              max={255}
                              value={ch.val}
                              onChange={(e) => ch.onChange(Number(e.target.value))}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                            />
                            <div
                              data-preserve-fill="true"
                              className="absolute w-3.5 h-3.5 -ml-[7px] rounded-full bg-white border-2 border-slate-700 shadow pointer-events-none"
                              style={{ left: `${(ch.val / 255) * 100}%` }}
                            />
                          </div>
                          <input
                            type="number"
                            aria-label={`${ch.label} numeric value`}
                            min={0}
                            max={255}
                            value={ch.val}
                            onChange={(e) => ch.onChange(clamp(parseInt(e.target.value || '0', 10), 0, 255))}
                            className="w-14 h-7 px-1.5 rounded-md border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-xs font-mono text-center tabular-nums text-[var(--lt-text-primary)] outline-none focus:border-[var(--lt-accent)]"
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-2.5 p-3 rounded-xl border border-[var(--lt-border)] bg-[var(--lt-bg-subtle)]">
                      {(
                        [
                          {
                            key: 'h' as const,
                            label: 'Hue',
                            val: hsl.h,
                            max: 359,
                            grad: 'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
                            onChange: (n: number) => setColorFromHex(hslToHex(n, hsl.s, hsl.l), n),
                          },
                          {
                            key: 's' as const,
                            label: 'Sat %',
                            val: hsl.s,
                            max: 100,
                            grad: `linear-gradient(to right, ${hslToHex(hsl.h, 0, hsl.l)}, ${hslToHex(hsl.h, 100, hsl.l)})`,
                            onChange: (n: number) => setColorFromHex(hslToHex(hsl.h, n, hsl.l), hsl.h),
                          },
                          {
                            key: 'l' as const,
                            label: 'Light %',
                            val: hsl.l,
                            max: 100,
                            grad: `linear-gradient(to right, #000000, ${hslToHex(hsl.h, hsl.s, 50)}, #ffffff)`,
                            onChange: (n: number) => setColorFromHex(hslToHex(hsl.h, hsl.s, n), hsl.h),
                          },
                        ]
                      ).map((ch) => (
                        <div key={ch.key} className="flex items-center gap-3">
                          <span className="text-xs font-semibold text-[var(--lt-text-secondary)] w-11 shrink-0">
                            {ch.label}
                          </span>
                          <div className="relative flex-1 h-5 flex items-center">
                            <div
                              data-preserve-fill="true"
                              className="w-full h-2.5 rounded-full border border-black/15"
                              style={{ background: ch.grad }}
                            />
                            <input
                              type="range"
                              aria-label={`${ch.label} slider`}
                              min={0}
                              max={ch.max}
                              value={ch.val}
                              onChange={(e) => ch.onChange(Number(e.target.value))}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                            />
                            <div
                              data-preserve-fill="true"
                              className="absolute w-3.5 h-3.5 -ml-[7px] rounded-full bg-white border-2 border-slate-700 shadow pointer-events-none"
                              style={{ left: `${(ch.val / ch.max) * 100}%` }}
                            />
                          </div>
                          <input
                            type="number"
                            aria-label={`${ch.label} numeric value`}
                            min={0}
                            max={ch.max}
                            value={ch.val}
                            onChange={(e) => ch.onChange(clamp(parseInt(e.target.value || '0', 10), 0, ch.max))}
                            className="w-14 h-7 px-1.5 rounded-md border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] text-xs font-mono text-center tabular-nums text-[var(--lt-text-primary)] outline-none focus:border-[var(--lt-accent)]"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'standard' && (
                <div className="space-y-4">
                  {/* Spectral Honeycomb Wheel */}
                  <div className="p-3 rounded-xl border border-[var(--lt-border)] bg-[var(--lt-bg-subtle)] flex flex-col items-center gap-2">
                    <div className="w-full flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--lt-text-muted)]">
                      <span>Spectral Honeycomb</span>
                      <span className="font-mono text-[var(--lt-text-secondary)]">{colorName}</span>
                    </div>
                    <svg
                      viewBox="-132 -118 264 236"
                      className="w-full max-w-[270px] h-[210px] sm:h-[230px] select-none"
                      role="group"
                      aria-label="Spectral color honeycomb"
                    >
                      {honeycombCells.map((cell, idx) => {
                        const r = 11.4;
                        const points = Array.from({ length: 6 }, (_, i) => {
                          const angle = ((60 * i - 30) * Math.PI) / 180;
                          return `${(cell.cx + r * Math.cos(angle)).toFixed(2)},${(cell.cy + r * Math.sin(angle)).toFixed(2)}`;
                        }).join(' ');
                        const selected = draftHex === cell.hex;
                        return (
                          <polygon
                            key={`hex-${idx}-${cell.hex}`}
                            points={points}
                            fill={cell.hex}
                            data-preserve-fill="true"
                            data-swatch="true"
                            stroke={selected ? '#0f172a' : 'rgba(15,23,42,0.16)'}
                            strokeWidth={selected ? 2.2 : 0.7}
                            className="cursor-pointer transition-opacity hover:opacity-85"
                            onClick={() => setColorFromHex(cell.hex)}
                          >
                            <title>{`${cell.hex} · ${getColorName(cell.hex)}`}</title>
                          </polygon>
                        );
                      })}
                    </svg>
                  </div>

                  {/* 16-Step Grayscale & Neutrals */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--lt-text-muted)]">
                      Grayscale & Neutrals (16 Steps)
                    </div>
                    <div className="grid grid-cols-8 sm:grid-cols-16 gap-1">
                      {GRAYSCALE_16_STEPS.map((hex) => {
                        const active = draftHex === hex;
                        return (
                          <button
                            key={hex}
                            type="button"
                            data-preserve-fill="true"
                            data-swatch="true"
                            aria-label={`Neutral ${hex}`}
                            title={hex}
                            onClick={() => setColorFromHex(hex)}
                            className={cn(
                              'h-7 rounded border border-black/15 transition-transform hover:scale-105 cursor-pointer',
                              active && 'ring-2 ring-[var(--lt-accent)] ring-offset-1 z-10'
                            )}
                            style={{ backgroundColor: hex }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Document Ready Presets */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--lt-text-muted)]">
                      Document Ready Presets
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {DOCUMENT_READY_PRESETS.map((preset) => {
                        const active = draftHex === preset.hex;
                        return (
                          <button
                            key={preset.hex}
                            type="button"
                            onClick={() => setColorFromHex(preset.hex)}
                            className={cn(
                              'px-2.5 py-2 rounded-xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer',
                              active
                                ? 'bg-[var(--lt-accent-soft)] border-[var(--lt-accent)] text-[var(--lt-text-primary)]'
                                : 'bg-[var(--lt-bg-surface)] border-[var(--lt-border)] hover:bg-[var(--lt-bg-hover)]'
                            )}
                          >
                            <span
                              data-preserve-fill="true"
                              data-swatch="true"
                              className="w-6 h-6 rounded-md border border-black/15 shrink-0"
                              style={{ backgroundColor: preset.hex }}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">{preset.name}</div>
                              <div className="text-[10px] font-mono text-[var(--lt-text-muted)]">{preset.hex}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'harmonies' && (
                <div className="space-y-4">
                  {/* Lighter to Darker Steps */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--lt-text-muted)]">
                      Lighter to Darker Steps
                    </div>
                    <div className="grid grid-cols-9 gap-1.5">
                      {lighterToDarker.map((hex, i) => {
                        const active = draftHex === hex;
                        return (
                          <button
                            key={`step-${i}-${hex}`}
                            type="button"
                            data-preserve-fill="true"
                            data-swatch="true"
                            aria-label={`Shade ${hex}`}
                            title={hex}
                            onClick={() => setColorFromHex(hex)}
                            className={cn(
                              'h-8 rounded-md border border-black/15 transition-transform hover:scale-105 cursor-pointer',
                              active && 'ring-2 ring-[var(--lt-accent)] ring-offset-1 z-10'
                            )}
                            style={{ backgroundColor: hex }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Matching Color Schemes */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--lt-text-muted)] flex items-center gap-1.5">
                      <Sparkles size={12} className="text-[var(--lt-accent-text)]" />
                      <span>Matching Color Schemes</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(
                        [
                          { title: 'Complementary', items: colorSchemes.complementary },
                          { title: 'Analogous', items: colorSchemes.analogous },
                          { title: 'Triadic', items: colorSchemes.triadic },
                          { title: 'Split Complementary', items: colorSchemes.splitComplementary },
                        ] as const
                      ).map((scheme) => (
                        <div
                          key={scheme.title}
                          className="p-2.5 rounded-xl border border-[var(--lt-border)] bg-[var(--lt-bg-subtle)] space-y-2"
                        >
                          <div className="text-[11px] font-semibold text-[var(--lt-text-secondary)]">
                            {scheme.title}
                          </div>
                          <div className="flex items-center gap-1.5">
                            {scheme.items.map((hex, idx) => (
                              <button
                                key={`${scheme.title}-${idx}-${hex}`}
                                type="button"
                                data-preserve-fill="true"
                                data-swatch="true"
                                onClick={() => setColorFromHex(hex)}
                                title={`${hex} · ${getColorName(hex)}`}
                                className={cn(
                                  'flex-1 h-8 rounded-lg border border-black/15 transition-transform hover:scale-[1.03] cursor-pointer flex items-end justify-center pb-0.5',
                                  draftHex === hex && 'ring-2 ring-[var(--lt-accent)] ring-offset-1'
                                )}
                                style={{ backgroundColor: hex }}
                              >
                                <span
                                  data-preserve-fill="true"
                                  className="text-[9px] font-mono px-1 rounded bg-black/45 text-white"
                                >
                                  {hex}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* My Saved Palette */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--lt-text-muted)]">
                        My Saved Palette
                      </span>
                      <button
                        type="button"
                        onClick={handleToggleSave}
                        className="text-[11px] font-semibold text-[var(--lt-accent-text)] hover:underline cursor-pointer"
                      >
                        {isSaved ? 'Remove current' : '+ Save current'}
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {savedPalette.map((hex) => (
                        <button
                          key={`saved-${hex}`}
                          type="button"
                          data-preserve-fill="true"
                          data-swatch="true"
                          onClick={() => setColorFromHex(hex)}
                          aria-label={`Saved color ${hex}`}
                          title={`${hex} · ${getColorName(hex)}`}
                          className={cn(
                            'w-8 h-8 rounded-lg border border-black/15 transition-transform hover:scale-105 cursor-pointer',
                            draftHex === hex && 'ring-2 ring-[var(--lt-accent)] ring-offset-1'
                          )}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Recently Used */}
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--lt-text-muted)] block">
                      Recently Used
                    </span>
                    {recentColors.length === 0 ? (
                      <p className="text-xs text-[var(--lt-text-muted)] italic">
                        Applied colors will appear here automatically.
                      </p>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {recentColors.map((hex) => (
                          <button
                            key={`recent-${hex}`}
                            type="button"
                            data-preserve-fill="true"
                            data-swatch="true"
                            onClick={() => setColorFromHex(hex)}
                            aria-label={`Recent color ${hex}`}
                            title={`${hex} · ${getColorName(hex)}`}
                            className={cn(
                              'w-7 h-7 rounded-md border border-black/15 transition-transform hover:scale-105 cursor-pointer',
                              draftHex === hex && 'ring-2 ring-[var(--lt-accent)] ring-offset-1'
                            )}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Sticky Footer */}
            <div className="border-t border-[var(--lt-border)] bg-[var(--lt-bg-subtle)] px-4 sm:px-5 py-3 space-y-3 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Contrast Checker + One-Click AA Adjuster */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn(
                      'px-2 py-0.5 rounded-md text-[10.5px] font-bold border',
                      wcagBadge.level === 'AAA'
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                        : wcagBadge.level === 'AA'
                          ? 'bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-300'
                          : 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                    )}
                  >
                    {wcagBadge.label} · {contrastRatio.toFixed(1)}:1
                  </span>

                  <div className="inline-flex rounded-md border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] p-0.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setContrastRefMode('white')}
                      className={cn(
                        'px-1.5 py-0.5 rounded cursor-pointer font-semibold',
                        contrastRefMode === 'white'
                          ? 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)]'
                          : 'text-[var(--lt-text-muted)]'
                      )}
                    >
                      vs White
                    </button>
                    <button
                      type="button"
                      onClick={() => setContrastRefMode('dark')}
                      className={cn(
                        'px-1.5 py-0.5 rounded cursor-pointer font-semibold',
                        contrastRefMode === 'dark'
                          ? 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)]'
                          : 'text-[var(--lt-text-muted)]'
                      )}
                    >
                      vs Dark
                    </button>
                  </div>

                  {contrastRatio < 4.5 && (
                    <button
                      type="button"
                      onClick={handleAdjustToAA}
                      className="px-2 py-0.5 rounded-md bg-[var(--lt-accent-soft)] border border-[var(--lt-accent-border)] text-[var(--lt-accent-text)] text-[10.5px] font-semibold inline-flex items-center gap-1 hover:opacity-90 cursor-pointer"
                    >
                      <Wand2 size={11} />
                      <span>Adjust to AA (4.5:1)</span>
                    </button>
                  )}
                </div>

                {/* NEW / CUR Stacked Preview */}
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <div className="text-[11px] font-semibold text-[var(--lt-text-primary)] leading-tight">
                      {colorName}
                    </div>
                    <div className="text-[10px] font-mono text-[var(--lt-text-muted)]">{draftHex}</div>
                  </div>
                  <div className="w-11 h-9 rounded-lg border border-[var(--lt-border-strong)] overflow-hidden flex flex-col text-[8.5px] font-bold tracking-wider">
                    <div
                      data-preserve-fill="true"
                      data-swatch="true"
                      className="flex-1 flex items-center justify-center"
                      style={{ backgroundColor: draftHex }}
                    >
                      <span
                        data-preserve-fill="true"
                        className="px-1 rounded bg-black/30 text-white"
                      >
                        NEW
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setColorFromHex(normalizedInitial)}
                      data-preserve-fill="true"
                      data-swatch="true"
                      title={`Revert to current (${normalizedInitial})`}
                      className="flex-1 flex items-center justify-center cursor-pointer"
                      style={{ backgroundColor: normalizedInitial }}
                    >
                      <span
                        data-preserve-fill="true"
                        className="px-1 rounded bg-black/30 text-white"
                      >
                        CUR
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleResetClick}
                  className="h-9 px-3 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] hover:bg-[var(--lt-bg-hover)] text-xs font-semibold text-[var(--lt-text-secondary)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw size={13} />
                  <span>{allowAutomatic && onResetAutomatic ? automaticLabel : 'Reset'}</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-9 px-3.5 rounded-lg border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] hover:bg-[var(--lt-bg-hover)] text-xs font-semibold text-[var(--lt-text-secondary)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmApply}
                    data-studio-apply="true"
                    className="h-9 px-4 rounded-lg bg-[var(--lt-accent)] hover:bg-[var(--lt-accent-hover)] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
                  >
                    Apply Color
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default ColorsStudioModal;
