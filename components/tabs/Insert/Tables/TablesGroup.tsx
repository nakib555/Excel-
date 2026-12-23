

import React from 'react';
import { RibbonGroup, TabProps } from '../../shared';
import PivotTable from './PivotTable';
import RecommendedPivots from './RecommendedPivots';
import Table from './Table';
import Forms from '../Forms/Forms';

const TablesGroup: React.FC<TabProps> = ({ onInsertTable, onOpenPivotBuilder }) => {
  return (
    <RibbonGroup label="Tables">
        <PivotTable onOpenPivotBuilder={onOpenPivotBuilder} />
        <RecommendedPivots onOpenPivotBuilder={onOpenPivotBuilder} />
        <Table onInsertTable={onInsertTable} />
        <Forms />
    </RibbonGroup>
  );
};

export default TablesGroup;