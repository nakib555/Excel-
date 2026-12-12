
import React, { useState, useEffect, useRef } from 'react';
import { X, ShieldCheck, AlertTriangle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ValidationRule, ValidationType, ValidationOperator } from '../../types';
import ModernSelect from './formatCells/ModernSelect';
import { cn, useOverlayLayer, useBackdropDismiss } from '../../utils';
import { Tooltip } from '../shared';

interface DataValidationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  initialRule: ValidationRule | null;
  onSave: (rule: ValidationRule | null) => void;
}

const VALIDATION_TYPES: { value: ValidationType; label: string }[] = [
    { value: 'list', label: 'List' },
    { value: 'whole', label: 'Whole number' },
    { value: 'decimal', label: 'Decimal' },
    { value: 'date', label: 'Date' },
    { value: 'time', label: 'Time' },
    { value: 'textLength', label: 'Text length' },
    { value: 'custom', label: 'Custom' },
];

const OPERATORS: { value: ValidationOperator; label: string }[] = [
    { value: 'between', label: 'between' },
    { value: 'notBetween', label: 'not between' },
    { value: 'equal', label: 'equal to' },
    { value: 'notEqual', label: 'not equal to' },
    { value: 'greaterThan', label: 'greater than' },
    { value: 'lessThan', label: 'less than' },
    { value: 'greaterThanOrEqual', label: 'greater than or equal to' },
    { value: 'lessThanOrEqual', label: 'less than or equal to' },
];

