
import React, { useState, useEffect } from 'react';
import { ChevronDown, Check, Hash, Coins, Calendar, Clock, Percent, FlaskConical, Type, Settings2, CalendarRange, Calculator } from 'lucide-react';
import { CellStyle } from '../../../types';
import ModernSelect from './ModernSelect';
import { formatCellValue } from '../../../utils';

interface NumberTabProps {
    style: CellStyle;
    onChange: (key: keyof CellStyle, val: any) => void;
    isMobile: boolean;
}

const NumberTab: React.FC<NumberTabProps> = ({ style, onChange, isMobile }) => {
    // Determine category from style
    const getCategory = () => {
        const f = style.format || 'general';
        if (f === 'shortDate' || f === 'longDate') return 'Date';
        if (f === 'comma') return 'Number';
        const map: Record<string, string> = {
            general: 'General', number: 'Number', currency: 'Currency', accounting: 'Accounting',
            time: 'Time', percent: 'Percentage', fraction: 'Fraction', scientific: 'Scientific',
            text: 'Text', custom: 'Custom'
        };
        return map[f] || 'Custom';
    };

    const [category, setCategory] = useState(getCategory());
    
    // Constants for categories with colorful icons
    const CATEGORY_OPTIONS = [
        { value: 'General', label: 'General', icon: <Hash size={14} className="text-cyan-500" /> },
        { value: 'Number', label: 'Number', icon: <div className="font-mono text-[10px] font-bold text-blue-500 bg-blue-50 w-5 h-5 flex items-center justify-center rounded">123</div> },
        { value: 'Currency', label: 'Currency', icon: <div className="font-mono text-[10px] font-bold text-emerald-600 bg-emerald-50 w-5 h-5 flex items-center justify-center rounded">$</div> },
        { value: 'Accounting', label: 'Accounting', icon: <Coins size={14} className="text-amber-500" /> },
        { value: 'Date', label: 'Date', icon: <Calendar size={14} className="text-rose-500" /> },
        { value: 'Time', label: 'Time', icon: <Clock size={14} className="text-orange-500" /> },
        { value: 'Percentage', label: 'Percentage', icon: <Percent size={14} className="text-violet-500" /> },
        { value: 'Fraction', label: 'Fraction', icon: <div className="font-mono text-[10px] font-bold text-indigo-500 bg-indigo-50 w-5 h-5 flex items-center justify-center rounded">½</div> },
        { value: 'Scientific', label: 'Scientific', icon: <FlaskConical size={14} className="text-pink-500" /> },
        { value: 'Text', label: 'Text', icon: <Type size={14} className="text-slate-500" /> },
        { value: 'Custom', label: 'Custom', icon: <Settings2 size={14} className="text-teal-500" /> }
    ];

    // Helper to find current category icon
    const getCurrentCategoryIcon = () => CATEGORY_OPTIONS.find(c => c.value === category)?.icon;

    // Update local state if external style changes
    useEffect(() => {
        const newCat = getCategory();
        if (newCat !== category && newCat !== 'Custom') { // Prevent loop if custom
             setCategory(newCat);
        }
    }, [style.format]);

    const handleCategorySelect = (newCat: string) => {
        setCategory(newCat);
        // Set defaults
        switch(newCat) {
            case 'General': onChange('format', 'general'); break;
            case 'Number': onChange('format', 'number'); break;
            case 'Currency': onChange('format', 'currency'); onChange('currencySymbol', 'USD'); break;
            case 'Accounting': onChange('format', 'accounting'); onChange('currencySymbol', 'USD'); break;
            case 'Date': onChange('format', 'shortDate'); break;
            case 'Time': onChange('format', 'time'); break;
            case 'Percentage': onChange('format', 'percent'); break;
            case 'Fraction': onChange('format', 'fraction'); break;
            case 'Scientific': onChange('format', 'scientific'); break;
            case 'Text': onChange('format', 'text'); break;
            default: onChange('format', 'custom'); break;
        }
    };

    const renderOptionWithIcon = (option: any) => (
        <div className="flex items-center gap-3">
            <div className="w-6 flex justify-center items-center">{option.icon}</div>
            <span>{option.label}</span>
        </div>
    );

    // Format options for Date/Time specific lists
    const DATE_OPTIONS = [
        { label: '3/14/2012', value: 'shortDate', icon: <Calendar size={14} className="text-rose-400" /> },
        { label: 'Wednesday, March 14, 2012', value: 'longDate', icon: <CalendarRange size={14} className="text-rose-600" /> },
        { label: '3/14', value: 'shortDate', icon: <Calendar size={14} className="text-rose-300" /> },
        { label: '3/14/12 1:30 PM', value: 'custom', icon: <Clock size={14} className="text-orange-400" /> },
        { label: '13:30', value: 'time', icon: <Clock size={14} className="text-orange-500" /> },
        { label: '1:30:55 PM', value: 'time', icon: <Clock size={14} className="text-orange-600" /> },
    ];

    const getSampleValue = () => {
        if (style.format === 'percent') return '0.1234';
        if (['shortDate', 'longDate', 'time'].includes(style.format || '')) return '45380.567'; // ~ mid 2024
        return '1234.5678';
    };

    const formattedSample = formatCellValue(getSampleValue(), style);

    const renderRightPane = () => {
        switch (category) {
            case 'General':
                return (
                    <div className="bg-slate-50 p-6 rounded-xl border border-slate-100 flex flex-col gap-2">
                        <span className="text-[13px] text-slate-700 leading-relaxed">
                            General format cells have no specific number format.
                        </span>
                    </div>
                );
            case 'Number':
                return (
                    <div className="flex flex-col gap-5">
                        <div className="flex items-center justify-between md:justify-start md:gap-8">
                            <span className="text-[13px] text-slate-600">Decimal places:</span>
                            <div className="flex items-center w-24 bg-slate-50 border border-slate-200 rounded-lg overflow-hidden">
                                <input 
                                    type="number" 
                                    value={style.decimalPlaces ?? 2} 
                                    onChange={(e) => onChange('decimalPlaces', Math.max(0, parseInt(e.target.value) || 0))}
                                    className="w-full h-8 px-3 text-[13px] bg-transparent outline-none text-slate-800 font-mono"
                                />
                                <div className="flex flex-col border-l border-slate-200">
                                    <button type="button" aria-label="Increase decimal places" onClick={() => onChange('decimalPlaces', (style.decimalPlaces ?? 2) + 1)} className="h-4 w-6 flex items-center justify-center hover:bg-slate-200 text-slate-500">
                                        <ChevronDown size={10} className="rotate-180" />
                                    </button>
                                    <button type="button" aria-label="Decrease decimal places" onClick={() => onChange('decimalPlaces', Math.max(0, (style.decimalPlaces ?? 2) - 1))} className="h-4 w-6 flex items-center justify-center hover:bg-slate-200 text-slate-500">
                                        <ChevronDown size={10} />
                                    </button>
                                </div>
                            </div>
                        </div>
                        
                        <label className="flex items-center gap-3 cursor-pointer select-none">
                            <div className="relative flex items-center">
                                <input
                                    type="checkbox"
                                    checked={style.format === 'comma'}
                                    onChange={(e) => onChange('format', e.target.checked ? 'comma' : 'number')}
                                    className="peer w-4 h-4 appearance-none rounded border border-slate-300 bg-white checked:bg-primary-600 checked:border-primary-600 focus:ring-2 focus:ring-primary-100 transition-all"
                                />
                                <Check size={10} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 peer-checked:opacity-100 pointer-events-none" strokeWidth={4} />
                            </div>
                            <span className="text-[13px] text-slate-700">Use 1000 Separator (,)</span>
                        </label>

                        <div className="flex flex-col gap-2">
                            <span className="text-[13px] text-slate-600">Negative numbers:</span>
                            <ModernSelect
                                value="default"
                                onChange={() => {}}
                                options={[
                                    { value: 'default', label: '-1,234.10' },
                                    { value: 'red', label: <span className="text-red-600 font-medium">1,234.10</span> },
                                    { value: 'parens', label: '(-1,234.10)' },
                                    { value: 'redParens', label: <span className="text-red-600 font-medium">(-1,234.10)</span> },
                                ]}
                            />
                        </div>
                    </div>
                );
            case 'Currency':
            case 'Accounting':
                return (
                    <div className="flex flex-col gap-5">
                        <div className="flex items-center justify-between md:justify-start md:gap-8">
                            <span className="text-[13px] text-slate-600 w-24">Decimal places:</span>
                            <div className="flex items-center w-20 bg-slate-50 border border-slate-200 rounded-lg overflow-hidden">
                                <input 
                                    type="number" 
                                    value={style.decimalPlaces ?? 2} 
                                    onChange={(e) => onChange('decimalPlaces', Math.max(0, parseInt(e.target.value) || 0))}
                                    className="w-full h-8 px-2 text-[13px] bg-transparent outline-none text-slate-800 font-mono"
                                />
                            </div>
                        </div>
                        
                        <div className="flex items-center justify-between md:justify-start md:gap-8">
                            <span className="text-[13px] text-slate-600 w-24">Symbol:</span>
                            <div className="w-48">
                                <ModernSelect 
                                    value={style.currencySymbol || 'USD'}
                                    options={[
                                        { value: 'None', label: 'None' },
                                        { value: 'USD', label: <div className="flex items-center gap-2"><span className="text-green-600 font-bold">$</span> English (USA)</div> },
                                        { value: 'GBP', label: <div className="flex items-center gap-2"><span className="text-blue-600 font-bold">£</span> English (UK)</div> },
                                        { value: 'EUR', label: <div className="flex items-center gap-2"><span className="text-indigo-600 font-bold">€</span> Euro</div> },
                                        { value: 'CNY', label: <div className="flex items-center gap-2"><span className="text-red-600 font-bold">¥</span> Chinese (PRC)</div> },
                                        { value: 'JPY', label: <div className="flex items-center gap-2"><span className="text-red-600 font-bold">¥</span> Japanese</div> },
                                        { value: 'CHF', label: <div className="flex items-center gap-2"><span className="text-slate-600 font-bold">fr.</span> Swiss</div> },
                                    ]}
                                    onChange={(val) => onChange('currencySymbol', val === 'None' ? '' : val)}
                                />
                            </div>
                        </div>

                        {category === 'Currency' && (
                            <div className="flex flex-col gap-2 mt-2">
                                <span className="text-[13px] text-slate-600">Negative numbers:</span>
                                <ModernSelect
                                    value="default"
                                    onChange={() => {}}
                                    options={[
                                        { value: 'default', label: '-1,234.10' },
                                        { value: 'red', label: <span className="text-red-600 font-medium">1,234.10</span> },
                                        { value: 'parens', label: '(-1,234.10)' },
                                        { value: 'redParens', label: <span className="text-red-600 font-medium">(-1,234.10)</span> },
                                    ]}
                                />
                            </div>
                        )}
                    </div>
                );
            case 'Date':
            case 'Time':
                return (
                    <div className="flex flex-col gap-4">
                        <div className="flex flex-col gap-2">
                            <span className="text-[13px] text-slate-600">Type:</span>
                            <ModernSelect 
                                value={style.format || 'shortDate'}
                                onChange={(val) => onChange('format', val)}
                                options={DATE_OPTIONS}
                                renderOption={renderOptionWithIcon}
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <span className="text-[13px] text-slate-600">Locale (location):</span>
                            <ModernSelect 
                                value="en-US" 
                                options={[{value: 'en-US', label: 'English (United States)'}, {value: 'en-UK', label: 'English (United Kingdom)'}]} 
                                onChange={() => {}} 
                            />
                        </div>
                    </div>
                );
            default:
                return (
                    <div className="bg-slate-50 p-6 rounded-xl border border-slate-100 flex flex-col gap-2">
                        <span className="text-[13px] text-slate-700 leading-relaxed">
                            No additional settings for this format.
                        </span>
                    </div>
                );
        }
    }

    return (
        <div className={`flex h-full ${isMobile ? "flex-col gap-4" : "gap-6"}`}>
            {/* Category List - Converted to Dropdown */}
            <div className={`flex flex-col gap-2 ${isMobile ? "w-full" : "w-[160px]"}`}>
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-1">Category</span>
                <ModernSelect
                    value={category}
                    onChange={handleCategorySelect}
                    options={CATEGORY_OPTIONS}
                    renderOption={renderOptionWithIcon}
                />
            </div>

            {/* Content Pane */}
            <div className="flex-1 flex flex-col gap-6 overflow-y-auto pr-1 pb-4">
                {/* Sample Preview */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 shadow-inner relative overflow-hidden flex flex-col items-center justify-center min-h-[100px]">
                    <div className="absolute left-3 top-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Sample</div>
                    <div className="text-[24px] font-mono text-slate-800 font-medium tracking-tight">
                        {formattedSample}
                    </div>
                </div>

                {/* Dynamic Settings */}
                <div className="flex-1">
                    {renderRightPane()}
                </div>
            </div>
        </div>
    );
};

export default NumberTab;
