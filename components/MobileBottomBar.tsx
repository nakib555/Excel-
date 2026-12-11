import React from 'react';
import { Layers, Edit3, SlidersHorizontal, Search } from 'lucide-react';

interface MobileBottomBarProps {
  activeSheetName: string;
  activeCell: string | null;
  onOpenSheets: () => void;
  onOpenEditor: () => void;
  onOpenTools: () => void;
  onOpenFind: () => void;
}

export const MobileBottomBar: React.FC<MobileBottomBarProps> = ({
  activeSheetName,
  activeCell,
  onOpenSheets,
  onOpenEditor,
  onOpenTools,
  onOpenFind,
}) => {
  return (
    <nav
      aria-label="Mobile workspace controls"
      className="md:hidden h-12 pb-safe bg-white border-t border-slate-200 flex items-center justify-around px-1 flex-shrink-0 z-40"
    >
      <button
        type="button"
        onClick={onOpenSheets}
        className="flex-1 min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-slate-600 active:bg-slate-100 rounded-lg px-1"
      >
        <Layers size={17} className="text-slate-600" />
        <span className="text-[10px] font-medium truncate max-w-[74px]">{activeSheetName}</span>
      </button>

      <button
        type="button"
        onClick={onOpenEditor}
        className="flex-1 min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-blue-700 active:bg-blue-50 rounded-lg px-1"
      >
        <Edit3 size={17} className="text-blue-600" />
        <span className="text-[10px] font-semibold">Edit {activeCell || 'Cell'}</span>
      </button>

      <button
        type="button"
        onClick={onOpenTools}
        aria-label="Workspace Tools"
        className="flex-1 min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-slate-600 active:bg-slate-100 rounded-lg px-1"
      >
        <SlidersHorizontal size={17} className="text-slate-600" />
        <span className="text-[10px] font-medium">Tools</span>
      </button>

      <button
        type="button"
        onClick={onOpenFind}
        className="flex-1 min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-slate-600 active:bg-slate-100 rounded-lg px-1"
      >
        <Search size={17} className="text-slate-600" />
        <span className="text-[10px] font-medium">Find</span>
      </button>
    </nav>
  );
};

export default MobileBottomBar;
