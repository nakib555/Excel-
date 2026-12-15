import React from 'react';
import { Lock, Unlock } from 'lucide-react';
import { RibbonButton } from '../../../shared';

interface ProtectSheetProps {
  onProtectSheet?: () => void;
  isSheetProtected?: boolean;
}

const ProtectSheet: React.FC<ProtectSheetProps> = ({ onProtectSheet, isSheetProtected }) => (
    <RibbonButton
      variant="large"
      icon={isSheetProtected ? <Lock size={20} className="text-amber-600" /> : <Unlock size={20} className="text-slate-600" />}
      label={isSheetProtected ? 'Unprotect' : 'Protect'}
      subLabel="Sheet"
      active={isSheetProtected}
      onClick={onProtectSheet}
      title={isSheetProtected ? 'Unprotect Sheet' : 'Protect Sheet'}
    />
);

export default ProtectSheet;