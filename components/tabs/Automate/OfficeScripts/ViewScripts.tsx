import React from 'react';
import { List } from 'lucide-react';
import { RibbonButton } from '../../../shared';

const ViewScripts = () => (
    <RibbonButton variant="large" icon={<List size={20} className="text-slate-600" />} label="Saved" subLabel="Automations" disabled onClick={() => {}} />
);

export default ViewScripts;