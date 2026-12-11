
import React, { useCallback } from 'react';
import { NavigationDirection } from '../../components/Cell';
import { getNextCellId, parseCellId, getCellId } from '../../utils';
import { MAX_ROWS, MAX_COLS } from '../constants/grid.constants';
import { GridSize } from '../../types';

interface UseNavigationHandlersProps {
    activeCell: string | null;
    selectionAnchor: string | null;
    selectionRange: string[] | null;
    gridSize: GridSize;
    handleCellClick: (id: string, isShift: boolean) => void;
    setGridSize: React.Dispatch<React.SetStateAction<GridSize>>;
    onNotify?: (message: string, variant?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const useNavigationHandlers = ({ 
    activeCell, 
    selectionAnchor, 
    selectionRange,
    gridSize, 
    handleCellClick, 
    setGridSize,
    onNotify
}: UseNavigationHandlersProps) => {
    
    const handleNavigate = useCallback((direction: NavigationDirection, isShift: boolean) => {
        if (!activeCell) return;
        
        let cursorCell = activeCell;

        if (isShift && selectionAnchor && selectionRange && selectionRange.length > 0) {
            const first = parseCellId(selectionRange[0]);
            const last = parseCellId(selectionRange[selectionRange.length - 1]);
            const anchor = parseCellId(selectionAnchor);

            if (first && last && anchor) {
                const minR = first.row;
                const minC = first.col;
                const maxR = last.row;
                const maxC = last.col;

                const leadR = (anchor.row === minR) ? maxR : minR;
                const leadC = (anchor.col === minC) ? maxC : minC;
                
                cursorCell = getCellId(leadC, leadR);
            }
        }

        let dRow = 0, dCol = 0;
        switch (direction) {
            case 'up': dRow = -1; break;
            case 'down': dRow = 1; break;
            case 'left': dCol = -1; break;
            case 'right': dCol = 1; break;
        }
        
        const nextId = getNextCellId(cursorCell, dRow, dCol, gridSize.rows, gridSize.cols);
        
        if (nextId && nextId !== cursorCell) {
             handleCellClick(nextId, isShift);
        }
    }, [activeCell, selectionAnchor, selectionRange, gridSize, handleCellClick]);

    const handleNameBoxSubmit = useCallback((input: string) => {
        let coords = parseCellId(input);
        if (!coords) {
            coords = parseCellId(input.toUpperCase());
        }
        
        if (!coords) {
            onNotify?.('Enter a valid cell reference like A1 or D24.', 'warning');
            return;
        }
        
        const { row, col } = coords;
        if (row >= MAX_ROWS || col >= MAX_COLS) {
            onNotify?.('Cell reference is outside the maximum grid bounds.', 'warning');
            return;
        }
        
        if (row >= gridSize.rows || col >= gridSize.cols) {
            setGridSize(prev => ({
                rows: Math.max(prev.rows, row + 100), 
                cols: Math.max(prev.cols, col + 50)
            }));
        }
        
        const id = getCellId(col, row);
        handleCellClick(id, false);
    }, [handleCellClick, setGridSize, gridSize, onNotify]);

    return { handleNavigate, handleNameBoxSubmit };
};
