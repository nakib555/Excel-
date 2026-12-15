import React, { useState, useMemo, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CellData, CellId, SheetChart, SheetChartType } from '../../types';
import { extractChartDataset, cn } from '../../utils';
import { BarChart3, LineChart, PieChart, ScatterChart, AreaChart, Columns3, X, GripHorizontal, ChevronDown } from 'lucide-react';

interface SheetChartOverlayProps {
  charts: SheetChart[];
  cells: Record<CellId, CellData>;
  onUpdateChart: (chartId: string, patch: Partial<SheetChart>) => void;
  onDeleteChart: (chartId: string) => void;
}

const CHART_TYPES: { type: SheetChartType; label: string; icon: React.ReactNode }[] = [
  { type: 'column', label: 'Column', icon: <BarChart3 size={12} /> },
  { type: 'bar', label: 'Bar', icon: <Columns3 size={12} /> },
  { type: 'line', label: 'Line', icon: <LineChart size={12} /> },
  { type: 'area', label: 'Area', icon: <AreaChart size={12} /> },
  { type: 'pie', label: 'Pie', icon: <PieChart size={12} /> },
  { type: 'scatter', label: 'Scatter', icon: <ScatterChart size={12} /> },
];

const formatTick = (val: number): string => {
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (Math.abs(val) >= 1_000) return `${(val / 1_000).toFixed(1)}k`;
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
};

