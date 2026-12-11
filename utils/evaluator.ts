
import {
  HyperFormula,
  FunctionPlugin,
  FunctionArgumentType,
  SimpleRangeValue,
  CellError,
  ErrorType,
} from 'hyperformula';
import * as formulajs from '@formulajs/formulajs';
import { CellData, CellId } from '../types';
import { parseCellId } from './helpers';

const toFlatValues = (arg: unknown): unknown[] => {
  if (arg instanceof SimpleRangeValue) {
    return arg.valuesFromTopLeftCorner().flat();
  }
  return [arg];
};

const toMatrixValues = (arg: unknown): unknown[][] => {
  if (arg instanceof SimpleRangeValue) {
    return arg.data;
  }
  return [[arg]];
};

const compareLoose = (a: unknown, b: unknown): number => {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a ?? '').toLowerCase().localeCompare(String(b ?? '').toLowerCase());
};

const wildcardMatch = (value: unknown, pattern: string): boolean => {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`, 'i').test(String(value ?? ''));
};

class LatticeExcelPlugin extends FunctionPlugin {
  static implementedFunctions = {
    XLOOKUP: {
      method: 'xlookup',
      parameters: [
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    CONCAT: {
      method: 'concat',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
      repeatLastArgs: 1,
    },
    TEXTJOIN: {
      method: 'textjoin',
      parameters: [
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.BOOLEAN },
        { argumentType: FunctionArgumentType.ANY },
      ],
      repeatLastArgs: 1,
    },
    VALUE: {
      method: 'valueFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
    },
    RANK: {
      method: 'rankFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    MODE: {
      method: 'modeFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
      repeatLastArgs: 1,
    },
    IRR: {
      method: 'irrFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    UNIQUE: {
      method: 'uniqueFn',
      arraySizeMethod: 'uniqueFnArraySize',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
      ],
    },
    SORT: {
      method: 'sortFn',
      arraySizeMethod: 'sortFnArraySize',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
      ],
    },
  };

  xlookup(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('XLOOKUP'),
      (
        lookupValue: unknown,
        lookupRange: SimpleRangeValue,
        returnRange: SimpleRangeValue,
        ifNotFound?: any,
        matchMode = 0,
        searchMode = 1
      ): any => {
        const lArr = lookupRange.valuesFromTopLeftCorner().flat();
        const rArr = returnRange.valuesFromTopLeftCorner().flat();
        const reverse = searchMode === -1;
        const indices = lArr.map((_, i) => i);
        if (reverse) indices.reverse();

        let matchedIdx = -1;
        for (const i of indices) {
          const item = lArr[i];
          if (matchMode === 2) {
            if (wildcardMatch(item, String(lookupValue ?? ''))) {
              matchedIdx = i;
              break;
            }
          } else if (
            item === lookupValue ||
            (typeof item === 'string' &&
              typeof lookupValue === 'string' &&
              item.toLowerCase() === lookupValue.toLowerCase())
          ) {
            matchedIdx = i;
            break;
          }
        }

        if (matchedIdx === -1 && (matchMode === -1 || matchMode === 1)) {
          let bestIdx = -1;
          for (const i of indices) {
            const cmp = compareLoose(lArr[i], lookupValue);
            if (matchMode === -1 && cmp < 0) {
              if (bestIdx === -1 || compareLoose(lArr[i], lArr[bestIdx]) > 0) bestIdx = i;
            } else if (matchMode === 1 && cmp > 0) {
              if (bestIdx === -1 || compareLoose(lArr[i], lArr[bestIdx]) < 0) bestIdx = i;
            }
          }
          matchedIdx = bestIdx;
        }

        if (matchedIdx !== -1 && matchedIdx < rArr.length) {
          return rArr[matchedIdx] ?? '';
        }
        return ifNotFound !== undefined ? ifNotFound : new CellError(ErrorType.NA);
      }
    );
  }

  concat(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('CONCAT'), (...args: unknown[]) =>
      args.flatMap(toFlatValues).map((v) => (v === null || v === undefined ? '' : String(v))).join('')
    );
  }

  textjoin(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('TEXTJOIN'),
      (delimiter: string, ignoreEmpty: boolean, ...args: unknown[]) => {
        const flat = args
          .flatMap(toFlatValues)
          .map((v) => (v === null || v === undefined ? '' : String(v)))
          .filter((s) => (!ignoreEmpty ? true : s !== ''));
        return flat.join(delimiter ?? '');
      }
    );
  }

  valueFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('VALUE'), (arg: unknown) => {
      if (typeof arg === 'number') return arg;
      const raw = String(arg ?? '').trim();
      if (!raw) return new CellError(ErrorType.VALUE);
      const isPercent = raw.endsWith('%');
      const cleaned = raw.replace(/[$,%\s]/g, '');
      const num = Number(cleaned);
      if (Number.isNaN(num)) return new CellError(ErrorType.VALUE);
      return isPercent ? num / 100 : num;
    });
  }

  rankFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('RANK'),
      (num: number, ref: SimpleRangeValue, order = 0) => {
        const nums = ref
          .valuesFromTopLeftCorner()
          .flat()
          .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
        if (!nums.includes(num)) return new CellError(ErrorType.NA);
        const sorted = [...nums].sort((a, b) => (order === 0 ? b - a : a - b));
        return sorted.indexOf(num) + 1;
      }
    );
  }

  modeFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('MODE'), (...args: unknown[]) => {
      const nums = args
        .flatMap(toFlatValues)
        .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
      if (nums.length === 0) return new CellError(ErrorType.NA);
      const counts = new Map<number, number>();
      let bestVal = nums[0];
      let bestCount = 0;
      for (const n of nums) {
        const c = (counts.get(n) || 0) + 1;
        counts.set(n, c);
        if (c > bestCount) {
          bestCount = c;
          bestVal = n;
        }
      }
      if (bestCount <= 1) return new CellError(ErrorType.NA);
      return bestVal;
    });
  }

  irrFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('IRR'),
      (range: SimpleRangeValue, guess = 0.1) => {
        const nums = range
          .valuesFromTopLeftCorner()
          .flat()
          .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
        if (nums.length < 2) return new CellError(ErrorType.NUM);
        try {
          const result = (formulajs as any).IRR(nums, guess);
          if (result instanceof Error || typeof result !== 'number' || Number.isNaN(result)) {
            return new CellError(ErrorType.NUM);
          }
          return result;
        } catch {
          return new CellError(ErrorType.NUM);
        }
      }
    );
  }

  uniqueFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('UNIQUE'),
      (range: SimpleRangeValue, byCol = false, exactlyOnce = false) => {
        const matrix = toMatrixValues(range);
        if (byCol) {
          const cols = matrix[0]?.length || 0;
          const colKeys = Array.from({ length: cols }, (_, c) =>
            JSON.stringify(matrix.map((r) => r[c] ?? null))
          );
          const counts = new Map<string, number>();
          colKeys.forEach((k) => counts.set(k, (counts.get(k) || 0) + 1));
          const seen = new Set<string>();
          const keepCols: number[] = [];
          colKeys.forEach((k, idx) => {
            if (exactlyOnce && counts.get(k) !== 1) return;
            if (!seen.has(k)) {
              seen.add(k);
              keepCols.push(idx);
            }
          });
          if (keepCols.length === 0) return new CellError(ErrorType.NA);
          return SimpleRangeValue.onlyValues(matrix.map((r) => keepCols.map((c) => r[c] as any)));
        }

        const counts = new Map<string, number>();
        const rowKeys = matrix.map((r) => JSON.stringify(r));
        rowKeys.forEach((k) => counts.set(k, (counts.get(k) || 0) + 1));
        const seen = new Set<string>();
        const outRows: any[][] = [];
        matrix.forEach((row, idx) => {
          const k = rowKeys[idx];
          if (exactlyOnce && counts.get(k) !== 1) return;
          if (!seen.has(k)) {
            seen.add(k);
            outRows.push(row as any[]);
          }
        });
        if (outRows.length === 0) return new CellError(ErrorType.NA);
        return SimpleRangeValue.onlyValues(outRows);
      }
    );
  }

  uniqueFnArraySize(ast: any, state: any) {
    if (!ast?.args?.length) return { width: 1, height: 1 };
    return this.arraySizeForAst(ast.args[0], state);
  }

  sortFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('SORT'),
      (range: SimpleRangeValue, sortIndex = 1, sortOrder = 1) => {
        const matrix = toMatrixValues(range).map((r) => [...r]);
        const colIdx = Math.max(0, Math.floor(sortIndex) - 1);
        const dir = sortOrder < 0 ? -1 : 1;
        matrix.sort((a, b) => compareLoose(a[colIdx], b[colIdx]) * dir);
        return SimpleRangeValue.onlyValues(matrix as any[][]);
      }
    );
  }

  sortFnArraySize(ast: any, state: any) {
    if (!ast?.args?.length) return { width: 1, height: 1 };
    return this.arraySizeForAst(ast.args[0], state);
  }
}

try {
  HyperFormula.registerFunctionPlugin(LatticeExcelPlugin, {
    enGB: {
      XLOOKUP: 'XLOOKUP',
      CONCAT: 'CONCAT',
      TEXTJOIN: 'TEXTJOIN',
      VALUE: 'VALUE',
      RANK: 'RANK',
      MODE: 'MODE',
      IRR: 'IRR',
      UNIQUE: 'UNIQUE',
      SORT: 'SORT',
    },
  });
} catch {
  // Plugin may already be registered across HMR reloads
}

// Initialize HyperFormula instance
const hfInstance = HyperFormula.buildEmpty({
  licenseKey: 'gpl-v3',
  useArrayArithmetic: true,
  useColumnIndex: false,
});

try {
  hfInstance.addNamedExpression('TRUE', '=TRUE()');
  hfInstance.addNamedExpression('FALSE', '=FALSE()');
} catch {
  // Named expressions already registered
}

// Cache sheet names to IDs to reduce HF lookups
const sheetIdMap = new Map<string, number>();

// --- HELPERS ---

export const getSheetId = (sheetName: string): number => {
  const name = sheetName || 'Sheet1';

  // 1. Check local cache first
  if (sheetIdMap.has(name)) {
      const cachedId = sheetIdMap.get(name);
      if (cachedId !== undefined && hfInstance.doesSheetExist(name)) {
          return cachedId;
      } else {
          sheetIdMap.delete(name); // Invalid cache
      }
  }

  // 2. Check HF directly (Source of Truth)
  try {
      if (hfInstance.doesSheetExist(name)) {
          const id = hfInstance.getSheetId(name);
          if (id !== undefined) {
              sheetIdMap.set(name, id);
              return id;
          }
      }
  } catch (e) {
      console.warn(`HF: Error checking sheet existence for "${name}"`, e);
  }

  // 3. Create it if missing
  try {
      if (!hfInstance.doesSheetExist(name)) {
          hfInstance.addSheet(name);
      }
      const newId = hfInstance.getSheetId(name);
      if (newId !== undefined) {
          sheetIdMap.set(name, newId);
          return newId;
      }
  } catch (e) {
      console.warn(`HF: Failed to add sheet "${name}"`, e);
  }

  // 4. Fallback: Return *any* valid sheet ID or create default
  const sheets = hfInstance.getSheetNames();
  if (sheets.length > 0) {
      const firstId = hfInstance.getSheetId(sheets[0]);
      if (firstId !== undefined) return firstId;
  }

  // 5. Critical Fallback
  try {
      const defaultName = 'Sheet1';
      if (!hfInstance.doesSheetExist(defaultName)) {
          hfInstance.addSheet(defaultName);
      }
      const fallbackId = hfInstance.getSheetId(defaultName);
      if (fallbackId !== undefined) {
          sheetIdMap.set(defaultName, fallbackId);
          return fallbackId;
      }
  } catch (e) {
      console.error("HF: Critical failure to create fallback sheet", e);
  }

  return 0; // Last resort, though 0 might be invalid if not 'Sheet1' in strict mode
};

// --- CORE EVALUATOR ---

export const syncHyperFormula = (cells: Record<CellId, CellData>, sheetName: string) => {
  getSheetId(sheetName);
};

export const updateCellInHF = (id: string, raw: string, sheetName: string) => {
  const sheetId = getSheetId(sheetName);
  const coords = parseCellId(id);
  if (!coords) return;
  
  try {
    const val = raw.startsWith('=') ? raw : isNaN(Number(raw)) ? raw : Number(raw);
    
    // Explicit check for undefined sheetId
    if (sheetId === undefined || sheetId === null) {
        console.error(`HF: Invalid sheetId for ${sheetName}`);
        return;
    }

    // Fix: HF expects 'sheet' property, not 'sheetId'
    hfInstance.setCellContents({ sheet: sheetId, col: coords.col, row: coords.row }, [[val]]);
  } catch (e) {
    console.error("HF Update Error", e);
  }
};

export const getCellValueFromHF = (id: string, sheetName: string): string => {
  const sheetId = getSheetId(sheetName);
  const coords = parseCellId(id);
  if (!coords) return "";
  
  try {
    if (sheetId === undefined) return "#ERR";

    // Fix: HF expects 'sheet' property
    const val = hfInstance.getCellValue({ sheet: sheetId, col: coords.col, row: coords.row });
    if (val instanceof Error) return val.message; // HF Error object
    if (val === undefined || val === null) return "";
    return String(val);
  } catch (e) {
    return "#ERR";
  }
};

// Maintain compatibility with existing App signature
export const evaluateFormula = (
  formula: string,
  cells: Record<CellId, CellData>,
  currentCellId?: string,
  sheetName: string = 'Sheet1'
): string => {
  if (!formula.startsWith('=')) return formula;

  if (currentCellId) {
      updateCellInHF(currentCellId, formula, sheetName);
      return getCellValueFromHF(currentCellId, sheetName);
  }

  return "#ERR";
};

export const previewFormulaInHF = (
  formula: string,
  sheetName: string = 'Sheet1'
): { value: string; isError: boolean } | null => {
  if (!formula || !formula.startsWith('=') || formula.trim() === '=') return null;

  // Balance trailing unclosed parens purely for preview evaluation
  let openCount = 0;
  let inQuotes = false;
  for (let i = 0; i < formula.length; i++) {
    const ch = formula[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === '(') openCount++;
      else if (ch === ')' && openCount > 0) openCount--;
    }
  }
  const normalized = openCount > 0 ? formula + ')'.repeat(openCount) : formula;

  try {
    const sheetId = getSheetId(sheetName);
    const result = hfInstance.calculateFormula(normalized, sheetId);
    if (result === undefined || result === null) return { value: '', isError: false };
    if (typeof result === 'object' && 'type' in (result as any)) {
      const trimmed = formula.trim();
      if (/\(\s*\)\s*$/.test(trimmed) || /[=(,;+\-*/^&<>:]\s*$/.test(trimmed)) {
        return null;
      }
      return { value: String((result as any).value || '#ERR'), isError: true };
    }
    return { value: String(result), isError: false };
  } catch {
    return null;
  }
};

export const extractDependencies = (formula: string): string[] => {
  if (!formula.startsWith('=')) return [];
  const cellRegex = /\b([A-Z]+[0-9]+)\b/g;
  const deps = new Set<string>();
  
  let match;
  const upper = formula.toUpperCase();
  
  while ((match = cellRegex.exec(upper)) !== null) {
      if (parseCellId(match[0])) deps.add(match[0]);
  }
  return Array.from(deps);
};

export const adjustFormulaReferences = (formula: string, rDelta: number, cDelta: number): string => {
    if (!formula.startsWith('=')) return formula;
    
    const numToChar = (num: number): string => {
        let s = '';
        let t;
        while (num > -1) {
            t = (num) % 26;
            s = String.fromCharCode(t + 65) + s;
            num = (num - t) / 26 - 1;
        }
        return s;
    };
    
    const charToNum = (s: string): number => {
        let num = 0;
        for (let i = 0; i < s.length; i++) {
            num = num * 26 + (s.charCodeAt(i) - 64);
        }
        return num - 1;
    };

    const refRegex = /(\$?)([A-Z]+)(\$?)([0-9]+)/g;
    
    return formula.replace(refRegex, (match, colAbs, colStr, rowAbs, rowStr) => {
        let col = charToNum(colStr);
        let row = parseInt(rowStr) - 1;
        
        if (!colAbs) col += cDelta;
        if (!rowAbs) row += rDelta;
        
        if (col < 0 || row < 0) return "#REF!";
        
        return `${colAbs || ''}${numToChar(col)}${rowAbs || ''}${row + 1}`;
    });
};
