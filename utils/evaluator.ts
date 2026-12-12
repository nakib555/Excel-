import {
  HyperFormula,
  FunctionPlugin,
  FunctionArgumentType,
  SimpleRangeValue,
  CellError,
  ErrorType,
  ArraySize,
} from 'hyperformula';
import * as formulajs from '@formulajs/formulajs';
import { CellData, CellId } from '../types';
import { getCellId, parseCellId } from './helpers';

const toFlatValues = (arg: unknown): unknown[] => {
  if (arg instanceof SimpleRangeValue) {
    return arg.valuesFromTopLeftCorner().flat();
  }
  return [arg];
};

const toMatrixValues = (arg: unknown): unknown[][] => {
  if (arg instanceof SimpleRangeValue) {
    return arg.data.map((row) => row.map((v) => (v === undefined ? null : v)));
  }
  return [[arg === undefined ? null : arg]];
};

const toNumericFlat = (args: unknown[]): number[] =>
  args
    .flatMap(toFlatValues)
    .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));

const compareLoose = (a: unknown, b: unknown): number => {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a ?? '').toLowerCase().localeCompare(String(b ?? '').toLowerCase());
};

const wildcardMatch = (value: unknown, pattern: string): boolean => {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`, 'i').test(String(value ?? ''));
};

const excelSerialToDate = (serial: unknown): Date | unknown => {
  if (serial instanceof Date) return serial;
  if (typeof serial === 'number' && Number.isFinite(serial)) {
    const utcMs = Math.round((serial - 25569) * 86400 * 1000);
    return new Date(utcMs);
  }
  if (typeof serial === 'string' && serial.trim() !== '') {
    const parsed = Date.parse(serial);
    if (!Number.isNaN(parsed)) return new Date(parsed);
  }
  return serial;
};

const mapErrorToCellError = (err: unknown): CellError => {
  const msg = String((err as any)?.message ?? err ?? '').toUpperCase();
  if (msg.includes('#N/A') || msg.includes('N/A')) return new CellError(ErrorType.NA);
  if (msg.includes('#DIV/0')) return new CellError(ErrorType.DIV_BY_ZERO);
  if (msg.includes('#REF')) return new CellError(ErrorType.REF);
  if (msg.includes('#NAME')) return new CellError(ErrorType.NAME);
  if (msg.includes('#NUM')) return new CellError(ErrorType.NUM);
  if (msg.includes('#VALUE')) return new CellError(ErrorType.VALUE);
  return new CellError(ErrorType.VALUE);
};

const toHFResult = (res: unknown): any => {
  if (res instanceof CellError) return res;
  if (res instanceof Error) return mapErrorToCellError(res);
  if (typeof res === 'number') {
    if (Number.isNaN(res)) return new CellError(ErrorType.NUM);
    if (!Number.isFinite(res)) return new CellError(ErrorType.DIV_BY_ZERO);
    return res;
  }
  if (Array.isArray(res)) {
    if (res.length === 0) return new CellError(ErrorType.NA);
    if (Array.isArray(res[0])) {
      const sanitized = (res as unknown[][]).map((r) =>
        r.map((cell) => (cell === undefined ? null : cell instanceof Error ? mapErrorToCellError(cell) : cell))
      );
      return SimpleRangeValue.onlyValues(sanitized as any[][]);
    }
    const colVec = res.map((cell) => [
      cell === undefined ? null : cell instanceof Error ? mapErrorToCellError(cell) : cell,
    ]);
    return SimpleRangeValue.onlyValues(colVec as any[][]);
  }
  if (res === null || res === undefined) return '';
  return res;
};

const callFjs = (fnName: string, ...args: unknown[]): any => {
  const fn = (formulajs as Record<string, any>)[fnName];
  if (typeof fn !== 'function') return new CellError(ErrorType.NAME);
  try {
    return toHFResult(fn(...args));
  } catch (e) {
    return mapErrorToCellError(e);
  }
};

const resolveCriteriaArg = (val: unknown): unknown => {
  if (val instanceof SimpleRangeValue) {
    const flat = val.valuesFromTopLeftCorner().flat();
    return flat.length === 1 ? flat[0] : flat;
  }
  return val;
};

const sanitizeMatrixForFjs = (arg: unknown): unknown[][] =>
  toMatrixValues(arg).map((r) => r.map((v) => (v === null ? undefined : v)));

const sanitizeFlatOrMatrixForFjs = (arg: unknown): unknown => {
  if (arg instanceof SimpleRangeValue) {
    const m = toMatrixValues(arg);
    if (m.length === 1) return m[0];
    if (m.every((r) => r.length === 1)) return m.map((r) => r[0]);
    return m;
  }
  return arg;
};

const evalCriteria = (cellVal: unknown, criteria: unknown): boolean => {
  if (typeof criteria === 'string') {
    const trimmed = criteria.trim();
    const match = trimmed.match(/^(<=|>=|<>|<|>|=)(.*)$/);
    if (match) {
      const op = match[1];
      const rhsRaw = match[2].trim();
      const rhsNum = Number(rhsRaw);
      const isRhsNum = rhsRaw !== '' && !Number.isNaN(rhsNum);
      const lhsNum = typeof cellVal === 'number' ? cellVal : Number(cellVal);
      const isLhsNum = cellVal !== '' && cellVal !== null && cellVal !== undefined && !Number.isNaN(lhsNum);

      if (op === '=' && rhsRaw === '') return cellVal === null || cellVal === undefined || cellVal === '';
      if (op === '<>' && rhsRaw === '') return cellVal !== null && cellVal !== undefined && cellVal !== '';

      if (isRhsNum && isLhsNum) {
        if (op === '=') return lhsNum === rhsNum;
        if (op === '<>') return lhsNum !== rhsNum;
        if (op === '<') return lhsNum < rhsNum;
        if (op === '<=') return lhsNum <= rhsNum;
        if (op === '>') return lhsNum > rhsNum;
        if (op === '>=') return lhsNum >= rhsNum;
      }
      const lhsStr = String(cellVal ?? '');
      if (op === '=') return wildcardMatch(lhsStr, rhsRaw);
      if (op === '<>') return !wildcardMatch(lhsStr, rhsRaw);
      const cmp = lhsStr.toLowerCase().localeCompare(rhsRaw.toLowerCase());
      if (op === '<') return cmp < 0;
      if (op === '<=') return cmp <= 0;
      if (op === '>') return cmp > 0;
      if (op === '>=') return cmp >= 0;
    }
    return wildcardMatch(cellVal, trimmed);
  }
  if (typeof criteria === 'number' && typeof cellVal === 'number') {
    return cellVal === criteria;
  }
  return String(cellVal ?? '').toLowerCase() === String(criteria ?? '').toLowerCase();
};

const mapErrorTypeToCode = (type: ErrorType | string): number => {
  switch (String(type)) {
    case 'NULL!':
      return 1;
    case ErrorType.DIV_BY_ZERO:
      return 2;
    case ErrorType.VALUE:
      return 3;
    case ErrorType.REF:
      return 4;
    case ErrorType.NAME:
      return 5;
    case ErrorType.NUM:
      return 6;
    case ErrorType.NA:
      return 7;
    case ErrorType.SPILL:
      return 9;
    default:
      return 8;
  }
};

const isBlankCellVal = (v: unknown): boolean => v === null || v === undefined || v === '';

const solveOls1D = (
  yVals: number[],
  xVals: number[],
  includeConst: boolean,
  isLogest: boolean
): { slope: number; intercept: number; seSlope: number; seIntercept: number; r2: number; seY: number; fStat: number; df: number; ssReg: number; ssRes: number } | null => {
  const n = yVals.length;
  if (n === 0 || xVals.length !== n) return null;
  const ys = isLogest ? yVals.map((y) => Math.log(y)) : yVals;
  if (ys.some((v) => !Number.isFinite(v))) return null;

  let slope = 0;
  let intercept = 0;
  if (includeConst) {
    const meanX = xVals.reduce((a, b) => a + b, 0) / n;
    const meanY = ys.reduce((a, b) => a + b, 0) / n;
    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < n; i++) {
      const dx = xVals[i] - meanX;
      sxx += dx * dx;
      sxy += dx * (ys[i] - meanY);
    }
    if (sxx === 0) return null;
    slope = sxy / sxx;
    intercept = meanY - slope * meanX;
    let ssRes = 0;
    let ssTot = 0;
    for (let i = 0; i < n; i++) {
      const pred = slope * xVals[i] + intercept;
      ssRes += (ys[i] - pred) ** 2;
      ssTot += (ys[i] - meanY) ** 2;
    }
    const ssReg = Math.max(0, ssTot - ssRes);
    const df = Math.max(0, n - 2);
    const seY = df > 0 ? Math.sqrt(ssRes / df) : 0;
    const seSlope = df > 0 ? seY / Math.sqrt(sxx) : 0;
    const seIntercept = df > 0 ? seY * Math.sqrt(1 / n + (meanX * meanX) / sxx) : 0;
    const r2 = ssTot > 0 ? ssReg / ssTot : 1;
    const fStat = df > 0 && ssRes > 0 ? ssReg / (ssRes / df) : df > 0 ? 0 : 0;
    return {
      slope: isLogest ? Math.exp(slope) : slope,
      intercept: isLogest ? Math.exp(intercept) : intercept,
      seSlope,
      seIntercept,
      r2,
      seY,
      fStat,
      df,
      ssReg,
      ssRes,
    };
  } else {
    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < n; i++) {
      sxx += xVals[i] * xVals[i];
      sxy += xVals[i] * ys[i];
    }
    if (sxx === 0) return null;
    slope = sxy / sxx;
    let ssRes = 0;
    let ssTot = 0;
    for (let i = 0; i < n; i++) {
      const pred = slope * xVals[i];
      ssRes += (ys[i] - pred) ** 2;
      ssTot += ys[i] * ys[i];
    }
    const ssReg = Math.max(0, ssTot - ssRes);
    const df = Math.max(0, n - 1);
    const seY = df > 0 ? Math.sqrt(ssRes / df) : 0;
    const seSlope = df > 0 ? seY / Math.sqrt(sxx) : 0;
    const r2 = ssTot > 0 ? ssReg / ssTot : 1;
    const fStat = df > 0 && ssRes > 0 ? ssReg / (ssRes / df) : 0;
    return {
      slope: isLogest ? Math.exp(slope) : slope,
      intercept: isLogest ? 1 : 0,
      seSlope,
      seIntercept: 0,
      r2,
      seY,
      fStat,
      df,
      ssReg,
      ssRes,
    };
  }
};

// Forward declaration populated after HyperFormula.buildEmpty
let hfInstance: HyperFormula;

class LatticeExcelPlugin extends FunctionPlugin {
  static implementedFunctions = {
    // --- Lookup & Reference ---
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
    XMATCH: {
      method: 'xmatch',
      parameters: [
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    LOOKUP: {
      method: 'lookupFn',
      parameters: [
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE, optionalArg: true },
      ],
    },
    INDIRECT: {
      method: 'indirectFn',
      parameters: [
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
      ],
      isVolatile: true,
    },

    // --- Dynamic Arrays ---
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
    SORTBY: {
      method: 'sortbyFn',
      arraySizeMethod: 'sortFnArraySize',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY, optionalArg: true },
      ],
      repeatLastArgs: 2,
    },
    SEQUENCE: {
      method: 'sequenceFn',
      arraySizeMethod: 'sequenceArraySize',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    RANDARRAY: {
      method: 'randarrayFn',
      arraySizeMethod: 'sequenceArraySize',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
      ],
      isVolatile: true,
    },
    VSTACK: {
      method: 'vstackFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
      repeatLastArgs: 1,
    },
    HSTACK: {
      method: 'hstackFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
      repeatLastArgs: 1,
    },
    TAKE: {
      method: 'takeFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    DROP: {
      method: 'dropFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    CHOOSECOLS: {
      method: 'chooseColsFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
      ],
      repeatLastArgs: 1,
    },
    CHOOSEROWS: {
      method: 'chooseRowsFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
      ],
      repeatLastArgs: 1,
    },
    EXPAND: {
      method: 'expandFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.ANY, optionalArg: true },
      ],
    },
    TOCOL: {
      method: 'tocolFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
      ],
    },
    TOROW: {
      method: 'torowFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
      ],
    },
    WRAPROWS: {
      method: 'wraprowsFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.ANY, optionalArg: true },
      ],
    },
    WRAPCOLS: {
      method: 'wrapcolsFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.ANY, optionalArg: true },
      ],
    },

    // --- Text ---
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
    TEXTBEFORE: {
      method: 'textbeforeFn',
      parameters: [
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.ANY, optionalArg: true },
      ],
    },
    TEXTAFTER: {
      method: 'textafterFn',
      parameters: [
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.ANY, optionalArg: true },
      ],
    },
    TEXTSPLIT: {
      method: 'textsplitFn',
      parameters: [
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.ANY, optionalArg: true },
        { argumentType: FunctionArgumentType.ANY, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.ANY, optionalArg: true },
      ],
    },
    VALUETOTEXT: {
      method: 'valuetotextFn',
      parameters: [
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    ARRAYTOTEXT: {
      method: 'arraytotextFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    VALUE: {
      method: 'valueFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
    },
    NUMBERVALUE: {
      method: 'numbervalueFn',
      parameters: [
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.STRING, optionalArg: true },
        { argumentType: FunctionArgumentType.STRING, optionalArg: true },
      ],
    },
    DOLLAR: {
      method: 'dollarFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    FIXED: {
      method: 'fixedFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
      ],
    },

    // --- Statistical & Forecasting ---
    AVERAGEIFS: {
      method: 'averageifsFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY },
      ],
      repeatLastArgs: 2,
    },
    RANK: {
      method: 'rankFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    'RANK.EQ': {
      method: 'rankFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    'RANK.AVG': {
      method: 'rankAvgFn',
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
    'MODE.SNGL': {
      method: 'modeFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
      repeatLastArgs: 1,
    },
    'MODE.MULT': {
      method: 'modeMultFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
      repeatLastArgs: 1,
    },
    PERCENTILE: {
      method: 'percentileIncFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
      ],
    },
    'PERCENTILE.INC': {
      method: 'percentileIncFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
      ],
    },
    'PERCENTILE.EXC': {
      method: 'percentileExcFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
      ],
    },
    QUARTILE: {
      method: 'quartileIncFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
      ],
    },
    'QUARTILE.INC': {
      method: 'quartileIncFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
      ],
    },
    'QUARTILE.EXC': {
      method: 'quartileExcFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
      ],
    },
    PERCENTRANK: {
      method: 'percentrankIncFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    'PERCENTRANK.INC': {
      method: 'percentrankIncFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    'PERCENTRANK.EXC': {
      method: 'percentrankExcFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    INTERCEPT: {
      method: 'interceptFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
      ],
    },
    FORECAST: {
      method: 'forecastFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
      ],
    },
    'FORECAST.LINEAR': {
      method: 'forecastFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
      ],
    },
    TREND: {
      method: 'trendFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE, optionalArg: true },
        { argumentType: FunctionArgumentType.RANGE, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
      ],
    },
    GROWTH: {
      method: 'growthFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE, optionalArg: true },
        { argumentType: FunctionArgumentType.RANGE, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
      ],
    },
    LINEST: {
      method: 'linestFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
      ],
    },
    LOGEST: {
      method: 'logestFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
      ],
    },
    TRIMMEAN: {
      method: 'trimmeanFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
      ],
    },
    KURT: {
      method: 'kurtFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
      repeatLastArgs: 1,
    },
    FREQUENCY: {
      method: 'frequencyFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
      ],
    },
    PROB: {
      method: 'probFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },

    // --- Math, Trig & Engineering ---
    AGGREGATE: {
      method: 'aggregateFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.ANY },
      ],
      repeatLastArgs: 1,
    },
    PERMUT: {
      method: 'permutFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
      ],
    },
    PERMUTATIONA: {
      method: 'permutationaFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
      ],
    },
    'CEILING.MATH': {
      method: 'ceilingMathFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    'CEILING.PRECISE': {
      method: 'ceilingPreciseFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    'FLOOR.MATH': {
      method: 'floorMathFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    'FLOOR.PRECISE': {
      method: 'floorPreciseFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    MUNIT: {
      method: 'munitFn',
      parameters: [{ argumentType: FunctionArgumentType.NUMBER }],
    },
    GESTEP: {
      method: 'gestepFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    CONVERT: {
      method: 'convertFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.STRING },
      ],
    },

    // --- Financial ---
    IRR: {
      method: 'irrFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    XIRR: {
      method: 'xirrFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    ACCRINT: {
      method: 'accrintFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    DISC: {
      method: 'discFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    COUPDAYS: {
      method: 'coupdaysFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    PRICEDISC: {
      method: 'pricediscFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },

    // --- Database ---
    DSUM: {
      method: 'dbFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.RANGE },
      ],
    },
    DAVERAGE: {
      method: 'dbFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.RANGE },
      ],
    },
    DCOUNT: {
      method: 'dbFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.RANGE },
      ],
    },
    DCOUNTA: {
      method: 'dbFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.RANGE },
      ],
    },
    DGET: {
      method: 'dbFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.RANGE },
      ],
    },
    DMAX: {
      method: 'dbFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.RANGE },
      ],
    },
    DMIN: {
      method: 'dbFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.RANGE },
      ],
    },
    DPRODUCT: {
      method: 'dbFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.RANGE },
      ],
    },
    DSTDEV: {
      method: 'dbFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.RANGE },
      ],
    },
    DSTDEVP: {
      method: 'dbFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.RANGE },
      ],
    },
    DVAR: {
      method: 'dbFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.RANGE },
      ],
    },
    DVARP: {
      method: 'dbFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.RANGE },
      ],
    },

    // --- Information ---
    N: {
      method: 'nFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
    },
    TYPE: {
      method: 'typeFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
    },
    'ERROR.TYPE': {
      method: 'errorTypeFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
    },
  };

  // --- Lookup Implementations ---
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
            const val = lArr[i];
            if (isBlankCellVal(val)) continue;
            const cmp = compareLoose(val, lookupValue);
            if (matchMode === -1 && cmp < 0) {
              if (bestIdx === -1 || compareLoose(val, lArr[bestIdx]) > 0) bestIdx = i;
            } else if (matchMode === 1 && cmp > 0) {
              if (bestIdx === -1 || compareLoose(val, lArr[bestIdx]) < 0) bestIdx = i;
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

  xmatch(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('XMATCH'),
      (lookupValue: unknown, lookupRange: SimpleRangeValue, matchMode = 0, searchMode = 1): any => {
        const lArr = lookupRange.valuesFromTopLeftCorner().flat();
        const reverse = searchMode === -1;
        const indices = lArr.map((_, i) => i);
        if (reverse) indices.reverse();

        for (const i of indices) {
          const item = lArr[i];
          if (matchMode === 2) {
            if (wildcardMatch(item, String(lookupValue ?? ''))) return i + 1;
          } else if (
            item === lookupValue ||
            (typeof item === 'string' &&
              typeof lookupValue === 'string' &&
              item.toLowerCase() === lookupValue.toLowerCase())
          ) {
            return i + 1;
          }
        }

        if (matchMode === -1 || matchMode === 1) {
          let bestIdx = -1;
          for (const i of indices) {
            const val = lArr[i];
            if (isBlankCellVal(val)) continue;
            const cmp = compareLoose(val, lookupValue);
            if (matchMode === -1 && cmp < 0) {
              if (bestIdx === -1 || compareLoose(val, lArr[bestIdx]) > 0) bestIdx = i;
            } else if (matchMode === 1 && cmp > 0) {
              if (bestIdx === -1 || compareLoose(val, lArr[bestIdx]) < 0) bestIdx = i;
            }
          }
          if (bestIdx !== -1) return bestIdx + 1;
        }

        return new CellError(ErrorType.NA);
      }
    );
  }

  lookupFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('LOOKUP'),
      (lookupValue: unknown, lookupVector: SimpleRangeValue, resultVector?: SimpleRangeValue) => {
        const lVec = lookupVector.valuesFromTopLeftCorner().flat();
        if (!resultVector) {
          return callFjs('LOOKUP', lookupValue, sanitizeMatrixForFjs(lookupVector));
        }
        const rVec = resultVector.valuesFromTopLeftCorner().flat();
        return callFjs('LOOKUP', lookupValue, lVec, rVec);
      }
    );
  }

  indirectFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('INDIRECT'), (refStr: string, a1 = true) => {
      if (!hfInstance) return new CellError(ErrorType.REF);
      const rawRef = String(refStr ?? '').trim();
      if (!rawRef) return new CellError(ErrorType.REF);

      const sheetSplitMatch = rawRef.match(/^(?:('(?:''|[^'])*'|[^!]+)!)?(.*)$/);
      if (!sheetSplitMatch) return new CellError(ErrorType.REF);

      const rawSheetToken = sheetSplitMatch[1];
      const addrPart = sheetSplitMatch[2].trim();
      const sheetName = rawSheetToken ? rawSheetToken.replace(/^'|'$/g, '').replace(/''/g, "'") : undefined;
      const sheetId = sheetName ? hfInstance.getSheetId(sheetName) : state.formulaAddress.sheet;
      if (sheetId === undefined) return new CellError(ErrorType.REF);

      const parseR1C1Cell = (tok: string): { row: number; col: number } | null => {
        const m = tok.trim().match(/^R(?:\[(-?\d+)\]|(\d+))?C(?:\[(-?\d+)\]|(\d+))?$/i);
        if (!m) return null;
        const baseRow = state.formulaAddress.row;
        const baseCol = state.formulaAddress.col;
        let row = baseRow;
        let col = baseCol;
        if (m[1] !== undefined) row = baseRow + parseInt(m[1], 10);
        else if (m[2] !== undefined) row = parseInt(m[2], 10) - 1;
        if (m[3] !== undefined) col = baseCol + parseInt(m[3], 10);
        else if (m[4] !== undefined) col = parseInt(m[4], 10) - 1;
        if (row < 0 || col < 0) return null;
        return { row, col };
      };

      const parts = addrPart.split(':');
      if (parts.length > 2) return new CellError(ErrorType.REF);

      const parseCoord = (tok: string) =>
        a1 === false ? parseR1C1Cell(tok) : parseCellId(tok.replace(/\$/g, '').toUpperCase());

      const startCoords = parseCoord(parts[0]);
      if (!startCoords) return new CellError(ErrorType.REF);
      const start = { sheet: sheetId, col: startCoords.col, row: startCoords.row };

      if (parts[1]) {
        const endCoords = parseCoord(parts[1]);
        if (!endCoords) return new CellError(ErrorType.REF);
        const end = {
          sheet: sheetId,
          col: Math.max(startCoords.col, endCoords.col),
          row: Math.max(startCoords.row, endCoords.row),
        };
        const minStart = {
          sheet: sheetId,
          col: Math.min(startCoords.col, endCoords.col),
          row: Math.min(startCoords.row, endCoords.row),
        };
        const vals = hfInstance.getRangeValues({ start: minStart, end });
        return SimpleRangeValue.onlyValues(vals as any[][]);
      }

      const val = hfInstance.getCellValue(start);
      return val === null || val === undefined ? 0 : (val as any);
    });
  }

  // --- Dynamic Arrays ---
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
    if (!ast?.args?.length) return ArraySize.scalar();
    return this.arraySizeForAst(ast.args[0], state);
  }

  sortFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('SORT'),
      (range: SimpleRangeValue, sortIndex = 1, sortOrder = 1, byCol = false) => {
        const matrix = toMatrixValues(range).map((r) => [...r]);
        const dir = sortOrder < 0 ? -1 : 1;
        if (byCol) {
          const rowIdx = Math.max(0, Math.floor(sortIndex) - 1);
          const colCount = matrix[0]?.length || 0;
          const colIndices = Array.from({ length: colCount }, (_, i) => i);
          colIndices.sort((ca, cb) => compareLoose(matrix[rowIdx]?.[ca], matrix[rowIdx]?.[cb]) * dir);
          return SimpleRangeValue.onlyValues(
            matrix.map((r) => colIndices.map((ci) => r[ci])) as any[][]
          );
        }
        const colIdx = Math.max(0, Math.floor(sortIndex) - 1);
        matrix.sort((a, b) => compareLoose(a[colIdx], b[colIdx]) * dir);
        return SimpleRangeValue.onlyValues(matrix as any[][]);
      }
    );
  }

  sortFnArraySize(ast: any, state: any) {
    if (!ast?.args?.length) return ArraySize.scalar();
    return this.arraySizeForAst(ast.args[0], state);
  }

  sortbyFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('SORTBY'),
      (range: SimpleRangeValue, ...rest: unknown[]) => {
        const matrix = toMatrixValues(range);
        const pairs: { keys: unknown[]; dir: number }[] = [];
        for (let i = 0; i < rest.length; i += 2) {
          const byArr = toFlatValues(rest[i]);
          const order = typeof rest[i + 1] === 'number' ? (rest[i + 1] as number) : 1;
          pairs.push({ keys: byArr, dir: order < 0 ? -1 : 1 });
        }
        const rowIndices = matrix.map((_, idx) => idx);
        rowIndices.sort((ia, ib) => {
          for (const pair of pairs) {
            const cmp = compareLoose(pair.keys[ia], pair.keys[ib]) * pair.dir;
            if (cmp !== 0) return cmp;
          }
          return 0;
        });
        return SimpleRangeValue.onlyValues(rowIndices.map((idx) => matrix[idx]) as any[][]);
      }
    );
  }

  sequenceFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('SEQUENCE'),
      (rows: number, columns = 1, start = 1, step = 1) => {
        const r = Math.floor(rows);
        const c = Math.floor(columns);
        if (r <= 0 || c <= 0 || r > 5000 || c > 200) return new CellError(ErrorType.NUM);
        const out: number[][] = [];
        let cur = start;
        for (let i = 0; i < r; i++) {
          const row: number[] = [];
          for (let j = 0; j < c; j++) {
            row.push(cur);
            cur += step;
          }
          out.push(row);
        }
        return SimpleRangeValue.onlyValues(out);
      }
    );
  }

  sequenceArraySize(ast: any, _state: any) {
    const r = typeof ast?.args?.[0]?.value === 'number' ? Math.max(1, Math.floor(ast.args[0].value)) : 1;
    const c = typeof ast?.args?.[1]?.value === 'number' ? Math.max(1, Math.floor(ast.args[1].value)) : 1;
    return new ArraySize(Math.min(200, c), Math.min(5000, r));
  }

  randarrayFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('RANDARRAY'),
      (rows = 1, columns = 1, min = 0, max = 1, wholeNumber = false) => {
        const r = Math.floor(rows);
        const c = Math.floor(columns);
        if (r <= 0 || c <= 0 || min > max) return new CellError(ErrorType.VALUE);
        const out: number[][] = [];
        for (let i = 0; i < r; i++) {
          const row: number[] = [];
          for (let j = 0; j < c; j++) {
            if (wholeNumber) {
              const lo = Math.ceil(min);
              const hi = Math.floor(max);
              row.push(Math.floor(Math.random() * (hi - lo + 1)) + lo);
            } else {
              row.push(min + Math.random() * (max - min));
            }
          }
          out.push(row);
        }
        return SimpleRangeValue.onlyValues(out);
      }
    );
  }

  vstackFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('VSTACK'), (...args: unknown[]) => {
      const matrices = args.map(toMatrixValues);
      return callFjs('VSTACK', ...matrices);
    });
  }

  hstackFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('HSTACK'), (...args: unknown[]) => {
      const matrices = args.map(toMatrixValues);
      return callFjs('HSTACK', ...matrices);
    });
  }

  takeFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('TAKE'),
      (range: SimpleRangeValue, rows?: number, cols?: number) =>
        callFjs('TAKE', toMatrixValues(range), rows, cols)
    );
  }

  dropFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('DROP'),
      (range: SimpleRangeValue, rows?: number, cols?: number) =>
        callFjs('DROP', toMatrixValues(range), rows, cols)
    );
  }

  chooseColsFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('CHOOSECOLS'),
      (range: SimpleRangeValue, ...cols: number[]) =>
        callFjs('CHOOSECOLS', toMatrixValues(range), ...cols)
    );
  }

  chooseRowsFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('CHOOSEROWS'),
      (range: SimpleRangeValue, ...rows: number[]) =>
        callFjs('CHOOSEROWS', toMatrixValues(range), ...rows)
    );
  }

  expandFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('EXPAND'),
      (range: SimpleRangeValue, rows: number, cols?: number, padWith?: unknown) =>
        callFjs('EXPAND', toMatrixValues(range), rows, cols, padWith)
    );
  }

  tocolFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('TOCOL'),
      (range: SimpleRangeValue, ignore = 0, scanByCol = false) => {
        const m = toMatrixValues(range);
        const rows = m.length;
        const cols = m[0]?.length || 0;
        const items: unknown[] = [];
        if (scanByCol) {
          for (let c = 0; c < cols; c++) {
            for (let r = 0; r < rows; r++) items.push(m[r][c]);
          }
        } else {
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) items.push(m[r][c]);
          }
        }
        const filtered = items.filter((v) => {
          const isBlank = v === null || v === undefined || v === '';
          const isErr = v instanceof CellError;
          if (ignore === 1) return !isBlank;
          if (ignore === 2) return !isErr;
          if (ignore === 3) return !isBlank && !isErr;
          return true;
        });
        if (filtered.length === 0) return new CellError(ErrorType.NA);
        return SimpleRangeValue.onlyValues(filtered.map((v) => [v]) as any[][]);
      }
    );
  }

  torowFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('TOROW'),
      (range: SimpleRangeValue, ignore = 0, scanByCol = false) => {
        const m = toMatrixValues(range);
        const rows = m.length;
        const cols = m[0]?.length || 0;
        const items: unknown[] = [];
        if (scanByCol) {
          for (let c = 0; c < cols; c++) {
            for (let r = 0; r < rows; r++) items.push(m[r][c]);
          }
        } else {
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) items.push(m[r][c]);
          }
        }
        const filtered = items.filter((v) => {
          const isBlank = v === null || v === undefined || v === '';
          const isErr = v instanceof CellError;
          if (ignore === 1) return !isBlank;
          if (ignore === 2) return !isErr;
          if (ignore === 3) return !isBlank && !isErr;
          return true;
        });
        if (filtered.length === 0) return new CellError(ErrorType.NA);
        return SimpleRangeValue.onlyValues([filtered as any[]]);
      }
    );
  }

  wraprowsFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('WRAPROWS'),
      (range: SimpleRangeValue, wrapCount: number, padWith: unknown = new CellError(ErrorType.NA)) => {
        const count = Math.floor(wrapCount);
        if (count < 1) return new CellError(ErrorType.VALUE);
        const flat = toFlatValues(range);
        const out: unknown[][] = [];
        for (let i = 0; i < flat.length; i += count) {
          const slice = flat.slice(i, i + count);
          while (slice.length < count) slice.push(padWith);
          out.push(slice);
        }
        return SimpleRangeValue.onlyValues(out as any[][]);
      }
    );
  }

  wrapcolsFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('WRAPCOLS'),
      (range: SimpleRangeValue, wrapCount: number, padWith: unknown = new CellError(ErrorType.NA)) => {
        const count = Math.floor(wrapCount);
        if (count < 1) return new CellError(ErrorType.VALUE);
        const flat = toFlatValues(range);
        const cols = Math.ceil(flat.length / count);
        const out: unknown[][] = Array.from({ length: count }, () => Array(cols).fill(padWith));
        flat.forEach((v, idx) => {
          out[idx % count][Math.floor(idx / count)] = v;
        });
        return SimpleRangeValue.onlyValues(out as any[][]);
      }
    );
  }

  // --- Text Implementations ---
  concat(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('CONCAT'), (...args: unknown[]) =>
      args
        .flatMap(toFlatValues)
        .map((v) => (v === null || v === undefined ? '' : String(v)))
        .join('')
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

  textbeforeFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('TEXTBEFORE'),
      (
        text: string,
        delimiter: string,
        instanceNum = 1,
        matchMode = 0,
        matchEnd = 0,
        ifNotFound?: unknown
      ) => {
        const str = String(text ?? '');
        const delim = String(delimiter ?? '');
        if (!delim) return instanceNum < 0 ? str : '';
        const hay = matchMode === 1 ? str.toLowerCase() : str;
        const needle = matchMode === 1 ? delim.toLowerCase() : delim;
        const positions: number[] = [];
        let idx = hay.indexOf(needle);
        while (idx !== -1) {
          positions.push(idx);
          idx = hay.indexOf(needle, idx + Math.max(1, needle.length));
        }
        const n = Math.trunc(instanceNum);
        if (n === 0) return new CellError(ErrorType.VALUE);
        const targetPos = n > 0 ? positions[n - 1] : positions[positions.length + n];
        if (targetPos === undefined) {
          if (matchEnd === 1) return str;
          return (ifNotFound !== undefined ? ifNotFound : new CellError(ErrorType.NA)) as any;
        }
        return str.slice(0, targetPos);
      }
    );
  }

  textafterFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('TEXTAFTER'),
      (
        text: string,
        delimiter: string,
        instanceNum = 1,
        matchMode = 0,
        matchEnd = 0,
        ifNotFound?: unknown
      ) => {
        const str = String(text ?? '');
        const delim = String(delimiter ?? '');
        if (!delim) return instanceNum < 0 ? '' : str;
        const hay = matchMode === 1 ? str.toLowerCase() : str;
        const needle = matchMode === 1 ? delim.toLowerCase() : delim;
        const positions: number[] = [];
        let idx = hay.indexOf(needle);
        while (idx !== -1) {
          positions.push(idx);
          idx = hay.indexOf(needle, idx + Math.max(1, needle.length));
        }
        const n = Math.trunc(instanceNum);
        if (n === 0) return new CellError(ErrorType.VALUE);
        const targetPos = n > 0 ? positions[n - 1] : positions[positions.length + n];
        if (targetPos === undefined) {
          if (matchEnd === 1) return '';
          return (ifNotFound !== undefined ? ifNotFound : new CellError(ErrorType.NA)) as any;
        }
        return str.slice(targetPos + delim.length);
      }
    );
  }

  textsplitFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('TEXTSPLIT'),
      (
        text: string,
        colDelim?: unknown,
        rowDelim?: unknown,
        ignoreEmpty = false,
        matchMode = 0,
        padWith: unknown = new CellError(ErrorType.NA)
      ) => {
        const str = String(text ?? '');
        const rowDelims =
          rowDelim !== undefined && rowDelim !== null && rowDelim !== ''
            ? toFlatValues(rowDelim).map((d) => String(d))
            : [];
        const colDelims =
          colDelim !== undefined && colDelim !== null && colDelim !== ''
            ? toFlatValues(colDelim).map((d) => String(d))
            : [];

        const splitByDelims = (input: string, delims: string[]) => {
          if (delims.length === 0) return [input];
          const escaped = delims.map((d) => d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
          const rx = new RegExp(escaped, matchMode === 1 ? 'gi' : 'g');
          const parts = input.split(rx);
          return ignoreEmpty ? parts.filter((p) => p !== '') : parts;
        };

        const rawRows = splitByDelims(str, rowDelims);
        const grid = rawRows.map((r) => splitByDelims(r, colDelims));
        const maxCols = Math.max(1, ...grid.map((r) => r.length));
        const padded = grid.map((r) => {
          const copy: unknown[] = [...r];
          while (copy.length < maxCols) copy.push(padWith);
          return copy;
        });
        return SimpleRangeValue.onlyValues(padded as any[][]);
      }
    );
  }

  valuetotextFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('VALUETOTEXT'), (val: unknown, format = 0) => {
      const s = val === null || val === undefined ? '' : String(val);
      return format === 1 && typeof val === 'string' ? `"${s.replace(/"/g, '""')}"` : s;
    });
  }

  arraytotextFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('ARRAYTOTEXT'),
      (range: SimpleRangeValue, format = 0) => {
        const m = toMatrixValues(range);
        if (format === 1) {
          const rows = m.map((r) =>
            r.map((v) => (typeof v === 'string' ? `"${v}"` : String(v ?? ''))).join(',')
          );
          return `{${rows.join(';')}}`;
        }
        return m.flat().map((v) => String(v ?? '')).join(', ');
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

  numbervalueFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('NUMBERVALUE'),
      (text: string, decSep = '.', grpSep = ',') => callFjs('NUMBERVALUE', text, decSep, grpSep)
    );
  }

  dollarFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('DOLLAR'), (num: number, decimals = 2) =>
      callFjs('DOLLAR', num, decimals)
    );
  }

  fixedFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('FIXED'),
      (num: number, decimals = 2, noCommas = false) => callFjs('FIXED', num, decimals, noCommas)
    );
  }

  // --- Statistical Implementations ---
  averageifsFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('AVERAGEIFS'),
      (avgRange: SimpleRangeValue, ...criteriaPairs: unknown[]) => {
        const avgVals = avgRange.valuesFromTopLeftCorner().flat();
        const pairs: { range: unknown[]; criteria: unknown }[] = [];
        for (let i = 0; i < criteriaPairs.length; i += 2) {
          pairs.push({
            range: toFlatValues(criteriaPairs[i]),
            criteria: resolveCriteriaArg(criteriaPairs[i + 1]),
          });
        }
        let sum = 0;
        let count = 0;
        for (let idx = 0; idx < avgVals.length; idx++) {
          const val = avgVals[idx];
          if (typeof val !== 'number' || Number.isNaN(val)) continue;
          const allMatch = pairs.every((p) => evalCriteria(p.range[idx], p.criteria));
          if (allMatch) {
            sum += val;
            count++;
          }
        }
        return count === 0 ? new CellError(ErrorType.DIV_BY_ZERO) : sum / count;
      }
    );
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

  rankAvgFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('RANK.AVG'),
      (num: number, ref: SimpleRangeValue, order = 0) =>
        callFjs('RANKAVG', num, ref.valuesFromTopLeftCorner().flat(), order)
    );
  }

  modeFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('MODE'), (...args: unknown[]) => {
      const nums = toNumericFlat(args);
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

  modeMultFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('MODE.MULT'), (...args: unknown[]) => {
      const nums = toNumericFlat(args);
      if (nums.length === 0) return new CellError(ErrorType.NA);
      const counts = new Map<number, number>();
      let maxCount = 0;
      for (const n of nums) {
        const c = (counts.get(n) || 0) + 1;
        counts.set(n, c);
        if (c > maxCount) maxCount = c;
      }
      if (maxCount <= 1) return new CellError(ErrorType.NA);
      const modes: number[][] = [];
      for (const [val, count] of counts.entries()) {
        if (count === maxCount) modes.push([val]);
      }
      return SimpleRangeValue.onlyValues(modes);
    });
  }

  percentileIncFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('PERCENTILE.INC'),
      (range: SimpleRangeValue, k: number) =>
        callFjs('PERCENTILEINC', toNumericFlat([range]), k)
    );
  }

  percentileExcFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('PERCENTILE.EXC'),
      (range: SimpleRangeValue, k: number) =>
        callFjs('PERCENTILEEXC', toNumericFlat([range]), k)
    );
  }

  quartileIncFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('QUARTILE.INC'),
      (range: SimpleRangeValue, quart: number) =>
        callFjs('QUARTILEINC', toNumericFlat([range]), quart)
    );
  }

  quartileExcFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('QUARTILE.EXC'),
      (range: SimpleRangeValue, quart: number) =>
        callFjs('QUARTILEEXC', toNumericFlat([range]), quart)
    );
  }

  percentrankIncFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('PERCENTRANK.INC'),
      (range: SimpleRangeValue, x: number, sig = 3) =>
        callFjs('PERCENTRANKINC', toNumericFlat([range]), x, sig)
    );
  }

  percentrankExcFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('PERCENTRANK.EXC'),
      (range: SimpleRangeValue, x: number, sig = 3) =>
        callFjs('PERCENTRANKEXC', toNumericFlat([range]), x, sig)
    );
  }

  interceptFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('INTERCEPT'),
      (knownY: SimpleRangeValue, knownX: SimpleRangeValue) =>
        callFjs('INTERCEPT', toNumericFlat([knownY]), toNumericFlat([knownX]))
    );
  }

  forecastFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('FORECAST'),
      (x: number, knownY: SimpleRangeValue, knownX: SimpleRangeValue) =>
        callFjs('FORECAST', x, toNumericFlat([knownY]), toNumericFlat([knownX]))
    );
  }

  trendFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('TREND'),
      (
        knownY: SimpleRangeValue,
        knownX?: SimpleRangeValue,
        newX?: SimpleRangeValue,
        constant = true
      ) =>
        callFjs(
          'TREND',
          toNumericFlat([knownY]),
          knownX ? toNumericFlat([knownX]) : undefined,
          newX ? toNumericFlat([newX]) : undefined,
          constant
        )
    );
  }

  growthFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('GROWTH'),
      (
        knownY: SimpleRangeValue,
        knownX?: SimpleRangeValue,
        newX?: SimpleRangeValue,
        constant = true
      ) =>
        callFjs(
          'GROWTH',
          toNumericFlat([knownY]),
          knownX ? toNumericFlat([knownX]) : undefined,
          newX ? toNumericFlat([newX]) : undefined,
          constant
        )
    );
  }

  linestFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('LINEST'),
      (knownY: SimpleRangeValue, knownX?: SimpleRangeValue, constant = true, stats = false) => {
        const yVals = toNumericFlat([knownY]);
        const xVals = knownX ? toNumericFlat([knownX]) : yVals.map((_, i) => i + 1);
        const fit = solveOls1D(yVals, xVals, constant !== false, false);
        if (!fit) {
          return callFjs(
            'LINEST',
            yVals,
            knownX ? toNumericFlat([knownX]) : undefined,
            constant,
            stats
          );
        }
        if (!stats) {
          return SimpleRangeValue.onlyValues([[fit.slope, fit.intercept]]);
        }
        return SimpleRangeValue.onlyValues([
          [fit.slope, fit.intercept],
          [fit.seSlope, fit.seIntercept],
          [fit.r2, fit.seY],
          [fit.fStat, fit.df],
          [fit.ssReg, fit.ssRes],
        ]);
      }
    );
  }

  logestFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('LOGEST'),
      (knownY: SimpleRangeValue, knownX?: SimpleRangeValue, constant = true, stats = false) => {
        const yVals = toNumericFlat([knownY]);
        const xVals = knownX ? toNumericFlat([knownX]) : yVals.map((_, i) => i + 1);
        const fit = solveOls1D(yVals, xVals, constant !== false, true);
        if (!fit) return new CellError(ErrorType.NUM);
        if (!stats) {
          return SimpleRangeValue.onlyValues([[fit.slope, fit.intercept]]);
        }
        return SimpleRangeValue.onlyValues([
          [fit.slope, fit.intercept],
          [fit.seSlope, fit.seIntercept],
          [fit.r2, fit.seY],
          [fit.fStat, fit.df],
          [fit.ssReg, fit.ssRes],
        ]);
      }
    );
  }

  trimmeanFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('TRIMMEAN'),
      (range: SimpleRangeValue, percent: number) =>
        callFjs('TRIMMEAN', toNumericFlat([range]), percent)
    );
  }

  kurtFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('KURT'), (...args: unknown[]) =>
      callFjs('KURT', ...toNumericFlat(args))
    );
  }

  frequencyFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('FREQUENCY'),
      (dataRange: SimpleRangeValue, binsRange: SimpleRangeValue) =>
        callFjs('FREQUENCY', toNumericFlat([dataRange]), toNumericFlat([binsRange]))
    );
  }

  probFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('PROB'),
      (xRange: SimpleRangeValue, probRange: SimpleRangeValue, lower: number, upper?: number) =>
        callFjs('PROB', toNumericFlat([xRange]), toNumericFlat([probRange]), lower, upper)
    );
  }

  // --- Math, Engineering, Financial ---
  aggregateFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('AGGREGATE'),
      (fnNum: number, options: number, ...refs: unknown[]) => {
        const normalized = refs.map(sanitizeFlatOrMatrixForFjs);
        return callFjs('AGGREGATE', fnNum, options, ...normalized);
      }
    );
  }

  permutFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('PERMUT'), (n: number, k: number) =>
      callFjs('PERMUT', n, k)
    );
  }

  permutationaFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('PERMUTATIONA'),
      (n: number, k: number) => callFjs('PERMUTATIONA', n, k)
    );
  }

  ceilingMathFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('CEILING.MATH'),
      (num: number, sig?: number, mode?: number) => callFjs('CEILINGMATH', num, sig, mode)
    );
  }

  ceilingPreciseFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('CEILING.PRECISE'),
      (num: number, sig?: number) => callFjs('CEILINGPRECISE', num, sig)
    );
  }

  floorMathFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('FLOOR.MATH'),
      (num: number, sig?: number, mode?: number) => callFjs('FLOORMATH', num, sig, mode)
    );
  }

  floorPreciseFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('FLOOR.PRECISE'),
      (num: number, sig?: number) => callFjs('FLOORPRECISE', num, sig)
    );
  }

  munitFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('MUNIT'), (dim: number) =>
      callFjs('MUNIT', dim)
    );
  }

  gestepFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('GESTEP'),
      (num: number, step = 0) => callFjs('GESTEP', num, step)
    );
  }

  convertFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('CONVERT'),
      (num: number, fromUnit: string, toUnit: string) => callFjs('CONVERT', num, fromUnit, toUnit)
    );
  }

  irrFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('IRR'),
      (range: SimpleRangeValue, guess = 0.1) => {
        const nums = toNumericFlat([range]);
        if (nums.length < 2) return new CellError(ErrorType.NUM);
        return callFjs('IRR', nums, guess);
      }
    );
  }

  xirrFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('XIRR'),
      (valuesRange: SimpleRangeValue, datesRange: SimpleRangeValue, guess = 0.1) => {
        const vals = toNumericFlat([valuesRange]);
        const dates = datesRange
          .valuesFromTopLeftCorner()
          .flat()
          .map(excelSerialToDate);
        if (vals.length < 2 || vals.length !== dates.length) return new CellError(ErrorType.VALUE);
        return callFjs('XIRR', vals, dates, guess);
      }
    );
  }

  accrintFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('ACCRINT'),
      (
        issue: number,
        firstInterest: number,
        settlement: number,
        rate: number,
        par: number,
        frequency: number,
        basis = 0
      ) =>
        callFjs(
          'ACCRINT',
          excelSerialToDate(issue),
          excelSerialToDate(firstInterest),
          excelSerialToDate(settlement),
          rate,
          par,
          frequency,
          basis
        )
    );
  }

  discFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('DISC'),
      (settlement: number, maturity: number, pr: number, redemption: number, basis = 0) =>
        callFjs(
          'DISC',
          excelSerialToDate(settlement),
          excelSerialToDate(maturity),
          pr,
          redemption,
          basis
        )
    );
  }

  coupdaysFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('COUPDAYS'),
      (settlement: number, maturity: number, frequency: number, basis = 0) =>
        callFjs(
          'COUPDAYS',
          excelSerialToDate(settlement),
          excelSerialToDate(maturity),
          frequency,
          basis
        )
    );
  }

  pricediscFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('PRICEDISC'),
      (settlement: number, maturity: number, discount: number, redemption: number, basis = 0) =>
        callFjs(
          'PRICEDISC',
          excelSerialToDate(settlement),
          excelSerialToDate(maturity),
          discount,
          redemption,
          basis
        )
    );
  }

  // --- Database Implementations ---
  dbFn(ast: any, state: any) {
    const fnName = String(ast?.procedureName || 'DSUM').toUpperCase();
    return this.runFunction(
      ast.args,
      state,
      this.metadata(fnName),
      (database: SimpleRangeValue, field: unknown, criteria: SimpleRangeValue): any => {
        const db = toMatrixValues(database);
        const cr = toMatrixValues(criteria);
        if (db.length < 2 || cr.length < 2) return new CellError(ErrorType.VALUE);

        const dbHeaders = db[0].map((h) => String(h ?? '').trim().toLowerCase());
        let fieldCol = -1;
        if (typeof field === 'number' && Number.isFinite(field)) {
          fieldCol = Math.trunc(field) - 1;
        } else if (typeof field === 'string') {
          fieldCol = dbHeaders.indexOf(field.trim().toLowerCase());
        }
        if (fieldCol < 0 || fieldCol >= dbHeaders.length) {
          return new CellError(ErrorType.VALUE);
        }

        const crHeaders = cr[0].map((h) => String(h ?? '').trim().toLowerCase());
        const crColToDbCol = crHeaders.map((h) => dbHeaders.indexOf(h));
        const crRows = cr.slice(1);

        const matchedRows = db.slice(1).filter((row) =>
          crRows.some((critRow) => {
            let hasAnyCriterion = false;
            for (let c = 0; c < crHeaders.length; c++) {
              const critVal = critRow[c];
              if (isBlankCellVal(critVal)) continue;
              hasAnyCriterion = true;
              const targetCol = crColToDbCol[c];
              if (targetCol === -1) return false;
              if (!evalCriteria(row[targetCol], critVal)) return false;
            }
            return hasAnyCriterion || crRows.length === 1;
          })
        );

        const fieldVals = matchedRows.map((r) => r[fieldCol]);
        const nums = fieldVals.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

        switch (fnName) {
          case 'DSUM':
            return nums.reduce((acc, n) => acc + n, 0);
          case 'DAVERAGE':
            return nums.length === 0
              ? new CellError(ErrorType.DIV_BY_ZERO)
              : nums.reduce((acc, n) => acc + n, 0) / nums.length;
          case 'DCOUNT':
            return nums.length;
          case 'DCOUNTA':
            return fieldVals.filter((v) => !isBlankCellVal(v)).length;
          case 'DGET':
            if (matchedRows.length === 0) return new CellError(ErrorType.VALUE);
            if (matchedRows.length > 1) return new CellError(ErrorType.NUM);
            return matchedRows[0][fieldCol] ?? '';
          case 'DMAX':
            return nums.length === 0 ? 0 : Math.max(...nums);
          case 'DMIN':
            return nums.length === 0 ? 0 : Math.min(...nums);
          case 'DPRODUCT':
            return nums.length === 0 ? 0 : nums.reduce((acc, n) => acc * n, 1);
          case 'DVAR':
          case 'DVARP':
          case 'DSTDEV':
          case 'DSTDEVP': {
            const isPop = fnName.endsWith('P');
            const minCount = isPop ? 1 : 2;
            if (nums.length < minCount) return new CellError(ErrorType.DIV_BY_ZERO);
            const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
            const ss = nums.reduce((a, b) => a + (b - mean) ** 2, 0);
            const variance = ss / (isPop ? nums.length : nums.length - 1);
            return fnName.startsWith('DVAR') ? variance : Math.sqrt(variance);
          }
          default:
            return new CellError(ErrorType.NAME);
        }
      }
    );
  }

  // --- Information Implementations ---
  nFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('N'), (val: unknown) => {
      if (val instanceof CellError) return val;
      if (typeof val === 'number') return val;
      if (typeof val === 'boolean') return val ? 1 : 0;
      return 0;
    });
  }

  typeFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('TYPE'), (val: unknown) => {
      if (val instanceof CellError) return 16;
      if (val instanceof SimpleRangeValue) return 64;
      if (typeof val === 'number') return 1;
      if (typeof val === 'string') return 2;
      if (typeof val === 'boolean') return 4;
      return 1;
    });
  }

  errorTypeFn(ast: any, state: any) {
    if (!ast?.args || ast.args.length !== 1) {
      return new CellError(ErrorType.NA);
    }
    const rawVal = this.evaluateAst(ast.args[0], state);
    const val = rawVal instanceof SimpleRangeValue ? rawVal.valuesFromTopLeftCorner().flat()[0] : rawVal;
    if (val instanceof CellError) {
      return mapErrorTypeToCode(val.type);
    }
    if (typeof val === 'object' && val !== null && 'type' in val) {
      return mapErrorTypeToCode((val as any).type);
    }
    return new CellError(ErrorType.NA);
  }
}

