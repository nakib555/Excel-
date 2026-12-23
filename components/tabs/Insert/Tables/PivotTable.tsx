import React from 'react';
import { Table2 } from 'lucide-react';
import { RibbonButton } from '../../shared';

const PivotTable: React.FC<{ onOpenPivotBuilder?: () => void }> = ({ onOpenPivotBuilder }) => (
    <RibbonButton variant="large" icon={<Table2 size={20} className="text-emerald-600" />} label="Cross-Tab" subLabel="Pivot" onClick={onOpenPivotBuilder} />
);

export default PivotTable;
