import React, { useRef, useState } from 'react';
import ColorPickerPopover from './ColorPickerPopover';
import ColorsStudioModal, { StudioColorRole } from './ColorsStudioModal';

export interface ColorControlButtonProps {
  title: string;
  role?: StudioColorRole;
  currentColor?: string | null;
  referenceColor?: string | null;
  allowAutomatic?: boolean;
  automaticLabel?: string;
  onSelectColor: (color: string) => void;
  onResetAutomatic?: () => void;
  children: (args: {
    triggerRef: React.RefObject<HTMLButtonElement | null>;
    isPopoverOpen: boolean;
    togglePopover: (e?: React.MouseEvent | React.PointerEvent) => void;
    openStudio: () => void;
  }) => React.ReactNode;
}

export const ColorControlButton: React.FC<ColorControlButtonProps> = ({
  title,
  role = 'general',
  currentColor,
  referenceColor,
  allowAutomatic = true,
  automaticLabel = 'Automatic',
  onSelectColor,
  onResetAutomatic,
  children,
}) => {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [isStudioOpen, setIsStudioOpen] = useState(false);

  const togglePopover = (e?: React.MouseEvent | React.PointerEvent) => {
    e?.stopPropagation();
    setIsPopoverOpen((prev) => !prev);
  };

  const openStudio = () => {
    setIsPopoverOpen(false);
    setIsStudioOpen(true);
  };

  return (
    <>
      {children({
        triggerRef,
        isPopoverOpen,
        togglePopover,
        openStudio,
      })}

      <ColorPickerPopover
        isOpen={isPopoverOpen}
        onClose={() => setIsPopoverOpen(false)}
        anchorRef={triggerRef}
        title={title}
        role={role}
        currentColor={currentColor}
        referenceColor={referenceColor}
        allowAutomatic={allowAutomatic}
        automaticLabel={automaticLabel}
        onSelectColor={onSelectColor}
        onResetAutomatic={onResetAutomatic}
        onOpenStudio={openStudio}
      />

      <ColorsStudioModal
        isOpen={isStudioOpen}
        onClose={() => setIsStudioOpen(false)}
        title={title}
        role={role}
        initialColor={currentColor}
        referenceColor={referenceColor}
        allowAutomatic={allowAutomatic}
        automaticLabel={automaticLabel}
        onApply={onSelectColor}
        onResetAutomatic={onResetAutomatic}
      />
    </>
  );
};

export default ColorControlButton;