const DataValidationDialog: React.FC<DataValidationDialogProps> = ({ isOpen, onClose, initialRule, onSave }) => {
    const [activeTab, setActiveTab] = useState<'settings' | 'error'>('settings');
    const [type, setType] = useState<ValidationType>('list');
    const [operator, setOperator] = useState<ValidationOperator>('between');
    const [value1, setValue1] = useState('');
    const [value2, setValue2] = useState('');
    const [allowBlank, setAllowBlank] = useState(true);
    const [showError, setShowError] = useState(true);
    const [errorTitle, setErrorTitle] = useState('Invalid Data');
    const [errorMessage, setErrorMessage] = useState('The value you entered is not valid.');
    const [formError, setFormError] = useState<string | null>(null);
    const dialogRef = useRef<HTMLDivElement>(null);
    const wasOpenRef = useRef(false);

    useEffect(() => {
        if (isOpen && !wasOpenRef.current) {
            if (initialRule) {
                setType(initialRule.type);
                setOperator(initialRule.operator || 'between');
                setValue1(initialRule.value1 || '');
                setValue2(initialRule.value2 || '');
                setAllowBlank(initialRule.allowBlank !== false);
                setShowError(initialRule.showErrorMessage !== false);
                setErrorTitle(initialRule.errorTitle || 'Invalid Data');
                setErrorMessage(initialRule.errorMessage || 'The value you entered is not valid.');
            } else {
                setType('list');
                setOperator('between');
                setValue1('');
                setValue2('');
                setAllowBlank(true);
                setShowError(true);
                setErrorTitle('Invalid Data');
                setErrorMessage('The value you entered is not valid.');
            }
            setActiveTab('settings');
            setFormError(null);
        }
        wasOpenRef.current = isOpen;
    }, [isOpen, initialRule]);

    useOverlayLayer({
        isOpen,
        onClose,
        trapFocus: true,
        restoreFocus: true,
        containerRef: dialogRef,
    });

    const backdropHandlers = useBackdropDismiss(onClose, isOpen);

    const showOperator = type !== 'list' && type !== 'custom';
    const showValue2 = showOperator && (operator === 'between' || operator === 'notBetween');

    const handleSave = () => {
        const v1 = value1.trim();
        const v2 = value2.trim();

        if (type === 'list') {
            const items = v1.split(',').map(s => s.trim()).filter(Boolean);
            if (items.length === 0) {
                setActiveTab('settings');
                setFormError('Enter at least one comma-separated list option.');
                return;
            }
        } else if (type === 'custom') {
            if (!v1) {
                setActiveTab('settings');
                setFormError('Enter a validation formula.');
                return;
            }
        } else {
            if (!v1) {
                setActiveTab('settings');
                setFormError('Enter a validation value.');
                return;
            }
            if (type === 'whole' || type === 'decimal' || type === 'textLength') {
                const n1 = Number(v1);
                if (Number.isNaN(n1)) {
                    setActiveTab('settings');
                    setFormError('Enter a valid numeric value.');
                    return;
                }
                if (type === 'whole' && !Number.isInteger(n1)) {
                    setActiveTab('settings');
                    setFormError('Whole number minimum/value must be an integer.');
                    return;
                }
                if (type === 'textLength' && n1 < 0) {
                    setActiveTab('settings');
                    setFormError('Text length cannot be negative.');
                    return;
                }
                if (showValue2) {
                    if (!v2 || Number.isNaN(Number(v2))) {
                        setActiveTab('settings');
                        setFormError('Enter a valid numeric maximum.');
                        return;
                    }
                    const n2 = Number(v2);
                    if (type === 'whole' && !Number.isInteger(n2)) {
                        setActiveTab('settings');
                        setFormError('Whole number maximum must be an integer.');
                        return;
                    }
                    if (n1 > n2) {
                        setActiveTab('settings');
                        setFormError('Minimum must be less than or equal to Maximum.');
                        return;
                    }
                }
            } else if (showValue2 && !v2) {
                setActiveTab('settings');
                setFormError('Enter a Maximum value.');
                return;
            }
        }

        setFormError(null);
        const rule: ValidationRule = {
            type,
            operator: type === 'list' || type === 'custom' ? undefined : operator,
            value1: v1,
            value2: showValue2 ? v2 : undefined,
            allowBlank,
            showErrorMessage: showError,
            errorTitle: errorTitle.trim() || 'Invalid Data',
            errorMessage: errorMessage.trim() || 'The value you entered is not valid.'
        };
        onSave(rule);
        onClose();
    };

    const handleClear = () => {
        setFormError(null);
        onSave(null);
        onClose();
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    onMouseDown={backdropHandlers.onMouseDown}
                    onClick={backdropHandlers.onClick}
                    className="fixed inset-0 z-[2002] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
                >
                    <motion.div 
                        ref={dialogRef}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Data Validation"
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white w-full max-w-[420px] shadow-2xl rounded-2xl flex flex-col overflow-hidden ring-1 ring-black/5"
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-white">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
                                    <ShieldCheck size={16} strokeWidth={2.5} />
                                </div>
                                <span className="text-[15px] font-bold text-slate-800 tracking-tight">Data Validation</span>
                            </div>
                            <Tooltip content="Close">
                                <button type="button" aria-label="Close" onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
                                    <X size={16} />
                                </button>
                            </Tooltip>
                        </div>

                        {/* Tabs */}
                        <div className="flex px-5 pt-4 gap-4 border-b border-slate-100">
                            <button 
                                type="button"
                                onClick={() => setActiveTab('settings')}
                                className={cn(
                                    "pb-3 text-sm font-semibold transition-all relative",
                                    activeTab === 'settings' ? "text-blue-700" : "text-slate-500 hover:text-slate-700"
                                )}
                            >
                                Settings
                                {activeTab === 'settings' && <motion.div layoutId="dv-tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 rounded-full" />}
                            </button>
                            <button 
                                type="button"
                                onClick={() => setActiveTab('error')}
                                className={cn(
                                    "pb-3 text-sm font-semibold transition-all relative",
                                    activeTab === 'error' ? "text-blue-700" : "text-slate-500 hover:text-slate-700"
                                )}
                            >
                                Error Alert
                                {activeTab === 'error' && <motion.div layoutId="dv-tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 rounded-full" />}
                            </button>
                        </div>

                        {/* Content */}
                        <div className="p-6 h-[320px] overflow-y-auto">
                            {formError && (
                                <div role="alert" className="mb-4 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                                    {formError}
                                </div>
                            )}

                            {activeTab === 'settings' ? (
                                <div className="flex flex-col gap-5">
                                    <div className="flex flex-col gap-2">
                                        <label className="text-[12px] font-bold text-slate-500 uppercase tracking-wider">Allow</label>
                                        <ModernSelect 
                                            value={type} 
                                            onChange={(val) => {
                                                setType(val);
                                                setFormError(null);
                                            }} 
                                            options={VALIDATION_TYPES} 
                                        />
                                    </div>

                                    {showOperator && (
                                        <div className="flex flex-col gap-2">
                                            <label className="text-[12px] font-bold text-slate-500 uppercase tracking-wider">Data</label>
                                            <ModernSelect 
                                                value={operator} 
                                                onChange={(val) => {
                                                    setOperator(val);
                                                    setFormError(null);
                                                }} 
                                                options={OPERATORS} 
                                            />
                                        </div>
                                    )}

                                    <div className="flex flex-col gap-2">
                                        <label className="text-[12px] font-bold text-slate-500 uppercase tracking-wider">
                                            {type === 'list' ? 'Source (comma-separated)' : 
                                             type === 'custom' ? 'Formula' : 
                                             (operator === 'between' || operator === 'notBetween' ? 'Minimum' : 'Value')}
                                        </label>
                                        <input 
                                            type="text" 
                                            value={value1}
                                            onChange={(e) => {
                                                setValue1(e.target.value);
                                                if (formError) setFormError(null);
                                            }}
                                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition-all text-slate-800"
                                            placeholder={type === 'list' ? 'Yes,No,Maybe' : ''}
                                        />
                                    </div>

                                    {showValue2 && (
                                        <div className="flex flex-col gap-2">
                                            <label className="text-[12px] font-bold text-slate-500 uppercase tracking-wider">Maximum</label>
                                            <input 
                                                type="text" 
                                                value={value2}
                                                onChange={(e) => {
                                                    setValue2(e.target.value);
                                                    if (formError) setFormError(null);
                                                }}
                                                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition-all text-slate-800"
                                            />
                                        </div>
                                    )}

                                    <div className="pt-2">
                                        <label className="flex items-center gap-3 cursor-pointer select-none">
                                            <input 
                                                type="checkbox" 
                                                checked={allowBlank} 
                                                onChange={(e) => setAllowBlank(e.target.checked)}
                                                className="w-4 h-4 rounded border-slate-300 accent-blue-600 focus:ring-blue-600"
                                            />
                                            <span className="text-sm text-slate-700">Ignore blank</span>
                                        </label>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex flex-col gap-5">
                                    <label className="flex items-center gap-3 cursor-pointer select-none border-b border-slate-100 pb-4">
                                        <input 
                                            type="checkbox" 
                                            checked={showError} 
                                            onChange={(e) => setShowError(e.target.checked)}
                                            className="w-4 h-4 rounded border-slate-300 accent-blue-600 focus:ring-blue-600"
                                        />
                                        <span className="text-sm text-slate-700 font-medium">Show error alert after invalid data is entered</span>
                                    </label>

                                    <div className={cn("flex flex-col gap-5 transition-opacity", !showError && "opacity-50 pointer-events-none")}>
                                        <div className="flex items-start gap-4">
                                            <div className="mt-1">
                                                <AlertTriangle size={32} className="text-amber-500" />
                                            </div>
                                            <div className="flex-1 flex flex-col gap-4">
                                                <div className="flex flex-col gap-2">
                                                    <label className="text-[12px] font-bold text-slate-500 uppercase tracking-wider">Title</label>
                                                    <input 
                                                        type="text" 
                                                        value={errorTitle}
                                                        onChange={(e) => setErrorTitle(e.target.value)}
                                                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10 transition-all text-slate-800"
                                                    />
                                                </div>
                                                <div className="flex flex-col gap-2">
                                                    <label className="text-[12px] font-bold text-slate-500 uppercase tracking-wider">Error Message</label>
                                                    <textarea 
                                                        value={errorMessage}
                                                        onChange={(e) => setErrorMessage(e.target.value)}
                                                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10 transition-all text-slate-800 resize-none h-20"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Footer */}
                        <div className="flex items-center justify-between px-5 py-4 bg-slate-50 border-t border-slate-100">
                            <button 
                                type="button"
                                onClick={handleClear}
                                className="px-4 py-2 rounded-xl text-[13px] font-semibold text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                            >
                                Clear All
                            </button>
                            <div className="flex gap-3">
                                <button 
                                    type="button"
                                    onClick={onClose}
                                    className="px-4 py-2 rounded-xl text-[13px] font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-200/50 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button 
                                    type="button"
                                    onClick={handleSave}
                                    className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-bold rounded-xl shadow-sm active:scale-95 transition-all"
                                >
                                    Save
                                </button>
                            </div>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default DataValidationDialog;
