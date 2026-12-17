import React from 'react';
import { ChevronDown, PaintBucket } from 'lucide-react';
import { TabProps } from '../../shared';
import { cn } from '../../../../utils';
import { Tooltip } from '../../../shared';
import ColorControlButton from '../../../color/ColorControlButton';

interface FillColorProps extends Pick<TabProps, 'currentStyle' | 'onToggleStyle'> {}

const FillColor: React.FC<FillColorProps> = ({ currentStyle, onToggleStyle }) => {
  const currentBg = currentStyle.bg && currentStyle.bg !== 'transparent' ? currentStyle.bg : undefined;

  return (
    <ColorControlButton
      title="Fill Color"
      role="fill"
      currentColor={currentBg}
      referenceColor={currentStyle.color || '#0F172A'}
      allowAutomatic
      automaticLabel="No Fill Color"
      onSelectColor={(c) => onToggleStyle('bg', c || 'transparent')}
      onResetAutomatic={() => onToggleStyle('bg', 'transparent')}
    >
      {({ triggerRef, isPopoverOpen, togglePopover }) => (
        <Tooltip content="Fill Color">
          <button
            ref={triggerRef}
            type="button"
            onClick={togglePopover}
            aria-label="Fill Color"
            aria-expanded={isPopoverOpen}
            className={cn(
              'h-7 px-1.5 inline-flex items-center gap-0.5 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0',
              isPopoverOpen
                ? 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)] ring-1 ring-[var(--lt-accent-border)]'
                : 'text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)] hover:text-[var(--lt-text-primary)]'
            )}
          >
            <div className="flex flex-col items-center justify-center">
              <PaintBucket size={14} className="text-amber-500" />
              <div
                data-preserve-fill="true"
                data-swatch="true"
                className="h-[3px] w-4 mt-[1px] rounded-[1px]"
                style={{
                  backgroundColor: currentBg || 'transparent',
                  border: !currentBg ? '1px solid var(--lt-border-strong)' : 'none',
                }}
              />
            </div>
            <ChevronDown size={10} className="opacity-65 ml-0.5" />
          </button>
        </Tooltip>
      )}
    </ColorControlButton>
  );
};

export default FillColor;
