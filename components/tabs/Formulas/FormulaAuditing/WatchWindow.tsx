import React from 'react';
import { Eye } from 'lucide-react';
import { RibbonButton } from '../../../shared';

interface WatchWindowProps {
  onClick?: () => void;
  active?: boolean;
}

const WatchWindow: React.FC<WatchWindowProps> = ({ onClick, active = false }) => (
  <RibbonButton
    variant="large"
    active={active}
    icon={<Eye size={20} className="text-teal-600" />}
    label="Watch"
    subLabel="Window"
    onClick={onClick || (() => {})}
  />
);

export default WatchWindow;