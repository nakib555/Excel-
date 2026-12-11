import React, { useState, lazy, Suspense } from 'react';
import { Palette, ChevronDown } from 'lucide-react';
import { SmartDropdown, Tooltip } from '../../shared';
import { CellStyle } from '../../../../types';
import { DropdownGridSkeleton } from '../../../Skeletons';
import { cn } from '../../../../utils';

const CellStylesGallery = lazy(() => import('./CellStylesGallery'));

interface CellStylesProps {
    onApplyStyle?: (style: CellStyle) => void;
    onMergeStyles?: () => void;
}

interface StylePreset {
    name: string;
    style: CellStyle;
}

const CellStyles: React.FC<CellStylesProps> = ({ onApplyStyle, onMergeStyles }) => {
    const [open, setOpen] = useState(false);

    const handleSelect = (preset: StylePreset) => {
        if (onApplyStyle) {
            const finalStyle: CellStyle = { ...preset.style };
            
            if (preset.name === "Normal") {
                Object.assign(finalStyle, {
                    bg: undefined, color: undefined, bold: false, italic: false, underline: false,
                    borders: undefined, fontSize: 13, fontFamily: 'DM Sans'
                });
            }

            onApplyStyle(finalStyle);
        }
        setOpen(false);
    };

    return (
        <SmartDropdown
            open={open}
            onToggle={() => setOpen(!open)}
            contentWidth="w-[340px] md:w-[520px]"
            trigger={
                <Tooltip content="Cell Styles">
                    <button
                        type="button"
                        aria-label="Cell Styles"
                        className={cn(
                            'h-7 px-2 inline-flex items-center gap-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0',
                            open
                                ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                                : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                        )}
                    >
                        <Palette size={14} className="text-blue-600" />
                        <span>Styles</span>
                        <ChevronDown size={11} className="opacity-60" />
                    </button>
                </Tooltip>
            }
        >
            <Suspense fallback={<DropdownGridSkeleton />}>
                <CellStylesGallery 
                    onSelect={handleSelect} 
                    onMerge={() => { onMergeStyles?.(); setOpen(false); }} 
                />
            </Suspense>
        </SmartDropdown>
    );
};

export default CellStyles;