const InteractiveChartCard: React.FC<{
  chart: SheetChart;
  cells: Record<CellId, CellData>;
  isCompactViewport: boolean;
  onUpdate: (patch: Partial<SheetChart>) => void;
  onDelete: () => void;
}> = ({ chart, cells, isCompactViewport, onUpdate, onDelete }) => {
  const [hoveredInfo, setHoveredInfo] = useState<{ label: string; series: string; value: number; color: string } | null>(null);
  const [activeDragMode, setActiveDragMode] = useState<'move' | 'resize' | null>(null);
  const dragState = useRef<{ startX: number; startY: number; origX: number; origY: number; mode: 'move' | 'resize'; origW: number; origH: number } | null>(null);

  const dataset = useMemo(() => extractChartDataset(cells, chart.range), [cells, chart.range]);

  const startDrag = (e: React.PointerEvent, mode: 'move' | 'resize') => {
    if (isCompactViewport) return;
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setActiveDragMode(mode);
    dragState.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: chart.x,
      origY: chart.y,
      origW: chart.width,
      origH: chart.height,
      mode
    };
  };

  const onDragMove = (e: React.PointerEvent) => {
    if (!dragState.current) return;
    const dx = e.clientX - dragState.current.startX;
    const dy = e.clientY - dragState.current.startY;
    if (dragState.current.mode === 'move') {
      const maxX = typeof window !== 'undefined' ? Math.max(120, window.innerWidth - 160) : 2000;
      const maxY = typeof window !== 'undefined' ? Math.max(100, window.innerHeight - 160) : 2000;
      onUpdate({
        x: Math.min(maxX, Math.max(52, dragState.current.origX + dx)),
        y: Math.min(maxY, Math.max(36, dragState.current.origY + dy))
      });
    } else {
      onUpdate({
        width: Math.max(260, Math.min(720, dragState.current.origW + dx)),
        height: Math.max(200, Math.min(500, dragState.current.origH + dy))
      });
    }
  };

  const endDrag = () => {
    dragState.current = null;
    setActiveDragMode(null);
  };

  const svgW = 360;
  const svgH = 190;
  const padL = 42;
  const padR = 14;
  const padT = 12;
  const padB = 28;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const allVals = dataset.series.flatMap((s) => s.values);
  const rawMax = Math.max(1, ...allVals);
  const rawMin = Math.min(0, ...allVals);
  const valSpan = rawMax - rawMin || 1;

  const yForValue = (v: number) => padT + plotH - ((v - rawMin) / valSpan) * plotH;
  const baselineY = yForValue(0);

  return (
    <motion.div
      data-chart-id={chart.id}
      initial={{ opacity: 0, scale: 0.94, y: 8 }}
      animate={{
        opacity: 1,
        scale: activeDragMode === 'move' ? 1.012 : 1,
        y: 0,
      }}
      exit={{ opacity: 0, scale: 0.94, y: 8 }}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className={cn(
        "bg-white/95 backdrop-blur-md border rounded-xl flex flex-col overflow-hidden pointer-events-auto transition-shadow duration-150",
        activeDragMode
          ? "border-blue-400 shadow-2xl ring-2 ring-blue-500/25"
          : "border-slate-200 shadow-xl ring-1 ring-slate-900/5",
        isCompactViewport ? "w-full relative" : "absolute z-[55]"
      )}
      style={
        isCompactViewport
          ? { minHeight: 220 }
          : { left: chart.x, top: chart.y, width: chart.width, height: chart.height }
      }
    >
      {/* Header Bar */}
      <div
        onPointerDown={(e) => startDrag(e, 'move')}
        onPointerMove={onDragMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className={cn(
          "flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-100 bg-slate-50/90 select-none",
          !isCompactViewport && "cursor-move"
        )}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {!isCompactViewport && <GripHorizontal size={13} className="text-slate-400 shrink-0" />}
          <span className="text-xs font-bold text-slate-800 truncate">{chart.title}</span>
          <span className="text-[10px] font-mono text-slate-400 shrink-0">{chart.range}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0" onPointerDown={(e) => e.stopPropagation()}>
          <div className="relative">
            <select
              aria-label="Chart Type"
              value={chart.type}
              onChange={(e) => onUpdate({ type: e.target.value as SheetChartType })}
              className="appearance-none bg-white border border-slate-200 rounded-md pl-2 pr-5 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-blue-400 focus:outline-none focus:border-blue-600 cursor-pointer"
            >
              {CHART_TYPES.map((ct) => (
                <option key={ct.type} value={ct.type}>
                  {ct.label}
                </option>
              ))}
            </select>
            <ChevronDown size={11} className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>
          <button
            type="button"
            aria-label="Delete Chart"
            onClick={onDelete}
            className="w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* SVG Plot Area */}
      <div className="relative flex-1 p-2 flex flex-col min-h-0">
        <AnimatePresence>
          {hoveredInfo && (
            <motion.div
              initial={{ opacity: 0, y: -4, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.96 }}
              transition={{ duration: 0.12, ease: [0.22, 1, 0.36, 1] }}
              className="absolute top-2 right-3 z-10 bg-slate-900/90 text-white text-[10px] font-medium px-2 py-1 rounded-md shadow-md pointer-events-none flex items-center gap-1.5"
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: hoveredInfo.color }} />
              <span>{hoveredInfo.label} • {hoveredInfo.series}:</span>
              <strong className="tabular-nums">{hoveredInfo.value.toLocaleString()}</strong>
            </motion.div>
          )}
        </AnimatePresence>

        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-full flex-1 select-none" onMouseLeave={() => setHoveredInfo(null)}>
          {chart.type === 'pie' ? (
            (() => {
              const s = dataset.series[0];
              const vals = s.values.map((v) => Math.max(0, v));
              const total = vals.reduce((a, b) => a + b, 0) || 1;
              const cx = svgW / 2;
              const cy = svgH / 2;
              const radius = Math.min(plotW, plotH) * 0.42;
              let startAngle = -Math.PI / 2;

              return vals.map((v, idx) => {
                const sliceAngle = (v / total) * Math.PI * 2;
                const endAngle = startAngle + sliceAngle;
                const x1 = cx + radius * Math.cos(startAngle);
                const y1 = cy + radius * Math.sin(startAngle);
                const x2 = cx + radius * Math.cos(endAngle);
                const y2 = cy + radius * Math.sin(endAngle);
                const largeArc = sliceAngle > Math.PI ? 1 : 0;
                const color = ['#2563EB', '#0EA5E9', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899'][idx % 6];
                const d =
                  vals.length === 1 || sliceAngle >= Math.PI * 1.999
                    ? `M ${cx} ${cy - radius} A ${radius} ${radius} 0 1 1 ${cx - 0.1} ${cy - radius} Z`
                    : `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;
                startAngle = endAngle;
                return (
                  <path
                    key={idx}
                    d={d}
                    fill={color}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                    className="transition-opacity hover:opacity-85 cursor-pointer"
                    onMouseEnter={() =>
                      setHoveredInfo({
                        label: dataset.labels[idx] || `Item ${idx + 1}`,
                        series: s.name,
                        value: v,
                        color
                      })
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      setHoveredInfo({
                        label: dataset.labels[idx] || `Item ${idx + 1}`,
                        series: s.name,
                        value: v,
                        color
                      });
                    }}
                  />
                );
              });
            })()
          ) : chart.type === 'bar' ? (
            <>
              {/* Horizontal Grid */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const gx = padL + t * plotW;
                const val = rawMin + t * valSpan;
                return (
                  <g key={t}>
                    <line x1={gx} y1={padT} x2={gx} y2={padT + plotH} stroke="#f1f5f9" strokeWidth="1" />
                    <text x={gx} y={svgH - 8} textAnchor="middle" className="fill-slate-400 text-[9px]">
                      {formatTick(val)}
                    </text>
                  </g>
                );
              })}
              {dataset.labels.map((lbl, rowIdx) => {
                const groupH = plotH / Math.max(1, dataset.labels.length);
                const barH = Math.max(4, (groupH * 0.72) / dataset.series.length);
                const groupY = padT + rowIdx * groupH + groupH * 0.14;
                return (
                  <g key={rowIdx}>
                    <text
                      x={padL - 5}
                      y={groupY + (barH * dataset.series.length) / 2 + 3}
                      textAnchor="end"
                      className="fill-slate-500 text-[9px]"
                    >
                      {lbl.slice(0, 7)}
                    </text>
                    {dataset.series.map((s, sIdx) => {
                      const val = s.values[rowIdx] ?? 0;
                      const zeroX = padL + ((0 - rawMin) / valSpan) * plotW;
                      const valX = padL + ((val - rawMin) / valSpan) * plotW;
                      const rx = Math.min(zeroX, valX);
                      const rw = Math.max(2, Math.abs(valX - zeroX));
                      return (
                        <rect
                          key={s.name}
                          x={rx}
                          y={groupY + sIdx * barH}
                          width={rw}
                          height={Math.max(3, barH - 1.5)}
                          rx={2}
                          fill={s.color}
                          className="hover:opacity-80 cursor-pointer"
                          onMouseEnter={() => setHoveredInfo({ label: lbl, series: s.name, value: val, color: s.color })}
                          onClick={(e) => {
                            e.stopPropagation();
                            setHoveredInfo({ label: lbl, series: s.name, value: val, color: s.color });
                          }}
                        />
                      );
                    })}
                  </g>
                );
              })}
            </>
          ) : (
            <>
              {/* Vertical Y Gridlines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const gy = padT + plotH - t * plotH;
                const val = rawMin + t * valSpan;
                return (
                  <g key={t}>
                    <line x1={padL} y1={gy} x2={padL + plotW} y2={gy} stroke="#f1f5f9" strokeWidth="1" />
                    <text x={padL - 6} y={gy + 3} textAnchor="end" className="fill-slate-400 text-[9px] tabular-nums">
                      {formatTick(val)}
                    </text>
                  </g>
                );
              })}
              {/* X-axis Labels */}
              {dataset.labels.map((lbl, idx) => {
                const step = Math.max(1, Math.ceil(dataset.labels.length / 8));
                if (idx % step !== 0 && idx !== dataset.labels.length - 1) return null;
                const cx =
                  chart.type === 'column'
                    ? padL + (idx + 0.5) * (plotW / dataset.labels.length)
                    : padL + (dataset.labels.length === 1 ? plotW / 2 : (idx / (dataset.labels.length - 1)) * plotW);
                return (
                  <text key={idx} x={cx} y={svgH - 8} textAnchor="middle" className="fill-slate-500 text-[9px]">
                    {lbl.slice(0, 8)}
                  </text>
                );
              })}

              {/* Column Bars */}
              {chart.type === 'column' &&
                dataset.labels.map((lbl, idx) => {
                  const groupW = plotW / Math.max(1, dataset.labels.length);
                  const barW = Math.max(4, (groupW * 0.72) / dataset.series.length);
                  const groupX = padL + idx * groupW + groupW * 0.14;
                  return dataset.series.map((s, sIdx) => {
                    const val = s.values[idx] ?? 0;
                    const vy = yForValue(val);
                    const ry = Math.min(vy, baselineY);
                    const rh = Math.max(2, Math.abs(baselineY - vy));
                    return (
                      <rect
                        key={`${idx}-${s.name}`}
                        x={groupX + sIdx * barW}
                        y={ry}
                        width={Math.max(3, barW - 2)}
                        height={rh}
                        rx={2}
                        fill={s.color}
                        className="hover:opacity-80 cursor-pointer transition-opacity"
                        onMouseEnter={() => setHoveredInfo({ label: lbl, series: s.name, value: val, color: s.color })}
                        onClick={(e) => {
                          e.stopPropagation();
                          setHoveredInfo({ label: lbl, series: s.name, value: val, color: s.color });
                        }}
                      />
                    );
                  });
                })}

              {/* Line / Area / Scatter */}
              {(chart.type === 'line' || chart.type === 'area' || chart.type === 'scatter') &&
                dataset.series.map((s) => {
                  const pts = s.values.map((val, idx) => {
                    const x = padL + (dataset.labels.length === 1 ? plotW / 2 : (idx / (dataset.labels.length - 1)) * plotW);
                    const y = yForValue(val);
                    return { x, y, val, label: dataset.labels[idx] || `${idx + 1}` };
                  });
                  const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
                  const areaPath =
                    pts.length > 0
                      ? `M ${pts[0].x},${baselineY} ` + pts.map((p) => `L ${p.x},${p.y}`).join(' ') + ` L ${pts[pts.length - 1].x},${baselineY} Z`
                      : '';
                  return (
                    <g key={s.name}>
                      {chart.type === 'area' && <path d={areaPath} fill={s.color} fillOpacity={0.18} />}
                      {(chart.type === 'line' || chart.type === 'area') && (
                        <polyline
                          fill="none"
                          stroke={s.color}
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={poly}
                        />
                      )}
                      {pts.map((p, idx) => (
                        <circle
                          key={idx}
                          cx={p.x}
                          cy={p.y}
                          r={chart.type === 'scatter' ? 4.5 : 3.2}
                          fill={s.color}
                          stroke="#ffffff"
                          strokeWidth="1.2"
                          className="cursor-pointer hover:r-5"
                          onMouseEnter={() => setHoveredInfo({ label: p.label, series: s.name, value: p.val, color: s.color })}
                          onClick={(e) => {
                            e.stopPropagation();
                            setHoveredInfo({ label: p.label, series: s.name, value: p.val, color: s.color });
                          }}
                        />
                      ))}
                    </g>
                  );
                })}
            </>
          )}
        </svg>

        {/* Compact Legend */}
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pt-1 border-t border-slate-100 text-[10px] text-slate-600">
          {chart.type === 'pie'
            ? dataset.labels.slice(0, 6).map((lbl, idx) => (
                <div key={idx} className="flex items-center gap-1">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: ['#2563EB', '#0EA5E9', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899'][idx % 6] }}
                  />
                  <span className="truncate max-w-[72px]">{lbl}</span>
                </div>
              ))
            : dataset.series.map((s) => (
                <div key={s.name} className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
                  <span className="truncate max-w-[90px] font-medium">{s.name}</span>
                </div>
              ))}
        </div>
      </div>

      {/* Resize Corner Handle (Desktop/Tablet) */}
      {!isCompactViewport && (
        <div
          onPointerDown={(e) => startDrag(e, 'resize')}
          onPointerMove={onDragMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          title="Drag to resize chart"
          className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize flex items-end justify-end p-0.5 text-slate-300 hover:text-blue-600"
        >
          <svg viewBox="0 0 10 10" className="w-2.5 h-2.5 fill-current">
            <path d="M10 10H2L10 2z" />
          </svg>
        </div>
      )}
    </motion.div>
  );
};

const SheetChartOverlay: React.FC<SheetChartOverlayProps> = ({ charts, cells, onUpdateChart, onDeleteChart }) => {
  const [mobileMinimized, setMobileMinimized] = useState(false);
  const [isCompactViewport, setIsCompactViewport] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const onResize = () => setIsCompactViewport(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const hasCharts = Boolean(charts && charts.length > 0);

  if (isCompactViewport) {
    return (
      <AnimatePresence>
        {hasCharts && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-[64px] left-2 right-2 z-[55] flex flex-col gap-2 pointer-events-none md:hidden"
          >
            <div className="flex justify-end pointer-events-auto">
              <button
                type="button"
                onClick={() => setMobileMinimized((prev) => !prev)}
                className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold shadow-md transition-transform active:scale-95 cursor-pointer"
              >
                {mobileMinimized ? `Show Charts (${charts.length})` : `Minimize Charts (${charts.length})`}
              </button>
            </div>
            <AnimatePresence initial={false}>
              {!mobileMinimized && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="max-h-[42vh] overflow-y-auto flex flex-col gap-2 pointer-events-auto"
                >
                  <AnimatePresence>
                    {charts.map((chart) => (
                      <InteractiveChartCard
                        key={chart.id}
                        chart={chart}
                        cells={cells}
                        isCompactViewport={true}
                        onUpdate={(patch) => onUpdateChart(chart.id, patch)}
                        onDelete={() => onDeleteChart(chart.id)}
                      />
                    ))}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    );
  }

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-[55]">
      <AnimatePresence>
        {hasCharts &&
          charts.map((chart) => (
            <InteractiveChartCard
              key={chart.id}
              chart={chart}
              cells={cells}
              isCompactViewport={false}
              onUpdate={(patch) => onUpdateChart(chart.id, patch)}
              onDelete={() => onDeleteChart(chart.id)}
            />
          ))}
      </AnimatePresence>
    </div>
  );
};

export default SheetChartOverlay;
