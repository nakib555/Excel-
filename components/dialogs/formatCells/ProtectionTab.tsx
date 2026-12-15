import React from 'react';
import { Lock, EyeOff, Shield, ShieldCheck, FileKey } from 'lucide-react';
import { CellStyle } from '../../../types';
import { cn } from '../../../utils';
import GroupBox from './GroupBox';

interface ProtectionTabProps {
  style: CellStyle;
  onChange: (key: keyof CellStyle, val: any) => void;
  isMobile: boolean;
  selectionRef?: string;
  isSheetProtected?: boolean;
  onToggleSheetProtection?: () => void;
  isWorkbookProtected?: boolean;
  onToggleWorkbookProtection?: () => void;
}

const ProtectionTab: React.FC<ProtectionTabProps> = ({
  style,
  onChange,
  isMobile,
  selectionRef = 'A1',
  isSheetProtected = false,
  onToggleSheetProtection,
  isWorkbookProtected = false,
  onToggleWorkbookProtection,
}) => {
  const protection = style.protection || {};
  const isLocked = protection.locked !== false;
  const isHidden = Boolean(protection.hidden);

  const handleProtectionChange = (key: 'locked' | 'hidden', checked: boolean) => {
    onChange('protection', {
      locked: key === 'locked' ? checked : isLocked,
      hidden: key === 'hidden' ? checked : isHidden,
    });
  };

  return (
    <div className={cn('grid h-full gap-4 min-h-0', isMobile ? 'grid-cols-1' : 'grid-cols-2')}>
      <GroupBox label="Cell Protection" rightSlot={<span className="text-[11px] font-mono text-slate-500">{selectionRef}</span>}>
        <div className="flex flex-col gap-3.5 h-full">
          <p className="text-[12px] text-slate-600 leading-relaxed">
            Locking cells or hiding formulas takes effect whenever the active worksheet is protected.
          </p>

          <label className="flex items-start gap-3 p-3 rounded-lg bg-slate-50/70 border border-slate-200 cursor-pointer hover:bg-white transition-colors">
            <span
              className={cn(
                'w-4 h-4 rounded border flex items-center justify-center mt-0.5 flex-shrink-0 transition-colors',
                isLocked ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-300'
              )}
            >
              {isLocked && <Lock size={10} strokeWidth={2.5} />}
              <input
                type="checkbox"
                className="sr-only"
                checked={isLocked}
                onChange={(e) => handleProtectionChange('locked', e.target.checked)}
              />
            </span>
            <span className="flex flex-col">
              <span className="text-[12.5px] font-semibold text-slate-800">Locked</span>
              <span className="text-[11.5px] text-slate-500">
                Prevent editing, formatting, or clearing contents when protected
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 p-3 rounded-lg bg-slate-50/70 border border-slate-200 cursor-pointer hover:bg-white transition-colors">
            <span
              className={cn(
                'w-4 h-4 rounded border flex items-center justify-center mt-0.5 flex-shrink-0 transition-colors',
                isHidden ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-300'
              )}
            >
              {isHidden && <EyeOff size={10} strokeWidth={2.5} />}
              <input
                type="checkbox"
                className="sr-only"
                checked={isHidden}
                onChange={(e) => handleProtectionChange('hidden', e.target.checked)}
              />
            </span>
            <span className="flex flex-col">
              <span className="text-[12.5px] font-semibold text-slate-800">Hidden</span>
              <span className="text-[11.5px] text-slate-500">
                Hide underlying formulas from the formula bar and Formula Auditing
              </span>
            </span>
          </label>

          <div
            className={cn(
              'mt-auto p-3 rounded-lg border text-[11.5px] leading-snug flex items-start gap-2',
              isSheetProtected
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            )}
          >
            {isSheetProtected ? (
              <ShieldCheck size={15} className="text-emerald-600 flex-shrink-0 mt-0.5" />
            ) : (
              <Shield size={15} className="text-amber-600 flex-shrink-0 mt-0.5" />
            )}
            <span>
              {isSheetProtected
                ? isLocked
                  ? `${selectionRef} is currently locked and read-only on this protected sheet.`
                  : `${selectionRef} is unlocked and remains editable on this protected sheet.`
                : 'Worksheet protection is off. Turn on Protect Sheet to enforce Locked and Hidden settings.'}
            </span>
          </div>
        </div>
      </GroupBox>

      <GroupBox label="Sheet & Workbook">
        <div className="flex flex-col gap-3.5 h-full">
          <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-white border border-slate-200">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0',
                  isSheetProtected ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
                )}
              >
                <Shield size={16} />
              </div>
              <div className="flex flex-col">
                <span className="text-[12.5px] font-semibold text-slate-800">Protect Sheet</span>
                <span className="text-[11px] text-slate-500">Enforce Locked & Hidden cell rules</span>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isSheetProtected}
              aria-label="Protect Sheet"
              onClick={() => onToggleSheetProtection?.()}
              className={cn(
                'relative w-10 h-5 rounded-full transition-colors duration-150 flex-shrink-0',
                isSheetProtected ? 'bg-emerald-600' : 'bg-slate-300'
              )}
            >
              <span
                className={cn(
                  'absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-150',
                  isSheetProtected ? 'translate-x-5' : 'translate-x-0'
                )}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-white border border-slate-200">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0',
                  isWorkbookProtected ? 'bg-blue-50 text-blue-600' : 'bg-slate-100 text-slate-500'
                )}
              >
                <FileKey size={16} />
              </div>
              <div className="flex flex-col">
                <span className="text-[12.5px] font-semibold text-slate-800">Protect Workbook</span>
                <span className="text-[11px] text-slate-500">
                  Lock sheet tabs from add, rename, move, or delete
                </span>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isWorkbookProtected}
              aria-label="Protect Workbook"
              onClick={() => onToggleWorkbookProtection?.()}
              className={cn(
                'relative w-10 h-5 rounded-full transition-colors duration-150 flex-shrink-0',
                isWorkbookProtected ? 'bg-blue-600' : 'bg-slate-300'
              )}
            >
              <span
                className={cn(
                  'absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-150',
                  isWorkbookProtected ? 'translate-x-5' : 'translate-x-0'
                )}
              />
            </button>
          </div>

          <p className="text-[11.5px] text-slate-500 leading-relaxed mt-auto border-t border-slate-100 pt-3">
            Sheet and workbook protection toggles apply immediately and synchronize with the Review and Home ribbon controls.
          </p>
        </div>
      </GroupBox>
    </div>
  );
};

export default ProtectionTab;
