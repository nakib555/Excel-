import React, { useState, lazy, Suspense } from 'react';
import { Table } from 'lucide-react';
import { RibbonButton, SmartDropdown } from '../../shared';
import { TableStylePreset } from '../../../../types';
import { DropdownGridSkeleton } from '../../../Skeletons';

// Import data needed for props/types
export { TABLE_STYLES } from './tableData';
export { StylePreviewItem } from './TableStylesGallery';
export type { TableStylePreset } from '../../../../types';

// Lazy load the gallery content
const TableStylesGallery = lazy(() => import('./TableStylesGallery'));

interface FormatAsTableProps {
    onFormatAsTable?: (style: TableStylePreset) => void;
    compact?: boolean;
}

const FormatAsTable: React.FC<FormatAsTableProps> = ({ onFormatAsTable, compact = false }) => {
    const [open, setOpen] = useState(false);

    const handleSelect = (style: TableStylePreset) => {
        if (onFormatAsTable) onFormatAsTable(style);
        setOpen(false);
    };

    return (
        <SmartDropdown
            open={open}
            onToggle={() => setOpen(!open)}
            contentWidth="w-[90vw] md:w-[480px] max-w-[640px]"
            triggerClassName={compact ? "h-auto" : "h-full"}
            trigger={
                compact ? (
                    <button
                        type="button"
                        aria-label="Table Presets"
                        className={`h-7 px-2 inline-flex items-center gap-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            open
                                ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                                : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                        }`}
                    >
                        <Table size={14} className="text-blue-600" />
                        <span>Table Styles</span>
                    </button>
                ) : (
                    <RibbonButton 
                        variant="large" 
                        icon={<Table size={20} className="text-blue-600" />} 
                        label="Format as" 
                        subLabel="Table" 
                        onClick={() => {}} 
                        hasDropdown 
                        active={open}
                        title="Format as Table"
                    />
                )
            }
        >
            <Suspense fallback={<DropdownGridSkeleton />}>
                <TableStylesGallery onSelect={handleSelect} />
            </Suspense>
        </SmartDropdown>
    );
};

export default FormatAsTable;