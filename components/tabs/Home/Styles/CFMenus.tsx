import React from 'react';
import {
  ChevronRight,
  ChevronLeft,
  ArrowLeftRight,
  Equal,
  Type,
  Calendar,
  Copy,
  ArrowUp,
  ArrowDown,
  Percent,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import { cn } from '../../../../utils';
import { Tooltip } from '../../shared';

export interface CFMenuCallbacks {
  onApplyRule?: (ruleType: string, customVal?: any) => void;
  onClose?: () => void;
}

const SubMenuItem = ({
  label,
  icon,
  shortcut,
  onClick,
}: {
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  onClick?: () => void;
}) => (
  <Tooltip content={label} side="right" sideOffset={5} delayDuration={500}>
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3 px-4 py-2 text-[13px] text-slate-700 hover:bg-blue-50 hover:text-blue-700 border border-transparent transition-all text-left w-full whitespace-nowrap group rounded-md"
    >
      {icon && <div className="w-5 flex justify-center items-center opacity-80 group-hover:opacity-100">{icon}</div>}
      <span className="flex-1 font-medium">{label}</span>
      {shortcut && <span className="text-[10px] text-slate-400">{shortcut}</span>}
    </button>
  </Tooltip>
);

const MenuHeader = ({ label }: { label: string }) => (
  <div className="px-4 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50/70 mb-1 mt-1 first:mt-0">
    {label}
  </div>
);

export const HighlightCellsMenu: React.FC<CFMenuCallbacks> = ({ onApplyRule, onClose }) => {
  const trigger = (ruleType: string) => {
    onApplyRule?.(ruleType);
    onClose?.();
  };
  return (
    <div className="flex flex-col py-1">
      <MenuHeader label="Highlight Rules" />
      <SubMenuItem
        label="Greater Than Highlight"
        icon={<ChevronRight size={14} className="text-rose-500 stroke-[3]" />}
        onClick={() => trigger('greaterThan')}
      />
      <SubMenuItem
        label="Less Than Highlight"
        icon={<ChevronLeft size={14} className="text-emerald-600 stroke-[3]" />}
        onClick={() => trigger('lessThan')}
      />
      <SubMenuItem
        label="Between Highlight"
        icon={<ArrowLeftRight size={14} className="text-amber-500 stroke-[2.5]" />}
        onClick={() => trigger('between')}
      />
      <SubMenuItem
        label="Equal To Highlight"
        icon={<Equal size={14} className="text-indigo-500 stroke-[3]" />}
        onClick={() => trigger('equal')}
      />
      <SubMenuItem
        label="Text Contains Highlight"
        icon={<Type size={14} className="text-blue-600 stroke-[2.5]" />}
        onClick={() => trigger('containsText')}
      />
      <SubMenuItem
        label="Date Occurring Highlight"
        icon={<Calendar size={14} className="text-sky-500 stroke-[2.5]" />}
        onClick={() => trigger('dateOccurring')}
      />
      <SubMenuItem
        label="Duplicate Values Highlight"
        icon={<Copy size={14} className="text-indigo-600 stroke-[2.5]" />}
        onClick={() => trigger('duplicate')}
      />
    </div>
  );
};

export const TopBottomRulesMenu: React.FC<CFMenuCallbacks> = ({ onApplyRule, onClose }) => {
  const trigger = (ruleType: string) => {
    onApplyRule?.(ruleType);
    onClose?.();
  };
  return (
    <div className="flex flex-col py-1">
      <MenuHeader label="Top / Bottom" />
      <SubMenuItem
        label="Top 10 Items"
        icon={<ArrowUp size={14} className="text-blue-600 stroke-[3]" />}
        onClick={() => trigger('topN')}
      />
      <SubMenuItem
        label="Top 10%"
        icon={<Percent size={14} className="text-blue-600 stroke-[3]" />}
        onClick={() => trigger('topPercent')}
      />
      <SubMenuItem
        label="Bottom 10 Items"
        icon={<ArrowDown size={14} className="text-rose-500 stroke-[3]" />}
        onClick={() => trigger('bottomN')}
      />
      <SubMenuItem
        label="Bottom 10%"
        icon={<Percent size={14} className="text-rose-500 stroke-[3]" />}
        onClick={() => trigger('bottomPercent')}
      />
      <div className="h-[1px] bg-slate-100 my-1 mx-4" />
      <MenuHeader label="Average" />
      <SubMenuItem
        label="Above Average"
        icon={<TrendingUp size={14} className="text-blue-600 stroke-[2.5]" />}
        onClick={() => trigger('aboveAverage')}
      />
      <SubMenuItem
        label="Below Average"
        icon={<TrendingDown size={14} className="text-amber-500 stroke-[2.5]" />}
        onClick={() => trigger('belowAverage')}
      />
    </div>
  );
};

const BarPreview: React.FC<{ color: string; gradient?: boolean; onClick?: () => void }> = ({
  color,
  gradient = false,
  onClick,
}) => {
  const label = gradient ? `Gradient Data Bar ${color}` : `Solid Data Bar ${color}`;
  return (
    <Tooltip content={label} delayDuration={300}>
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        className="p-1 hover:bg-blue-50 hover:scale-105 transition-all rounded-md border border-transparent hover:border-blue-200 group"
      >
        <div className="w-9 h-9 bg-white border border-slate-200 p-1 flex flex-col justify-center gap-[3px] shadow-xs rounded-sm">
          {[0.8, 0.6, 0.4, 0.9].map((w, i) => (
            <div
              key={i}
              className="h-1 rounded-[1px]"
              style={{
                width: `${w * 100}%`,
                background: gradient ? `linear-gradient(to right, ${color}, white)` : color,
              }}
            />
          ))}
        </div>
      </button>
    </Tooltip>
  );
};

const BAR_COLORS = ['#2563eb', '#10b981', '#ef4444', '#f59e0b', '#06b6d4', '#8b5cf6'];

export const DataBarsMenu: React.FC<CFMenuCallbacks> = ({ onApplyRule, onClose }) => {
  const trigger = (color: string, gradient: boolean) => {
    onApplyRule?.('databar', { color, gradient });
    onClose?.();
  };
  return (
    <div className="flex flex-col py-1 w-max max-w-full">
      <MenuHeader label="Gradient Fill" />
      <div className="grid grid-cols-6 gap-1.5 px-3 pb-2.5">
        {BAR_COLORS.map((c) => (
          <BarPreview key={`grad-${c}`} color={c} gradient onClick={() => trigger(c, true)} />
        ))}
      </div>

      <MenuHeader label="Solid Fill" />
      <div className="grid grid-cols-6 gap-1.5 px-3 pb-2">
        {BAR_COLORS.map((c) => (
          <BarPreview key={`solid-${c}`} color={c} onClick={() => trigger(c, false)} />
        ))}
      </div>
    </div>
  );
};

const ScalePreview: React.FC<{ colors: string[]; onClick?: () => void }> = ({ colors, onClick }) => (
  <Tooltip content="Apply Color Scale" delayDuration={300}>
    <button
      type="button"
      aria-label={`Color Scale ${colors.slice(0, 3).join(' ')}`}
      onClick={onClick}
      className="p-1 hover:bg-blue-50 hover:scale-105 transition-all rounded-md border border-transparent hover:border-blue-200 group"
    >
      <div className="w-9 h-9 bg-white border border-slate-200 p-[2px] grid grid-cols-2 gap-[1px] shadow-xs rounded-sm overflow-hidden">
        {colors.map((c, i) => (
          <div key={i} className="w-full h-full" style={{ backgroundColor: c }} />
        ))}
      </div>
    </button>
  </Tooltip>
);

const SCALES = [
  ['#93c5fd', '#dbeafe', '#2563eb', '#ffffff'],
  ['#86efac', '#fef08a', '#fca5a5', '#ffffff'],
  ['#fca5a5', '#fef08a', '#86efac', '#ffffff'],
  ['#93c5fd', '#ffffff', '#fca5a5', '#ffffff'],
  ['#fca5a5', '#ffffff', '#93c5fd', '#ffffff'],
  ['#86efac', '#ffffff', '#ffffff', '#ffffff'],
  ['#ffffff', '#93c5fd', '#ffffff', '#ffffff'],
  ['#fef08a', '#86efac', '#ffffff', '#ffffff'],
];

export const ColorScalesMenu: React.FC<CFMenuCallbacks> = ({ onApplyRule, onClose }) => {
  const trigger = (scale: string[]) => {
    onApplyRule?.('colorscale', scale);
    onClose?.();
  };
  return (
    <div className="flex flex-col py-1 w-max max-w-full">
      <MenuHeader label="Color Scales" />
      <div className="grid grid-cols-4 gap-1.5 px-3 pb-2">
        {SCALES.map((s, i) => (
          <ScalePreview key={i} colors={s} onClick={() => trigger(s)} />
        ))}
      </div>
    </div>
  );
};

const SetRow = ({ children, onClick }: { children?: React.ReactNode; onClick?: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex items-center justify-around w-full py-2 px-2 hover:bg-blue-50 hover:border-blue-200 border border-transparent rounded-md transition-all group"
  >
    {children}
  </button>
);

export const IconSetsMenu: React.FC<CFMenuCallbacks> = ({ onApplyRule, onClose }) => {
  const trigger = (iconStyle: string) => {
    onApplyRule?.('iconset', iconStyle);
    onClose?.();
  };
  return (
    <div className="flex flex-col py-1 w-56 max-w-full">
      <MenuHeader label="Status Indicators" />
      <div className="px-2 flex flex-col gap-1">
        <SetRow onClick={() => trigger('arrows')}>
          <span className="text-xs font-semibold text-emerald-700">▲ Positive</span>
          <span className="text-xs font-semibold text-amber-600">● Neutral</span>
          <span className="text-xs font-semibold text-rose-600">▼ Alert</span>
        </SetRow>
        <SetRow onClick={() => trigger('signalDots')}>
          <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
          <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
          <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
          <span className="text-xs text-slate-600 font-medium">Signal Dots</span>
        </SetRow>
        <SetRow onClick={() => trigger('stars')}>
          <span className="text-xs font-bold text-amber-500">★ ★ ★</span>
          <span className="text-xs text-slate-600 font-medium">Highlight Tier</span>
        </SetRow>
      </div>
    </div>
  );
};

export { cn };