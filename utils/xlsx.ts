import * as XLSX from 'xlsx';
import { Sheet, CellData } from '../types';
import { parseCellId, getCellId } from './helpers';

/**
 * Exports the application sheets into a native multi-sheet .xlsx workbook file.
 * Preserves plain values and live formulas so they stay editable across spreadsheet apps.
 */
export const exportToXlsx = (sheets: Sheet[], filename: string = 'lattice-workbook.xlsx'): boolean => {
    try {
        const wb = XLSX.utils.book_new();

        sheets.forEach(sheet => {
            let maxRow = 0;
            let maxCol = 0;
            let hasData = false;

            Object.keys(sheet.cells).forEach(cellId => {
                const coords = parseCellId(cellId);
                if (coords) {
                    hasData = true;
                    maxRow = Math.max(maxRow, coords.row);
                    maxCol = Math.max(maxCol, coords.col);
                }
            });

            const matrix: any[][] = [];
            for (let r = 0; r <= maxRow; r++) {
                matrix[r] = [];
                for (let c = 0; c <= maxCol; c++) {
                    const cellId = getCellId(c, r);
                    const cell = sheet.cells[cellId];
                    
                    if (cell) {
                        const rawStr = String(cell.raw || '');
                        if (rawStr.startsWith('=')) {
                            const formulaExpr = rawStr.substring(1).toUpperCase();
                            matrix[r][c] = { f: formulaExpr, v: cell.value };
                        } else {
                            const numValue = Number(rawStr);
                            if (rawStr !== '' && !isNaN(numValue)) {
                                matrix[r][c] = numValue;
                            } else if (rawStr === 'true' || rawStr === 'TRUE') {
                                matrix[r][c] = true;
                            } else if (rawStr === 'false' || rawStr === 'FALSE') {
                                matrix[r][c] = false;
                            } else {
                                matrix[r][c] = rawStr;
                            }
                        }
                    } else {
                        matrix[r][c] = '';
                    }
                }
            }

            const ws = hasData && matrix.length > 0 
                ? XLSX.utils.aoa_to_sheet(matrix)
                : XLSX.utils.aoa_to_sheet([['']]);

            XLSX.utils.book_append_sheet(wb, ws, sheet.name);
        });

        XLSX.writeFile(wb, filename);
        return true;
    } catch (err) {
        console.error("XLSX Export Error:", err);
        return false;
    }
};

export const MAX_XLSX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_XLSX_ROWS = 5000;
export const MAX_XLSX_COLS = 100;
const ALLOWED_XLSX_EXTENSIONS = new Set(['.xlsx', '.xls', '.ods']);
const DANGEROUS_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const validateXlsxImportFile = (file: Pick<File, 'name' | 'size'>): void => {
    const lowerName = (file.name || '').toLowerCase();
    const ext = lowerName.includes('.') ? lowerName.slice(lowerName.lastIndexOf('.')) : '';
    if (!ALLOWED_XLSX_EXTENSIONS.has(ext)) {
        throw new Error('Unsupported spreadsheet file type. Please choose a .xlsx, .xls, or .ods file.');
    }
    if (file.size <= 0) {
        throw new Error('The selected spreadsheet file is empty.');
    }
    if (file.size > MAX_XLSX_FILE_BYTES) {
        throw new Error('Spreadsheet file exceeds the 10 MB import safety limit.');
    }
};

export const sanitizeImportedSheetName = (name: string): string | null => {
    const cleaned = String(name || '').trim();
    if (!cleaned || DANGEROUS_OBJECT_KEYS.has(cleaned.toLowerCase())) {
        return null;
    }
    return cleaned;
};

/**
 * Reads a native .xlsx workbook and converts all sheets into structured 2D matrices.
 * Enforces file size, extension, prototype-key, and grid dimension safety guards.
 */
export const importXlsx = (file: File): Promise<Record<string, string[][]>> => {
    return new Promise((resolve, reject) => {
        try {
            validateXlsxImportFile(file);
        } catch (err) {
            reject(err);
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const buffer = e.target?.result;
                if (!(buffer instanceof ArrayBuffer)) {
                    throw new Error('Failed to read spreadsheet file contents.');
                }
                const data = new Uint8Array(buffer);
                const workbook = XLSX.read(data, {
                    type: 'array',
                    cellHTML: false,
                    cellStyles: false,
                    sheetStubs: false,
                });
                const result: Record<string, string[][]> = Object.create(null);

                workbook.SheetNames.forEach(sheetName => {
                    const safeSheetName = sanitizeImportedSheetName(sheetName);
                    if (!safeSheetName) return;

                    const worksheet = Object.prototype.hasOwnProperty.call(workbook.Sheets, sheetName)
                        ? workbook.Sheets[sheetName]
                        : undefined;
                    if (!worksheet) return;

                    const ref = typeof worksheet['!ref'] === 'string' ? worksheet['!ref'] : 'A1:A1';
                    const range = XLSX.utils.decode_range(ref);
                    const maxRow = Math.min(Math.max(0, range.e.r), MAX_XLSX_ROWS - 1);
                    const maxCol = Math.min(Math.max(0, range.e.c), MAX_XLSX_COLS - 1);
                    const rows: string[][] = [];

                    for (let r = 0; r <= maxRow; r++) {
                        const row: string[] = [];
                        for (let c = 0; c <= maxCol; c++) {
                            const cellAddress = XLSX.utils.encode_cell({ r, c });
                            const cell = Object.prototype.hasOwnProperty.call(worksheet, cellAddress)
                                ? worksheet[cellAddress]
                                : undefined;
                            if (cell) {
                                if (cell.f) {
                                    row.push('=' + String(cell.f));
                                } else if (cell.v !== undefined && cell.v !== null) {
                                    row.push(String(cell.v));
                                } else {
                                    row.push('');
                                }
                            } else {
                                row.push('');
                            }
                        }
                        rows.push(row);
                    }
                    Object.defineProperty(result, safeSheetName, {
                        value: rows,
                        enumerable: true,
                        configurable: true,
                        writable: true,
                    });
                });

                resolve(result);
            } catch (err) {
                reject(err);
            }
        };
        reader.onerror = (err) => reject(err);
        reader.readAsArrayBuffer(file);
    });
};