const pluginTranslations: Record<string, string> = {};
Object.keys(LatticeExcelPlugin.implementedFunctions).forEach((fn) => {
  pluginTranslations[fn] = fn;
});

try {
  HyperFormula.registerFunctionPlugin(LatticeExcelPlugin, {
    enGB: pluginTranslations,
  });
} catch {
  // Plugin may already be registered across HMR reloads
}

// Initialize HyperFormula instance
hfInstance = HyperFormula.buildEmpty({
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

export const getSupportedFormulaNames = (): string[] =>
  hfInstance.getRegisteredFunctionNames().slice().sort();

// --- HELPERS ---

const splitTopLevelArgs = (inner: string): string[] => {
  if (!inner.trim()) return [];
  const args: string[] = [];
  let current = '';
  let depth = 0;
  let inQuotes = false;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === '"') {
      if (inQuotes && inner[i + 1] === '"') {
        current += '""';
        i++;
        continue;
      }
      inQuotes = !inQuotes;
      current += ch;
    } else if (!inQuotes) {
      if (ch === '(') depth++;
      else if (ch === ')' && depth > 0) depth--;
      else if (ch === ',' && depth === 0) {
        args.push(current);
        current = '';
        continue;
      }
      current += ch;
    } else {
      current += ch;
    }
  }
  args.push(current);
  return args;
};

