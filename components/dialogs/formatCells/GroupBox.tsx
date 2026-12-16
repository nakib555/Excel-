import React from 'react';
import { cn } from '../../../utils';

interface GroupBoxProps {
  label: string;
  children?: React.ReactNode;
  className?: string;
  rightSlot?: React.ReactNode;
}

const GroupBox: React.FC<GroupBoxProps> = ({ label, children, className, rightSlot }) => (
  <section className={cn('rounded-xl border border-[var(--lt-border)] bg-[var(--lt-bg-surface)] flex flex-col', className)}>
    <div className="px-3.5 py-2 border-b border-[var(--lt-border)] bg-[var(--lt-bg-subtle)] rounded-t-xl flex items-center justify-between gap-2 flex-shrink-0">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--lt-text-muted)]">
        {label}
      </h3>
      {rightSlot}
    </div>
    <div className="p-3.5 flex-1 flex flex-col min-h-0">
      {children}
    </div>
  </section>
);

export default GroupBox;
