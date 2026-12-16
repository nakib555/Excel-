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
    <div className={cn('grid gap-4', isMobile ? 'grid-cols-1 h-auto pb-2' : 'grid-cols-2 h-full min-h-0')}>
      <GroupBox label="Cell Protection" rightSlot={<span className="text-[11px] font-mono text-[var(--lt-text-muted)]">{selectionRef}</span>}>
        <div className="flex flex-col gap-3.5 h-full">
          <p className="text-[12px] text-[var(--lt-text-secondary)] leading-relaxed">
            Locking cells or hiding formulas takes effect whenever the active worksheet is protected.
          </p>

          <label className="flex items-start gap-3 p-3 rounded-lg bg-[var(--lt-bg-subtle)] border border-[var(--lt-border)] cursor-pointer hover:bg-[var(--lt-bg-hover)] transition-colors">
            <span
              className={cn(
                'w-4 h-4 rounded border flex items-center justify-center mt-0.5 flex-shrink-0 transition-colors',
                isLocked ? 'bg-[var(--lt-accent)] border-[var(--lt-accent)] text-white' : 'bg-[var(--lt-bg-surface)] border-[var(--lt-border-strong)]'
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
              <span className="text-[12.5px] font-semibold text-[var(--lt-text-primary)]">Locked</span>
              <span className="text-[11.5px] text-[var(--lt-text-muted)]">
                Prevent editing, formatting, or clearing contents when protected
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 p-3 rounded-lg bg-[var(--lt-bg-subtle)] border border-[var(--lt-border)] cursor-pointer hover:bg-[var(--lt-bg-hover)] transition-colors">
            <span
              className={cn(
                'w-4 h-4 rounded border flex items-center justify-center mt-0.5 flex-shrink-0 transition-colors',
                isHidden ? 'bg-[var(--lt-accent)] border-[var(--lt-accent)] text-white' : 'bg-[var(--lt-bg-surface)] border-[var(--lt-border-strong)]'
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
              <span className="text-[12.5px] font-semibold text-[var(--lt-text-primary)]">Hidden</span>
              <span className="text-[11.5px] text-[var(--lt-text-muted)]">
                Hide underlying formulas from the formula bar and Formula Auditing
              </span>
            </span>
          </label>

          <div
            className={cn(
              'mt-auto p-3 rounded-lg border text-[11.5px] leading-snug flex items-start gap-2',
              isSheetProtected
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-500'
            )}
          >
            {isSheetProtected ? (
              <ShieldCheck size={15} className="text-emerald-500 flex-shrink-0 mt-0.5" />
            ) : (
              <Shield size={15} className="text-amber-500 flex-shrink-0 mt-0.5" />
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
          <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[var(--lt-bg-surface)] border border-[var(--lt-border)]">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0',
                  isSheetProtected ? 'bg-emerald-500/15 text-emerald-500' : 'bg-[var(--lt-bg-subtle)] text-[var(--lt-text-muted)]'
                )}
              >
                <Shield size={16} />
              </div>
              <div className="flex flex-col">
                <span className="text-[12.5px] font-semibold text-[var(--lt-text-primary)]">Protect Sheet</span>
                <span className="text-[11px] text-[var(--lt-text-muted)]">Enforce Locked & Hidden cell rules</span>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isSheetProtected}
              aria-label="Protect Sheet"
              onClick={() => onToggleSheetProtection?.()}
              className={cn(
                'relative w-10 h-5 rounded-full transition-colors duration-150 flex-shrink-0 cursor-pointer',
                isSheetProtected ? 'bg-emerald-600' : 'bg-[var(--lt-border-strong)]'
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

          <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[var(--lt-bg-surface)] border border-[var(--lt-border)]">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0',
                  isWorkbookProtected ? 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent)]' : 'bg-[var(--lt-bg-subtle)] text-[var(--lt-text-muted)]'
                )}
              >
                <FileKey size={16} />
              </div>
              <div className="flex flex-col">
                <span className="text-[12.5px] font-semibold text-[var(--lt-text-primary)]">Protect Workbook</span>
                <span className="text-[11px] text-[var(--lt-text-muted)]">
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
                'relative w-10 h-5 rounded-full transition-colors duration-150 flex-shrink-0 cursor-pointer',
                isWorkbookProtected ? 'bg-[var(--lt-accent)]' : 'bg-[var(--lt-border-strong)]'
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

          <p className="text-[11.5px] text-[var(--lt-text-muted)] leading-relaxed mt-auto border-t border-[var(--lt-border)] pt-3">
            Sheet and workbook protection toggles apply immediately and synchronize with the Review and Home ribbon controls.
          </p>
        </div>
      </GroupBox>
    </div>
  );
};

export default ProtectionTab;
