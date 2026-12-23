
import { useState } from 'react';
import { ConditionalFormatRuleType, ValidationRule } from '../../types';

export const useDialogState = () => {
  const [showMobileResize, setShowMobileResize] = useState(false);
  const [showAI, setShowAI] = useState(false);
  const [showFormatCells, setShowFormatCells] = useState(false);
  const [showMergeStyles, setShowMergeStyles] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [createTableState, setCreateTableState] = useState<{ isOpen: boolean, preset: any | null, range: string }>({ isOpen: false, preset: null, range: '' });
  const [formatDialogTab, setFormatDialogTab] = useState('Number');
  const [findReplaceState, setFindReplaceState] = useState<{ open: boolean, mode: 'find' | 'replace' | 'goto' }>({ open: false, mode: 'find' });
  const [dataValidationState, setDataValidationState] = useState<{ isOpen: boolean, rule: ValidationRule | null, cellId: string | null }>({ isOpen: false, rule: null, cellId: null });
  const [commentDialogState, setCommentDialogState] = useState<{ isOpen: boolean, cellId: string | null, initialText: string }>({ isOpen: false, cellId: null, initialText: '' });
  const [showNameManager, setShowNameManager] = useState(false);
  const [nameManagerCreateMode, setNameManagerCreateMode] = useState(false);
  const [showEvaluateFormula, setShowEvaluateFormula] = useState(false);
  const [showGoalSeek, setShowGoalSeek] = useState(false);
  const [showScenarios, setShowScenarios] = useState(false);
  const [showWatchWindow, setShowWatchWindow] = useState(false);
  const [cfDialogState, setCfDialogState] = useState<{
    open: boolean;
    mode: 'manage' | 'new';
    initialRuleType?: ConditionalFormatRuleType;
  }>({ open: false, mode: 'manage' });
  const [showPivotBuilder, setShowPivotBuilder] = useState(false);
  const [showSubtotalDialog, setShowSubtotalDialog] = useState(false);
  const [showTextToColumns, setShowTextToColumns] = useState(false);

  const handleOpenFormatDialog = (tab?: string) => { 
      setFormatDialogTab(tab || 'Number'); 
      setShowFormatCells(true); 
  };

  return {
    showMobileResize, setShowMobileResize,
    showAI, setShowAI,
    showFormatCells, setShowFormatCells,
    showMergeStyles, setShowMergeStyles,
    showHistory, setShowHistory,
    createTableState, setCreateTableState,
    formatDialogTab, setFormatDialogTab,
    findReplaceState, setFindReplaceState,
    dataValidationState, setDataValidationState,
    commentDialogState, setCommentDialogState,
    showNameManager, setShowNameManager,
    nameManagerCreateMode, setNameManagerCreateMode,
    showEvaluateFormula, setShowEvaluateFormula,
    showGoalSeek, setShowGoalSeek,
    showScenarios, setShowScenarios,
    showWatchWindow, setShowWatchWindow,
    cfDialogState, setCfDialogState,
    showPivotBuilder, setShowPivotBuilder,
    showSubtotalDialog, setShowSubtotalDialog,
    showTextToColumns, setShowTextToColumns,
    handleOpenFormatDialog
  };
};