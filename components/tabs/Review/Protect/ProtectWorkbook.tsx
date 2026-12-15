import React from 'react';
import { Lock, Unlock } from 'lucide-react';
import { RibbonButton } from '../../../shared';

interface ProtectWorkbookProps {
  onProtectWorkbook?: () => void;
  isWorkbookProtected?: boolean;
}

const ProtectWorkbook: React.FC<ProtectWorkbookProps> = ({ onProtectWorkbook, isWorkbookProtected }) => (
    <RibbonButton
      variant="large"
      icon={isWorkbookProtected ? <Lock size={20} className="text-amber-600" /> : <Unlock size={20} className="text-slate-600" />}
      label={isWorkbookProtected ? 'Unprotect' : 'Protect'}
      subLabel="Workbook"
      active={isWorkbookProtected}
      onClick={onProtectWorkbook}
      title={isWorkbookProtected ? 'Unprotect Workbook Structure' : 'Protect Workbook Structure'}
    />
);

export default ProtectWorkbook;