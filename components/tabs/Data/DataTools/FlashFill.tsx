import React from 'react';
import { Zap } from 'lucide-react';
import { RibbonButton } from '../../../shared';

interface FlashFillProps {
  onClick?: () => void;
}

const FlashFill: React.FC<FlashFillProps> = ({ onClick }) => (
  <RibbonButton
    variant="small"
    icon={<Zap size={14} className="text-violet-500" />}
    label="Flash Fill"
    onClick={onClick || (() => {})}
  />
);

export default FlashFill;