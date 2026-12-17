import React from 'react';
import { ChevronDown, Type } from 'lucide-react';
import { TabProps } from '../../shared';
import { cn } from '../../../../utils';
import { Tooltip } from '../../../shared';
import ColorControlButton from '../../../color/ColorControlButton';

interface FontColorProps extends Pick<TabProps, 'currentStyle' | 'onToggleStyle'> {}

const FontColor: React.FC<FontColorProps> = ({ currentStyle, onToggleStyle }) => {
  const currentColor = currentStyle.color || undefined;

  return (
    <ColorControlButton
      title="Font Color"
      role="font"
      currentColor={currentColor}
      referenceColor={currentStyle.bg && currentStyle.bg !== 'transparent' ? currentStyle.bg : '#FFFFFF'}
      allowAutomatic
      automaticLabel="Automatic"
      onSelectColor={(c) => onToggleStyle('color', c)}
      onResetAutomatic={() => onToggleStyle('color', '')}
    >
      {({ triggerRef, isPopoverOpen, togglePopover }) => (
        <Tooltip content="Font Color">
          <button
            ref={triggerRef}
            type="button"
            onClick={togglePopover}
            aria-label="Font Color"
            aria-expanded={isPopoverOpen}
            className={cn(
              'h-7 px-1.5 inline-flex items-center gap-0.5 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0',
              isPopoverOpen
                ? 'bg-[var(--lt-accent-soft)] text-[var(--lt-accent-text)] ring-1 ring-[var(--lt-accent-border)]'
                : 'text-[var(--lt-text-secondary)] hover:bg-[var(--lt-bg-hover)] hover:text-[var(--lt-text-primary)]'
            )}
          >
            <div className="flex flex-col items-center justify-center">
              <Type size={14} style={{ color: currentColor || 'currentColor' }} />
              <div
                data-preserve-fill="true"
                data-swatch="true"
                className="h-[3px] w-4 mt-[1px] rounded-[1px]"
                style={{ backgroundColor: currentColor || '#DC2626' }}
              />
            </div>
            <ChevronDown size={10} className="opacity-65 ml-0.5" />
          </button>
        </Tooltip>
      )}
    </ColorControlButton>
  );
};

export default FontColor;