const normalizeOffsetFormulaForHF = (formula: string): string => {
  if (!formula.startsWith('=') || !/offset\s*\(/i.test(formula)) return formula;
  let out = '';
  let i = 0;
  let inQuotes = false;

  while (i < formula.length) {
    const ch = formula[i];
    if (ch === '"') {
      if (inQuotes && formula[i + 1] === '"') {
        out += '""';
        i += 2;
        continue;
      }
      inQuotes = !inQuotes;
      out += ch;
      i++;
      continue;
    }

    if (!inQuotes) {
      const rest = formula.slice(i);
      const prevChar = i > 0 ? formula[i - 1] : '';
      if (!/[A-Z0-9_.]/i.test(prevChar)) {
        const offsetMatch = rest.match(/^OFFSET\s*\(/i);
        if (offsetMatch) {
          const openIdx = i + offsetMatch[0].length - 1;
          let depth = 1;
          let scan = openIdx + 1;
          let argQuotes = false;
          while (scan < formula.length && depth > 0) {
            const c = formula[scan];
            if (c === '"') {
              if (argQuotes && formula[scan + 1] === '"') {
                scan += 2;
                continue;
              }
              argQuotes = !argQuotes;
            } else if (!argQuotes) {
              if (c === '(') depth++;
              else if (c === ')') depth--;
            }
            scan++;
          }
          if (depth === 0) {
            const inner = formula.slice(openIdx + 1, scan - 1);
            const rawArgs = splitTopLevelArgs(inner);
            if (rawArgs.length < 3) {
              out += '#VALUE!';
              i = scan;
              continue;
            }
            const normalizedArgs = rawArgs.map((arg) =>
              /offset\s*\(/i.test(arg) ? normalizeOffsetFormulaForHF('=' + arg).slice(1) : arg
            );
            const refTrimmed = normalizedArgs[0].trim();
            const rangeMatch = refTrimmed.match(
              /^((?:(?:'(?:''|[^'])*'|[A-Za-z0-9_]+)!))?(\$?[A-Z]+\$?\d+):(\$?[A-Z]+\$?\d+)$/i
            );
            if (rangeMatch) {
              const sheetPrefix = rangeMatch[1] || '';
              const startCoords = parseCellId(rangeMatch[2].replace(/\$/g, '').toUpperCase());
              const endCoords = parseCellId(rangeMatch[3].replace(/\$/g, '').toUpperCase());
              if (startCoords && endCoords) {
                const minCol = Math.min(startCoords.col, endCoords.col);
                const minRow = Math.min(startCoords.row, endCoords.row);
                const maxCol = Math.max(startCoords.col, endCoords.col);
                const maxRow = Math.max(startCoords.row, endCoords.row);
                const topLeftRef = `${sheetPrefix}${getCellId(minCol, minRow)}`;
                normalizedArgs[0] = topLeftRef;
                if (normalizedArgs.length === 3) {
                  normalizedArgs.push(String(maxRow - minRow + 1), String(maxCol - minCol + 1));
                } else if (normalizedArgs.length === 4) {
                  normalizedArgs.push(String(maxCol - minCol + 1));
                }
              }
            }
            out += `OFFSET(${normalizedArgs.join(',')})`;
            i = scan;
            continue;
          }
        }
      }
    }

    out += ch;
    i++;
  }

  return out;
};

const normalizeHfInputValue = (raw: string): string | number | boolean | null => {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  if (raw.startsWith('=')) return normalizeOffsetFormulaForHF(raw);
  if (trimmed.toUpperCase() === 'TRUE') return true;
  if (trimmed.toUpperCase() === 'FALSE') return false;
  const num = Number(trimmed);
  return Number.isNaN(num) ? raw : num;
};

export const getSheetId = (sheetName: string): number => {
  const name = sheetName || 'Sheet1';

  // 1. Check local cache first
  if (sheetIdMap.has(name)) {
    const cachedId = sheetIdMap.get(name);
    if (cachedId !== undefined && hfInstance.doesSheetExist(name)) {
      return cachedId;
    } else {
      sheetIdMap.delete(name);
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

  // 4. Fallback: Return any valid sheet ID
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
    console.error('HF: Critical failure to create fallback sheet', e);
  }

  return 0;
};

// --- CORE EVALUATOR ---

export const renameSheetInHF = (oldName: string, newName: string) => {
  if (!oldName || !newName || oldName === newName) return;
  try {
    if (!hfInstance.doesSheetExist(oldName) || hfInstance.doesSheetExist(newName)) return;
    const sheetId = hfInstance.getSheetId(oldName);
    if (sheetId === undefined) return;
    hfInstance.renameSheet(sheetId, newName);
    sheetIdMap.delete(oldName);
    sheetIdMap.set(newName, sheetId);
  } catch (e) {
    console.warn(`HF rename failed (${oldName} -> ${newName}):`, e);
  }
};

export const deleteSheetInHF = (sheetName: string) => {
  if (!sheetName) return;
  try {
    if (!hfInstance.doesSheetExist(sheetName)) return;
    const sheetId = hfInstance.getSheetId(sheetName);
    if (sheetId === undefined) return;
    hfInstance.removeSheet(sheetId);
    sheetIdMap.delete(sheetName);
  } catch (e) {
    console.warn(`HF delete failed (${sheetName}):`, e);
  }
};

export const syncWorkbookToHyperFormula = (
  sheets: Array<{ name: string; cells: Record<CellId, CellData> }>,
  options: { clearRemovedSheets?: boolean; clearSheetContents?: boolean } = {}
) => {
  if (!Array.isArray(sheets)) return;
  try {
    hfInstance.batch(() => {
      if (options.clearRemovedSheets) {
        const activeNames = new Set(sheets.map((s) => s.name));
        for (const existing of hfInstance.getSheetNames()) {
          if (!activeNames.has(existing)) {
            deleteSheetInHF(existing);
          }
        }
      }

      for (const sheet of sheets) {
        const sheetId = getSheetId(sheet.name);
        if (options.clearSheetContents) {
          hfInstance.clearSheet(sheetId);
        }
        const entries = Object.entries(sheet.cells || {});
        for (const [id, cellData] of entries) {
          const coords = parseCellId(id);
          if (!coords) continue;
          const val = normalizeHfInputValue(cellData?.raw ?? '');
          if (val !== null) {
            hfInstance.setCellContents({ sheet: sheetId, col: coords.col, row: coords.row }, [[val]]);
          }
        }
      }
    });
  } catch (e) {
    console.error('HF workbook sync failed:', e);
  }
};

export const syncHyperFormula = (cells: Record<CellId, CellData>, sheetName: string) => {
  syncWorkbookToHyperFormula([{ name: sheetName, cells }], { clearSheetContents: true });
};

export const updateCellInHF = (id: string, raw: string, sheetName: string) => {
  const sheetId = getSheetId(sheetName);
  const coords = parseCellId(id);
  if (!coords) return;

  try {
    const val = normalizeHfInputValue(raw);

    if (sheetId === undefined || sheetId === null) {
      console.error(`HF: Invalid sheetId for ${sheetName}`);
      return;
    }

    hfInstance.setCellContents({ sheet: sheetId, col: coords.col, row: coords.row }, [[val]]);
  } catch (e) {
    console.error('HF Update Error', e);
  }
};

export const getCellValueFromHF = (id: string, sheetName: string): string => {
  const sheetId = getSheetId(sheetName);
  const coords = parseCellId(id);
  if (!coords) return '';

  try {
    if (sheetId === undefined) return '#ERR';

    const val = hfInstance.getCellValue({ sheet: sheetId, col: coords.col, row: coords.row });
    if (val instanceof Error) return val.message;
    if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
    if (typeof val === 'object' && val !== null && 'value' in val) {
      return String((val as any).value);
    }
    if (val === undefined || val === null) return '';
    return String(val);
  } catch {
    return '#ERR';
  }
};

// Maintain compatibility with existing App signature
export const evaluateFormula = (
  formula: string,
  _cells: Record<CellId, CellData>,
  currentCellId?: string,
  sheetName: string = 'Sheet1'
): string => {
  if (!formula.startsWith('=')) return formula;

  if (currentCellId) {
    updateCellInHF(currentCellId, formula, sheetName);
    return getCellValueFromHF(currentCellId, sheetName);
  }

  return '#ERR';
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
  const balanced = openCount > 0 ? formula + ')'.repeat(openCount) : formula;
  const normalized = normalizeOffsetFormulaForHF(balanced);

  try {
    const sheetId = getSheetId(sheetName);
    const result = hfInstance.calculateFormula(normalized, sheetId);
    if (result === undefined || result === null) return { value: '', isError: false };
    if (Array.isArray(result)) {
      const flat = result.flat();
      return { value: flat.slice(0, 5).join(', ') + (flat.length > 5 ? '...' : ''), isError: false };
    }
    if (typeof result === 'object' && 'type' in (result as any)) {
      const trimmed = formula.trim();
      if (/\(\s*\)\s*$/.test(trimmed) || /[=(,;+\-*/^&<>:]\s*$/.test(trimmed)) {
        return null;
      }
      return { value: String((result as any).value || '#ERR'), isError: true };
    }
    if (typeof result === 'boolean') return { value: result ? 'TRUE' : 'FALSE', isError: false };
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
      t = num % 26;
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

  // Tokenize quoted string literals cleanly so string text is never shifted
  const refRegex = /(^|[^A-Z0-9_.])(\$?)([A-Z]+)(\$?)([0-9]+)(?![A-Z0-9_(])/g;
  const segments = formula.split(/("(?:[^"]|"")*")/);

  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1) return seg; // Quoted string literal
      return seg.replace(refRegex, (_match, prefix, colAbs, colStr, rowAbs, rowStr) => {
        let col = charToNum(colStr);
        let row = parseInt(rowStr, 10) - 1;

        if (!colAbs) col += cDelta;
        if (!rowAbs) row += rDelta;

        if (col < 0 || row < 0) return `${prefix}#REF!`;

        return `${prefix}${colAbs || ''}${numToChar(col)}${rowAbs || ''}${row + 1}`;
      });
    })
    .join('');
};
