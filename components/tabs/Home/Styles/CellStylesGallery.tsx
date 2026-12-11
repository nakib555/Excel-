
import React from 'react';
import { CellStyle } from '../../../../types';
import { Plus, ChevronRight, Layers } from 'lucide-react';
import { Tooltip } from '../../../shared';

interface StylePreset {
    name: string;
    style: CellStyle;
}

interface CellStylesGalleryProps {
    onSelect: (preset: StylePreset) => void;
    onMerge: () => void;
}

// Mimic Excel's Default Styles
const PRESETS: { category: string; styles: StylePreset[] }[] = [
    {
        category: "Good, Bad and Neutral",
        styles: [
            { name: "Normal", style: { bg: undefined, color: '#0f172a', bold: false, italic: false, underline: false, strikethrough: false, borders: {}, fontSize: 13, fontFamily: 'DM Sans' } },
            { name: "Bad", style: { bg: '#ffc7ce', color: '#9c0006' } },
            { name: "Good", style: { bg: '#c6efce', color: '#006100' } },
            { name: "Neutral", style: { bg: '#ffeb9c', color: '#9c5700' } }
        ]
    },
    {
        category: "Data and Model",
        styles: [
            {
                name: "Calculation",
                style: {
                    bg: '#f2f2f2',
                    color: '#fa7d00',
                    borders: {
                        top: { style: 'thin', color: '#7f7f7f' },
                        bottom: { style: 'thin', color: '#7f7f7f' },
                        left: { style: 'thin', color: '#7f7f7f' },
                        right: { style: 'thin', color: '#7f7f7f' }
                    }
                }
            },
            {
                name: "Check Cell",
                style: {
                    bg: '#a5a5a5',
                    color: '#ffffff',
                    bold: true,
                    borders: {
                        top: { style: 'double', color: '#ffffff' },
                        bottom: { style: 'double', color: '#ffffff' },
                        left: { style: 'double', color: '#ffffff' },
                        right: { style: 'double', color: '#ffffff' }
                    }
                }
            },
            { name: "Explanatory", style: { color: '#7f7f7f', italic: true } },
            {
                name: "Input",
                style: {
                    bg: '#ffcc99',
                    color: '#3f3f76',
                    borders: {
                        top: { style: 'thin', color: '#7f7f7f' },
                        bottom: { style: 'thin', color: '#7f7f7f' },
                        left: { style: 'thin', color: '#7f7f7f' },
                        right: { style: 'thin', color: '#7f7f7f' }
                    }
                }
            },
            {
                name: "Linked Cell",
                style: {
                    color: '#fa7d00',
                    borders: { bottom: { style: 'double', color: '#ff8001' } }
                }
            },
            {
                name: "Note",
                style: {
                    bg: '#ffffcc',
                    color: '#0f172a',
                    borders: {
                        top: { style: 'thin', color: '#b2b2b2' },
                        bottom: { style: 'thin', color: '#b2b2b2' },
                        left: { style: 'thin', color: '#b2b2b2' },
                        right: { style: 'thin', color: '#b2b2b2' }
                    }
                }
            },
            {
                name: "Output",
                style: {
                    bg: '#f2f2f2',
                    color: '#0f172a',
                    bold: true,
                    borders: {
                        top: { style: 'thin', color: '#3f3f3f' },
                        bottom: { style: 'thin', color: '#3f3f3f' },
                        left: { style: 'thin', color: '#3f3f3f' },
                        right: { style: 'thin', color: '#3f3f3f' }
                    }
                }
            },
            { name: "Warning Text", style: { color: '#ff0000' } }
        ]
    },
    {
        category: "Titles and Headings",
        styles: [
            { name: "Heading 1", style: { fontSize: 15, bold: true, color: '#2f75b5', borders: { bottom: { style: 'medium', color: '#2f75b5' } } } },
            { name: "Heading 2", style: { fontSize: 13, bold: true, color: '#2f75b5', borders: { bottom: { style: 'medium', color: '#a9d08e' } } } },
            { name: "Heading 3", style: { fontSize: 11, bold: true, color: '#2f75b5', borders: { bottom: { style: 'thin', color: '#a9d08e' } } } },
            { name: "Heading 4", style: { fontSize: 11, bold: true, color: '#2f75b5' } },
            { name: "Title", style: { fontSize: 18, bold: true, color: '#1f497d' } },
            { name: "Total", style: { bold: true, color: '#0f172a', borders: { top: { style: 'thin', color: '#1f497d' }, bottom: { style: 'double', color: '#1f497d' } } } }
        ]
    },
    {
        category: "Themed Cell Styles",
        styles: [
            { name: "20% - Accent1", style: { bg: '#d9e1f2', color: '#0f172a' } },
            { name: "40% - Accent1", style: { bg: '#b4c6e7', color: '#0f172a' } },
            { name: "60% - Accent1", style: { bg: '#8ea9db', color: '#ffffff' } },
            { name: "Accent1", style: { bg: '#4472c4', color: '#ffffff' } },
            { name: "20% - Accent2", style: { bg: '#fce4d6', color: '#0f172a' } },
            { name: "40% - Accent2", style: { bg: '#f8cbad', color: '#0f172a' } },
            { name: "60% - Accent2", style: { bg: '#f4b084', color: '#ffffff' } },
            { name: "Accent2", style: { bg: '#ed7d31', color: '#ffffff' } },
            { name: "20% - Accent3", style: { bg: '#ededed', color: '#0f172a' } },
            { name: "40% - Accent3", style: { bg: '#dbdbdb', color: '#0f172a' } },
            { name: "60% - Accent3", style: { bg: '#c9c9c9', color: '#ffffff' } },
            { name: "Accent3", style: { bg: '#a5a5a5', color: '#ffffff' } },
        ]
    },
    {
        category: "Number Format",
        styles: [
            { name: "Comma", style: { format: 'comma' } },
            { name: "Comma [0]", style: { format: 'comma', decimalPlaces: 0 } },
            { name: "Currency", style: { format: 'currency' } },
            { name: "Currency [0]", style: { format: 'currency', decimalPlaces: 0 } },
            { name: "Percent", style: { format: 'percent' } }
        ]
    }
];

