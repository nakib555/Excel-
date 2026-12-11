import React, { useMemo } from 'react';
import { CellData, CellId, SparklineConfig } from '../../types';
import { extractSparklineValues } from '../../utils';

interface SparklineCellProps {
  config: SparklineConfig;
  cells: Record<CellId, CellData>;
}

const SparklineCell: React.FC<SparklineCellProps> = ({ config, cells }) => {
  const values = useMemo(() => extractSparklineValues(cells, config.sourceRange), [cells, config.sourceRange]);

  if (values.length === 0) {
    return (
      <span className="text-[10px] text-slate-400 font-mono truncate">
        {config.sourceRange}
      </span>
    );
  }

  const w = 100;
  const h = 24;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  if (config.type === 'column') {
    const barW = Math.max(2, (w - 4) / values.length - 1.5);
    return (
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="w-full h-full max-h-[26px] overflow-visible">
        {values.map((v, i) => {
          const normH = Math.max(2, ((v - Math.min(0, min)) / (Math.max(max, 0) - Math.min(0, min) || 1)) * (h - 4));
          const x = 2 + i * ((w - 4) / values.length);
          const y = h - 2 - normH;
          return (
            <rect
              key={i}
              x={x}
              y={y}
              width={barW}
              height={normH}
              rx={1}
              fill={v < 0 ? '#ef4444' : i === values.length - 1 ? '#1d4ed8' : '#2563eb'}
            />
          );
        })}
      </svg>
    );
  }

  if (config.type === 'winloss') {
    const mid = h / 2;
    const barW = Math.max(2, (w - 4) / values.length - 1.5);
    return (
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="w-full h-full max-h-[26px]">
        <line x1={0} y1={mid} x2={w} y2={mid} stroke="#cbd5e1" strokeWidth="0.75" />
        {values.map((v, i) => {
          const isPositive = v >= 0;
          const x = 2 + i * ((w - 4) / values.length);
          return (
            <rect
              key={i}
              x={x}
              y={isPositive ? 3 : mid + 1}
              width={barW}
              height={mid - 4}
              rx={1}
              fill={isPositive ? '#2563eb' : '#ef4444'}
            />
          );
        })}
      </svg>
    );
  }

  // Default: smooth crisp line sparkline
  const points = values.map((v, i) => {
    const x = values.length === 1 ? w / 2 : 3 + (i / (values.length - 1)) * (w - 6);
    const y = h - 3 - ((v - min) / span) * (h - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const lastPt = points[points.length - 1]?.split(',') || ['50', '12'];

  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="w-full h-full max-h-[26px] overflow-visible">
      <polyline
        fill="none"
        stroke="#2563eb"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points.join(' ')}
      />
      <circle cx={lastPt[0]} cy={lastPt[1]} r="2.2" fill="#1d4ed8" stroke="#ffffff" strokeWidth="0.8" />
    </svg>
  );
};

export default SparklineCell;
