import React from 'react';
import { TableProperties } from 'lucide-react';
import { RibbonButton } from '../../shared';

const RecommendedPivots: React.FC<{ onOpenPivotBuilder?: () => void }> = ({ onOpenPivotBuilder }) => (
    <RibbonButton variant="large" icon={<TableProperties size={20} className="text-blue-600" />} label="Quick" subLabel="Summaries" onClick={onOpenPivotBuilder} />
);

export default RecommendedPivots;