const formatCssBorder = (b?: { style: string; color?: string }) => {
    if (!b) return undefined;
    const width = b.style === 'thick' ? '2px' : b.style === 'medium' ? '2px' : b.style === 'double' ? '3px' : '1px';
    const cssStyle = b.style === 'double' ? 'double' : b.style === 'dashed' ? 'dashed' : 'solid';
    return `${width} ${cssStyle} ${b.color || '#0f172a'}`;
};

const StylePreviewBox: React.FC<{ preset: StylePreset; onClick: () => void }> = ({ preset, onClick }) => {
    const s = preset.style;

    const style: React.CSSProperties = {
        backgroundColor: s.bg || '#ffffff',
        color: s.color || '#0f172a',
        fontWeight: s.bold ? '600' : '400',
        fontStyle: s.italic ? 'italic' : 'normal',
        textDecoration: s.underline ? 'underline' : 'none',
        borderTop: formatCssBorder(s.borders?.top) || '1px solid #e2e8f0',
        borderBottom: formatCssBorder(s.borders?.bottom) || '1px solid #e2e8f0',
        borderLeft: formatCssBorder(s.borders?.left) || '1px solid #e2e8f0',
        borderRight: formatCssBorder(s.borders?.right) || '1px solid #e2e8f0',
        fontSize: s.fontSize ? `${Math.max(11, s.fontSize * 0.85)}px` : '12px',
        fontFamily: '"DM Sans", "Plus Jakarta Sans", sans-serif',
    };

    return (
        <Tooltip content={preset.name} side="top" delayDuration={300}>
            <button 
                type="button"
                className="group w-full relative outline-none focus:outline-none"
                onClick={onClick}
            >
                <div 
                    className="w-full h-10 flex items-center justify-center overflow-hidden transition-all duration-200 rounded-md group-hover:scale-[1.03] group-hover:shadow-md group-hover:z-10 relative bg-white"
                    style={style}
                >
                    <span className="truncate px-2 w-full text-center leading-none select-none">{preset.name}</span>
                </div>
                <div className="absolute inset-0 border-2 border-blue-600/0 group-hover:border-blue-600 rounded-md pointer-events-none transition-colors -m-[1px]" />
            </button>
        </Tooltip>
    );
};

const CellStylesGallery: React.FC<CellStylesGalleryProps> = ({ onSelect, onMerge }) => {
    return (
        <div className="flex flex-col p-3 md:p-4 bg-white gap-5">
            {PRESETS.map((cat) => (
                <div key={cat.category} className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">{cat.category}</span>
                        <div className="h-[1px] flex-1 bg-slate-100"></div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {cat.styles.map((preset) => (
                            <StylePreviewBox 
                                key={preset.name} 
                                preset={preset} 
                                onClick={() => onSelect(preset)} 
                            />
                        ))}
                    </div>
                </div>
            ))}
            
            <div className="border-t border-slate-100 pt-3 flex flex-col gap-2 pb-1">
                <button 
                    type="button"
                    onClick={onMerge}
                    className="group relative w-full flex items-center justify-between p-2.5 rounded-xl border border-slate-100 bg-white hover:border-blue-200 hover:shadow-md hover:shadow-blue-900/5 transition-all duration-200"
                >
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 group-hover:bg-blue-600 group-hover:text-white group-hover:border-blue-600 transition-all duration-200 shadow-sm">
                            <Layers size={18} strokeWidth={2.2} />
                        </div>
                        <div className="flex flex-col items-start">
                            <span className="text-[13px] font-bold text-slate-700 group-hover:text-blue-950 transition-colors">Merge Styles</span>
                            <span className="text-[10px] font-medium text-slate-400 group-hover:text-blue-600/80 transition-colors">Copy named styles from workbook</span>
                        </div>
                    </div>
                    <ChevronRight size={16} className="text-slate-300 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" />
                </button>
            </div>
        </div>
    );
};

export default CellStylesGallery;
