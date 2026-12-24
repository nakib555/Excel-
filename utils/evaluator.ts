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
import { CellData, CellId, NamedRange, PivotSummaryMeta } from '../types';
import { expandBoundsWithMerges, getCellId, numToChar, parseCellId } from './helpers';

export const IMAGE_CELL_MARKER_PREFIX = '__LATTICE_IMAGE__';

export interface ParsedImageCell {
  url: string;
  alt: string;
  sizing: number;
  width?: number;
  height?: number;
}

export const parseImageCellValue = (val: string | undefined | null): ParsedImageCell | null => {
  if (!val || typeof val !== 'string' || !val.startsWith(IMAGE_CELL_MARKER_PREFIX)) return null;
  try {
    const parsed = JSON.parse(val.slice(IMAGE_CELL_MARKER_PREFIX.length));
    if (parsed && typeof parsed.url === 'string') {
      return {
        url: parsed.url,
        alt: typeof parsed.alt === 'string' ? parsed.alt : '',
        sizing: typeof parsed.sizing === 'number' ? parsed.sizing : 0,
        width: typeof parsed.width === 'number' ? parsed.width : undefined,
        height: typeof parsed.height === 'number' ? parsed.height : undefined,
      };
    }
  } catch {
    return null;
  }
  return null;
};

const normalizeRangeValue = (v: unknown): unknown =>
  v === undefined || typeof v === 'symbol' ? null : v;

const toFlatValues = (arg: unknown): unknown[] => {
  if (arg instanceof SimpleRangeValue) {
    return arg.valuesFromTopLeftCorner().flat().map(normalizeRangeValue);
  }
  return [normalizeRangeValue(arg)];
};

const toMatrixValues = (arg: unknown): unknown[][] => {
  if (arg instanceof SimpleRangeValue) {
    return arg.data.map((row) => row.map(normalizeRangeValue));
  }
  return [[normalizeRangeValue(arg)]];
};

const toFiniteNumberOrNaN = (val: unknown): number => {
  if (val === null || val === undefined || typeof val === 'symbol' || typeof val === 'object') {
    return NaN;
  }
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (typeof val === 'string' && val.trim() === '') return NaN;
  const n = Number(val);
  return Number.isFinite(n) ? n : NaN;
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
      const lhsNum = typeof cellVal === 'number' ? cellVal : toFiniteNumberOrNaN(cellVal);
      const isLhsNum = cellVal !== '' && cellVal !== null && cellVal !== undefined && typeof cellVal !== 'symbol' && !Number.isNaN(lhsNum);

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

// --- MATRIX, SECURITY & UTILITY HELPERS ---

const toNumericMatrix = (arg: unknown): number[][] | CellError => {
  const mat = toMatrixValues(arg);
  if (mat.length === 0 || mat[0].length === 0) return new CellError(ErrorType.VALUE);
  const out: number[][] = [];
  for (const row of mat) {
    const numRow: number[] = [];
    for (const val of row) {
      if (val instanceof CellError) return val;
      if (typeof val !== 'number' || !Number.isFinite(val)) {
        return new CellError(ErrorType.VALUE);
      }
      numRow.push(val);
    }
    out.push(numRow);
  }
  return out;
};

const computeDeterminant = (matrix: number[][]): number => {
  const n = matrix.length;
  if (n === 1) return matrix[0][0];
  if (n === 2) return matrix[0][0] * matrix[1][1] - matrix[0][1] * matrix[1][0];
  const a = matrix.map((r) => r.slice());
  let det = 1;
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let r = i + 1; r < n; r++) {
      if (Math.abs(a[r][i]) > Math.abs(a[pivot][i])) pivot = r;
    }
    if (Math.abs(a[pivot][i]) < 1e-14) return 0;
    if (pivot !== i) {
      [a[i], a[pivot]] = [a[pivot], a[i]];
      det = -det;
    }
    det *= a[i][i];
    for (let r = i + 1; r < n; r++) {
      const factor = a[r][i] / a[i][i];
      for (let c = i + 1; c < n; c++) {
        a[r][c] -= factor * a[i][c];
      }
    }
  }
  return det;
};

const computeInverseMatrix = (matrix: number[][]): number[][] | null => {
  const n = matrix.length;
  const aug = matrix.map((row, i) => {
    const idRow = new Array(n).fill(0);
    idRow[i] = 1;
    return [...row, ...idRow];
  });
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let r = i + 1; r < n; r++) {
      if (Math.abs(aug[r][i]) > Math.abs(aug[pivot][i])) pivot = r;
    }
    if (Math.abs(aug[pivot][i]) < 1e-12) return null;
    if (pivot !== i) {
      [aug[i], aug[pivot]] = [aug[pivot], aug[i]];
    }
    const diag = aug[i][i];
    for (let c = 0; c < 2 * n; c++) aug[i][c] /= diag;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const factor = aug[r][i];
      if (factor === 0) continue;
      for (let c = 0; c < 2 * n; c++) {
        aug[r][c] -= factor * aug[i][c];
      }
    }
  }
  return aug.map((row) => row.slice(n).map((v) => (Math.abs(v) < 1e-15 ? 0 : v)));
};

const parseSerialYMD = (serial: unknown): { year: number; month: number; day: number; serial: number } | null => {
  const d = excelSerialToDate(serial);
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return null;
  const trunc = Math.round(d.getTime() / 86400000) + 25569;
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    serial: trunc,
  };
};

const ymdToExcelSerial = (year: number, month: number, day: number): number =>
  Math.round(Date.UTC(year, month - 1, day) / 86400000) + 25569;

const daysInMonthCal = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

const addMonthsEom = (
  year: number,
  month: number,
  day: number,
  deltaMonths: number,
  keepEom: boolean
): { year: number; month: number; day: number; serial: number } => {
  const totalMonths = year * 12 + (month - 1) + deltaMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = ((totalMonths % 12) + 12) % 12 + 1;
  const maxDay = daysInMonthCal(nextYear, nextMonth);
  const nextDay = keepEom ? maxDay : Math.min(day, maxDay);
  return {
    year: nextYear,
    month: nextMonth,
    day: nextDay,
    serial: ymdToExcelSerial(nextYear, nextMonth, nextDay),
  };
};

const daysBetweenWithBasis = (startSerial: number, endSerial: number, basis: number): number => {
  const s = parseSerialYMD(startSerial);
  const e = parseSerialYMD(endSerial);
  if (!s || !e) return NaN;
  if (basis === 0) {
    let d1 = s.day;
    let d2 = e.day;
    const isFeb1Eom = s.month === 2 && s.day === daysInMonthCal(s.year, 2);
    const isFeb2Eom = e.month === 2 && e.day === daysInMonthCal(e.year, 2);
    if (isFeb1Eom && isFeb2Eom) d2 = 30;
    if (isFeb1Eom) d1 = 30;
    if (d1 === 31) d1 = 30;
    if (d2 === 31 && d1 === 30) d2 = 30;
    return (e.year - s.year) * 360 + (e.month - s.month) * 30 + (d2 - d1);
  }
  if (basis === 4) {
    const d1 = s.day === 31 ? 30 : s.day;
    const d2 = e.day === 31 ? 30 : e.day;
    return (e.year - s.year) * 360 + (e.month - s.month) * 30 + (d2 - d1);
  }
  return e.serial - s.serial;
};

const isLeapYearCal = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

const annualBasisLength = (startSerial: number, endSerial: number, basis: number): number => {
  if (basis === 0 || basis === 2 || basis === 4) return 360;
  if (basis === 3) return 365;
  const s = parseSerialYMD(startSerial);
  const e = parseSerialYMD(endSerial);
  if (!s || !e) return 365;
  if (s.year === e.year) return isLeapYearCal(s.year) ? 366 : 365;
  const sameDayOrBefore = e.month < s.month || (e.month === s.month && e.day <= s.day);
  if (e.year === s.year + 1 && sameDayOrBefore) {
    const feb29InStart = isLeapYearCal(s.year) && (s.month < 2 || (s.month === 2 && s.day <= 29));
    const feb29InEnd = isLeapYearCal(e.year) && (e.month > 2 || (e.month === 2 && e.day >= 29));
    return feb29InStart || feb29InEnd ? 366 : 365;
  }
  let totalYearDays = 0;
  const span = e.year - s.year + 1;
  for (let y = s.year; y <= e.year; y++) totalYearDays += isLeapYearCal(y) ? 366 : 365;
  return totalYearDays / span;
};

const yearFracBasis = (startSerial: number, endSerial: number, basis: number): number => {
  const num = daysBetweenWithBasis(startSerial, endSerial, basis);
  const den = annualBasisLength(startSerial, endSerial, basis);
  return num / den;
};

const computeCouponSchedule = (
  settlementSerial: number,
  maturitySerial: number,
  frequency: number,
  basis: number
): {
  pcd: number;
  ncd: number;
  coupNum: number;
  coupDays: number;
  coupDayBS: number;
  coupDaysNC: number;
} | CellError => {
  const s = parseSerialYMD(settlementSerial);
  const m = parseSerialYMD(maturitySerial);
  const freq = Math.trunc(frequency);
  const b = Math.trunc(basis);
  if (!s || !m || ![1, 2, 4].includes(freq) || b < 0 || b > 4 || s.serial >= m.serial) {
    return new CellError(ErrorType.NUM);
  }
  const step = 12 / freq;
  const isMatEom = m.day === daysInMonthCal(m.year, m.month);
  let k = 0;
  let ncd = m;
  let pcd = m;
  while (k < 2000) {
    k++;
    const cand = addMonthsEom(m.year, m.month, m.day, -k * step, isMatEom);
    if (cand.serial <= s.serial) {
      pcd = cand;
      break;
    }
    ncd = cand;
  }
  const coupNum = k;
  const coupDayBS = daysBetweenWithBasis(pcd.serial, s.serial, b);
  let coupDays: number;
  let coupDaysNC: number;
  if (b === 0 || b === 4) {
    coupDays = 360 / freq;
    coupDaysNC = Math.max(0, coupDays - coupDayBS);
  } else if (b === 1) {
    coupDays = ncd.serial - pcd.serial;
    coupDaysNC = ncd.serial - s.serial;
  } else if (b === 2) {
    coupDays = 360 / freq;
    coupDaysNC = ncd.serial - s.serial;
  } else {
    coupDays = 365 / freq;
    coupDaysNC = ncd.serial - s.serial;
  }
  return {
    pcd: pcd.serial,
    ncd: ncd.serial,
    coupNum,
    coupDays,
    coupDayBS,
    coupDaysNC,
  };
};

const computeBondPrice = (
  settlement: number,
  maturity: number,
  rate: number,
  yld: number,
  redemption: number,
  frequency: number,
  basis: number
): number | CellError => {
  if (rate < 0 || yld < 0 || redemption <= 0) return new CellError(ErrorType.NUM);
  const sched = computeCouponSchedule(settlement, maturity, frequency, basis);
  if (sched instanceof CellError) return sched;
  const freq = Math.trunc(frequency);
  const { coupNum: n, coupDays: e, coupDayBS: a, coupDaysNC: dsc } = sched;
  const c = (100 * rate) / freq;
  const yFactor = 1 + yld / freq;
  if (yFactor <= 0) return new CellError(ErrorType.NUM);

  if (n === 1) {
    const pv = (redemption + c) / (1 + (yld / freq) * (dsc / e));
    return pv - c * (a / e);
  }
  let price = redemption / Math.pow(yFactor, n - 1 + dsc / e);
  for (let k = 1; k <= n; k++) {
    price += c / Math.pow(yFactor, k - 1 + dsc / e);
  }
  return price - c * (a / e);
};

// --- Odd-Coupon Bond & Holt-Winters ETS Helpers ---
const aggregateSeriesValues = (vals: number[], method: number): number => {
  if (vals.length === 0) return NaN;
  const m = Math.trunc(method);
  switch (m) {
    case 2: // COUNT
    case 3: // COUNTA
      return vals.length;
    case 4: // MAX
      return Math.max(...vals);
    case 5: { // MEDIAN
      const s = vals.slice().sort((a, b) => a - b);
      const mid = Math.floor(s.length / 2);
      return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
    }
    case 6: // MIN
      return Math.min(...vals);
    case 7: // SUM
      return vals.reduce((acc, v) => acc + v, 0);
    case 1: // AVERAGE (default)
    default:
      return vals.reduce((acc, v) => acc + v, 0) / vals.length;
  }
};

const prepareEtsSeries = (
  valuesRaw: unknown[],
  timelineRaw: unknown[],
  dataCompletion = 1,
  aggregation = 1
): { times: number[]; values: number[]; step: number } | CellError => {
  if (valuesRaw.length !== timelineRaw.length || valuesRaw.length < 2) {
    return new CellError(ErrorType.NUM);
  }
  const agg = Math.trunc(aggregation);
  const comp = Math.trunc(dataCompletion);
  if (agg < 1 || agg > 7 || (comp !== 0 && comp !== 1)) {
    return new CellError(ErrorType.NUM);
  }
  const buckets = new Map<number, number[]>();
  for (let i = 0; i < valuesRaw.length; i++) {
    const rawT = timelineRaw[i];
    const rawV = valuesRaw[i];
    if (rawT instanceof CellError) return rawT;
    if (rawV instanceof CellError) return rawV;
    const t = toFiniteNumberOrNaN(rawT);
    const v = toFiniteNumberOrNaN(rawV);
    if (!Number.isFinite(t) || !Number.isFinite(v)) continue;
    const arr = buckets.get(t) || [];
    arr.push(v);
    buckets.set(t, arr);
  }
  const sortedTimes = Array.from(buckets.keys()).sort((a, b) => a - b);
  if (sortedTimes.length < 2) return new CellError(ErrorType.NUM);

  // Determine canonical step size from median positive difference
  const diffs: number[] = [];
  for (let i = 1; i < sortedTimes.length; i++) {
    const d = sortedTimes[i] - sortedTimes[i - 1];
    if (d > 0) diffs.push(d);
  }
  diffs.sort((a, b) => a - b);
  const step = diffs[Math.floor(diffs.length / 2)];
  if (!Number.isFinite(step) || step <= 0) return new CellError(ErrorType.NUM);

  const times: number[] = [];
  const values: number[] = [];
  const knownIdx: number[] = [];

  const start = sortedTimes[0];
  const end = sortedTimes[sortedTimes.length - 1];
  const expectedCount = Math.round((end - start) / step) + 1;
  if (expectedCount > 5000) {
    // Fallback to raw sorted series for irregular/wide timelines
    for (const t of sortedTimes) {
      times.push(t);
      values.push(aggregateSeriesValues(buckets.get(t)!, agg));
    }
    return { times, values, step };
  }

  // Bucket observations onto uniform grid
  const grid = new Map<number, number[]>();
  for (const t of sortedTimes) {
    const idx = Math.round((t - start) / step);
    const arr = grid.get(idx) || [];
    arr.push(...buckets.get(t)!);
    grid.set(idx, arr);
  }

  for (let idx = 0; idx < expectedCount; idx++) {
    times.push(start + idx * step);
    const arr = grid.get(idx);
    if (arr && arr.length > 0) {
      values.push(aggregateSeriesValues(arr, agg));
      knownIdx.push(idx);
    } else {
      values.push(comp === 0 ? 0 : NaN);
    }
  }

  if (comp === 1) {
    // Linear interpolation for missing interior points
    for (let k = 0; k < knownIdx.length - 1; k++) {
      const i0 = knownIdx[k];
      const i1 = knownIdx[k + 1];
      if (i1 - i0 > 1) {
        const v0 = values[i0];
        const v1 = values[i1];
        for (let j = i0 + 1; j < i1; j++) {
          values[j] = v0 + ((v1 - v0) * (j - i0)) / (i1 - i0);
        }
      }
    }
  }

  return { times, values, step };
};

const detectEtsSeasonality = (values: number[]): number => {
  const n = values.length;
  if (n < 6) return 0;
  // Detrend via simple linear regression
  let sumX = 0;
  let sumY = 0;
  let sumXX = 0;
  let sumXY = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXX += i * i;
    sumXY += i * values[i];
  }
  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;
  const detrended = values.map((v, i) => v - (intercept + slope * i));
  const mean = detrended.reduce((a, b) => a + b, 0) / n;
  let varSum = 0;
  for (let i = 0; i < n; i++) varSum += (detrended[i] - mean) ** 2;
  if (varSum <= 1e-12) return 0;

  const maxLag = Math.min(Math.floor(n / 2), 64);
  let bestLag = 0;
  let bestAcf = 0;
  for (let lag = 2; lag <= maxLag; lag++) {
    let cov = 0;
    for (let i = 0; i < n - lag; i++) {
      cov += (detrended[i] - mean) * (detrended[i + lag] - mean);
    }
    const acf = cov / varSum;
    if (acf > bestAcf) {
      bestAcf = acf;
      bestLag = lag;
    }
  }
  return bestAcf >= 0.3 ? bestLag : 0;
};

interface EtsFitMetrics {
  forecast: number;
  alpha: number;
  beta: number;
  gamma: number;
  mae: number;
  rmse: number;
  smape: number;
  mase: number;
}

const normSInv = (p: number): number => {
  // Acklam's rational approximation for standard normal inverse CDF
  if (p <= 0 || p >= 1) return NaN;
  const a1 = -3.969683028665376e1;
  const a2 = 2.209460984245205e2;
  const a3 = -2.759285104469687e2;
  const a4 = 1.38357751867269e2;
  const a5 = -3.066479806614716e1;
  const a6 = 2.506628277459239;
  const b1 = -5.447609879822406e1;
  const b2 = 1.615858368580409e2;
  const b3 = -1.556989798598866e2;
  const b4 = 6.680131188771972e1;
  const b5 = -1.328068155288572e1;
  const c1 = -7.784894002430293e-3;
  const c2 = -3.223964580411365e-1;
  const c3 = -2.400758277161838;
  const c4 = -2.549732539343734;
  const c5 = 4.374664141464968;
  const c6 = 2.938163982698783;
  const d1 = 7.784695709041462e-3;
  const d2 = 3.224671290700398e-1;
  const d3 = 2.445134137142996;
  const d4 = 3.754408661907416;
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c1 * q + c2) * q + c3) * q + c4) * q + c5) * q + c6) / ((((d1 * q + d2) * q + d3) * q + d4) * q + 1);
  }
  if (p <= pHigh) {
    const q = p - 0.5;
    const r = q * q;
    return ((((((a1 * r + a2) * r + a3) * r + a4) * r + a5) * r + a6) * q) / (((((b1 * r + b2) * r + b3) * r + b4) * r + b5) * r + 1);
  }
  const q = Math.sqrt(-2 * Math.log(1 - p));
  return -(((((c1 * q + c2) * q + c3) * q + c4) * q + c5) * q + c6) / ((((d1 * q + d2) * q + d3) * q + d4) * q + 1);
};

const fitEtsDetailed = (values: number[], horizon: number, seasonPeriod: number): EtsFitMetrics => {
  const n = values.length;
  if (n <= 1) {
    const v = values[0] ?? 0;
    return { forecast: v, alpha: 0.5, beta: 0, gamma: 0, mae: 0, rmse: 0, smape: 0, mase: 0 };
  }
  const m = seasonPeriod >= 2 && seasonPeriod * 2 <= n ? Math.trunc(seasonPeriod) : 0;

  let bestSse = Infinity;
  let bestForecast = values[n - 1];
  let bestAlpha = 0.3;
  let bestBeta = 0.1;
  let bestGamma = 0;
  let bestAbsErrSum = 0;
  let bestSmapeSum = 0;
  let bestSteps = 1;

  if (m === 0) {
    const alphas = [0.1, 0.3, 0.5, 0.7, 0.9];
    const betas = [0.05, 0.15, 0.3, 0.5];
    for (const alpha of alphas) {
      for (const beta of betas) {
        let level = values[0];
        let trend = values[1] - values[0];
        let sse = 0;
        let absSum = 0;
        let smapeSum = 0;
        for (let t = 1; t < n; t++) {
          const pred = level + trend;
          const err = values[t] - pred;
          sse += err * err;
          absSum += Math.abs(err);
          const denom = Math.abs(values[t]) + Math.abs(pred);
          smapeSum += denom > 0 ? (2 * Math.abs(err)) / denom : 0;
          const prevLevel = level;
          level = alpha * values[t] + (1 - alpha) * (level + trend);
          trend = beta * (level - prevLevel) + (1 - beta) * trend;
        }
        if (sse < bestSse) {
          bestSse = sse;
          bestForecast = level + horizon * trend;
          bestAlpha = alpha;
          bestBeta = beta;
          bestGamma = 0;
          bestAbsErrSum = absSum;
          bestSmapeSum = smapeSum;
          bestSteps = Math.max(1, n - 1);
        }
      }
    }
  } else {
    const alphas = [0.2, 0.4, 0.6];
    const betas = [0.05, 0.2];
    const gammas = [0.2, 0.4, 0.6];
    const firstMean = values.slice(0, m).reduce((a, b) => a + b, 0) / m;
    const secondMean = values.slice(m, 2 * m).reduce((a, b) => a + b, 0) / m;
    const initTrend = (secondMean - firstMean) / m;

    for (const alpha of alphas) {
      for (const beta of betas) {
        for (const gamma of gammas) {
          let level = firstMean;
          let trend = initTrend;
          const seasonals = new Array<number>(m);
          for (let i = 0; i < m; i++) seasonals[i] = values[i] - firstMean;
          let sse = 0;
          let absSum = 0;
          let smapeSum = 0;
          for (let t = m; t < n; t++) {
            const sIdx = t % m;
            const pred = level + trend + seasonals[sIdx];
            const err = values[t] - pred;
            sse += err * err;
            absSum += Math.abs(err);
            const denom = Math.abs(values[t]) + Math.abs(pred);
            smapeSum += denom > 0 ? (2 * Math.abs(err)) / denom : 0;
            const prevLevel = level;
            level = alpha * (values[t] - seasonals[sIdx]) + (1 - alpha) * (level + trend);
            trend = beta * (level - prevLevel) + (1 - beta) * trend;
            seasonals[sIdx] = gamma * (values[t] - level) + (1 - gamma) * seasonals[sIdx];
          }
          if (sse < bestSse) {
            bestSse = sse;
            const futureSteps = Math.max(0, Math.round(horizon));
            const sIdx = ((n - 1 + futureSteps) % m + m) % m;
            bestForecast = level + horizon * trend + seasonals[sIdx];
            bestAlpha = alpha;
            bestBeta = beta;
            bestGamma = gamma;
            bestAbsErrSum = absSum;
            bestSmapeSum = smapeSum;
            bestSteps = Math.max(1, n - m);
          }
        }
      }
    }
  }

  const naiveStep = m > 0 ? m : 1;
  let naiveMaeSum = 0;
  let naiveCount = 0;
  for (let t = naiveStep; t < n; t++) {
    naiveMaeSum += Math.abs(values[t] - values[t - naiveStep]);
    naiveCount++;
  }
  const naiveMae = naiveCount > 0 ? naiveMaeSum / naiveCount : 0;
  const mae = bestAbsErrSum / bestSteps;
  const rmse = Math.sqrt(bestSse / bestSteps);
  const smape = (bestSmapeSum / bestSteps) * 100;
  const mase = naiveMae > 1e-12 ? mae / naiveMae : mae;

  return {
    forecast: bestForecast,
    alpha: bestAlpha,
    beta: bestBeta,
    gamma: bestGamma,
    mae,
    rmse,
    smape,
    mase,
  };
};

const fitAndForecastEts = (values: number[], horizon: number, seasonPeriod: number): number =>
  fitEtsDetailed(values, horizon, seasonPeriod).forecast;

const computeOddFirstPrice = (
  settlement: number,
  maturity: number,
  issue: number,
  firstCoupon: number,
  rate: number,
  yld: number,
  redemption: number,
  frequency: number,
  basis: number
): number | CellError => {
  const freq = Math.trunc(frequency);
  const b = Math.trunc(basis);
  if (
    ![1, 2, 4].includes(freq) ||
    b < 0 ||
    b > 4 ||
    rate < 0 ||
    yld < 0 ||
    redemption <= 0 ||
    !(issue < settlement && settlement < firstCoupon && firstCoupon <= maturity)
  ) {
    return new CellError(ErrorType.NUM);
  }
  const c = (100 * rate) / freq;
  const yf = 1 + yld / freq;
  if (yf <= 0) return new CellError(ErrorType.NUM);

  // Build regular coupon dates from maturity back to firstCoupon
  const fc = parseSerialYMD(firstCoupon);
  const mat = parseSerialYMD(maturity);
  if (!fc || !mat) return new CellError(ErrorType.NUM);
  const stepMonths = 12 / freq;
  const isMatEom = mat.day === daysInMonthCal(mat.year, mat.month);
  const remainingCoupons: number[] = [];
  let k = 0;
  while (k < 2000) {
    const dt = addMonthsEom(mat.year, mat.month, mat.day, -k * stepMonths, isMatEom);
    remainingCoupons.push(dt.serial);
    if (dt.serial <= firstCoupon) break;
    k++;
  }
  const n = remainingCoupons.length;

  // Regular period length before firstCoupon
  const prevReg = addMonthsEom(fc.year, fc.month, fc.day, -stepMonths, isMatEom).serial;
  const regLen = Math.max(1, daysBetweenWithBasis(prevReg, firstCoupon, b));
  const e = b === 0 || b === 4 ? 360 / freq : b === 3 ? 365 / freq : regLen;
  const dsc = Math.max(0, daysBetweenWithBasis(settlement, firstCoupon, b));
  const dfc = Math.max(0, daysBetweenWithBasis(issue, firstCoupon, b));
  const a = Math.max(0, daysBetweenWithBasis(issue, settlement, b));

  const firstCouponAmt = c * (dfc / e);
  const accrued = c * (a / e);
  const expBase = dsc / e;

  let pv = redemption / Math.pow(yf, n - 1 + expBase);
  pv += firstCouponAmt / Math.pow(yf, expBase);
  for (let j = 2; j <= n; j++) {
    pv += c / Math.pow(yf, j - 1 + expBase);
  }
  return pv - accrued;
};

const computeOddLastPrice = (
  settlement: number,
  maturity: number,
  lastInterest: number,
  rate: number,
  yld: number,
  redemption: number,
  frequency: number,
  basis: number
): number | CellError => {
  const freq = Math.trunc(frequency);
  const b = Math.trunc(basis);
  if (
    ![1, 2, 4].includes(freq) ||
    b < 0 ||
    b > 4 ||
    rate < 0 ||
    yld < 0 ||
    redemption <= 0 ||
    !(lastInterest < settlement && settlement < maturity)
  ) {
    return new CellError(ErrorType.NUM);
  }
  const li = parseSerialYMD(lastInterest);
  if (!li) return new CellError(ErrorType.NUM);
  const stepMonths = 12 / freq;
  const isLiEom = li.day === daysInMonthCal(li.year, li.month);
  const nextReg = addMonthsEom(li.year, li.month, li.day, stepMonths, isLiEom).serial;
  const regLen = Math.max(1, daysBetweenWithBasis(lastInterest, nextReg, b));
  const nl = b === 0 || b === 4 ? 360 / freq : b === 3 ? 365 / freq : regLen;
  const dsc = Math.max(0, daysBetweenWithBasis(settlement, maturity, b));
  const a = Math.max(0, daysBetweenWithBasis(lastInterest, settlement, b));
  const dim = Math.max(0, daysBetweenWithBasis(lastInterest, maturity, b));

  const c = (100 * rate) / freq;
  const num = redemption + c * (dim / nl);
  const den = 1 + (dsc / nl) * (yld / freq);
  if (den <= 0) return new CellError(ErrorType.NUM);
  return num / den - c * (a / nl);
};

const solveOddBondYield = (
  targetPrice: number,
  priceAtYield: (y: number) => number | CellError
): number | CellError => {
  if (targetPrice <= 0) return new CellError(ErrorType.NUM);
  const f = (y: number): number => {
    const p = priceAtYield(y);
    return typeof p === 'number' ? p - targetPrice : NaN;
  };
  let lo = 0;
  let hi = 0.2;
  let flo = f(lo);
  let fhi = f(hi);
  while (Number.isFinite(flo) && Number.isFinite(fhi) && flo * fhi > 0 && hi < 64) {
    hi *= 2;
    fhi = f(hi);
  }
  if (!Number.isFinite(flo) || !Number.isFinite(fhi) || flo * fhi > 0) {
    return new CellError(ErrorType.NUM);
  }
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    const fmid = f(mid);
    if (!Number.isFinite(fmid)) return new CellError(ErrorType.NUM);
    if (Math.abs(fmid) < 1e-10) return mid;
    if (flo * fmid <= 0) {
      hi = mid;
      fhi = fmid;
    } else {
      lo = mid;
      flo = fmid;
    }
  }
  return (lo + hi) / 2;
};

const convertBahtText = (rawNum: number): string => {
  if (!Number.isFinite(rawNum)) return '';
  const digits = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
  const units = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];

  const readUnderMillion = (numStr: string): string => {
    const clean = numStr.replace(/^0+/, '') || '0';
    if (clean === '0') return '';
    let text = '';
    const len = clean.length;
    for (let i = 0; i < len; i++) {
      const d = Number(clean[i]);
      const pos = len - 1 - i;
      if (d === 0) continue;
      if (pos === 0 && d === 1 && len > 1) {
        text += 'เอ็ด';
      } else if (pos === 1 && d === 2) {
        text += 'ยี่สิบ';
      } else if (pos === 1 && d === 1) {
        text += 'สิบ';
      } else {
        text += digits[d] + units[pos];
      }
    }
    return text;
  };

  const readInteger = (intStr: string): string => {
    if (intStr === '0' || /^0+$/.test(intStr)) return 'ศูนย์';
    const groups: string[] = [];
    for (let i = intStr.length; i > 0; i -= 6) {
      groups.unshift(intStr.slice(Math.max(0, i - 6), i));
    }
    return groups
      .map((grp, idx) => {
        const part = readUnderMillion(grp);
        if (!part && idx < groups.length - 1) return 'ล้าน';
        return part + (idx < groups.length - 1 ? 'ล้าน' : '');
      })
      .join('');
  };

  const isNegative = rawNum < 0;
  const rounded = Math.round(Math.abs(rawNum) * 100) / 100;
  if (rounded === 0) return 'ศูนย์บาทถ้วน';
  const [bahtPart, satangPart = '00'] = rounded.toFixed(2).split('.');
  const bahtVal = Number(bahtPart);
  const satangVal = Number(satangPart);

  let result = '';
  if (bahtVal > 0) {
    result += readInteger(bahtPart) + 'บาท';
  }
  if (satangVal === 0) {
    result += 'ถ้วน';
  } else {
    result += readInteger(String(satangVal)) + 'สตางค์';
  }
  return (isNegative ? 'ลบ' : '') + result;
};

// Forward declaration populated after HyperFormula.buildEmpty
let hfInstance: HyperFormula;
const sheetRawFormulaMap = new Map<string, Map<CellId, string>>();
const sheetHiddenRowsMap = new Map<string, Set<number>>();
const sheetPivotMetaMap = new Map<string, PivotSummaryMeta[]>();

export const setSheetContextForEvaluator = (
  sheetName: string,
  opts: { hiddenRows?: number[]; pivotMeta?: PivotSummaryMeta[]; cells?: Record<CellId, CellData> }
) => {
  if (!sheetName) return;
  if (opts.hiddenRows !== undefined) {
    sheetHiddenRowsMap.set(sheetName, new Set(opts.hiddenRows));
  }
  if (opts.pivotMeta !== undefined) {
    sheetPivotMetaMap.set(sheetName, opts.pivotMeta);
  }
  if (opts.cells !== undefined) {
    const fMap = new Map<CellId, string>();
    for (const [id, cell] of Object.entries(opts.cells)) {
      if (cell?.raw?.startsWith('=')) {
        fMap.set(id.toUpperCase(), cell.raw);
      }
    }
    sheetRawFormulaMap.set(sheetName, fMap);
  }
};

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
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
      ],
    },
    FILTER: {
      method: 'filterFn',
      arraySizeMethod: 'filterArraySize',
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY, optionalArg: true },
      ],
    },
    SORT: {
      method: 'sortFn',
      arraySizeMethod: 'sortFnArraySize',
      arrayFunction: true,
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
      arrayFunction: true,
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
      arraySizeMethod: 'vstackArraySize',
      arrayFunction: true,
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
      repeatLastArgs: 1,
    },
    HSTACK: {
      method: 'hstackFn',
      arraySizeMethod: 'hstackArraySize',
      arrayFunction: true,
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
      repeatLastArgs: 1,
    },
    TAKE: {
      method: 'takeFn',
      arraySizeMethod: 'takeArraySize',
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    DROP: {
      method: 'dropFn',
      arraySizeMethod: 'dropArraySize',
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    CHOOSECOLS: {
      method: 'chooseColsFn',
      arraySizeMethod: 'chooseColsArraySize',
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
      ],
      repeatLastArgs: 1,
    },
    CHOOSEROWS: {
      method: 'chooseRowsFn',
      arraySizeMethod: 'chooseRowsArraySize',
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
      ],
      repeatLastArgs: 1,
    },
    EXPAND: {
      method: 'expandFn',
      arraySizeMethod: 'expandArraySize',
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.ANY, optionalArg: true },
      ],
    },
    TOCOL: {
      method: 'tocolFn',
      arraySizeMethod: 'tocolArraySize',
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
      ],
    },
    TOROW: {
      method: 'torowFn',
      arraySizeMethod: 'torowArraySize',
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
      ],
    },
    WRAPROWS: {
      method: 'wraprowsFn',
      arraySizeMethod: 'wraprowsArraySize',
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.ANY, optionalArg: true },
      ],
    },
    WRAPCOLS: {
      method: 'wrapcolsFn',
      arraySizeMethod: 'wrapcolsArraySize',
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.ANY, optionalArg: true },
      ],
    },
    GROUPBY: {
      method: 'groupbyFn',
      arraySizeMethod: 'groupbyArraySize',
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.RANGE, optionalArg: true },
      ],
    },
    PIVOTBY: {
      method: 'pivotbyFn',
      arraySizeMethod: 'pivotbyArraySize',
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.ANY },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.RANGE, optionalArg: true },
      ],
    },
    PERCENTOF: {
      method: 'percentofFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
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
      arraySizeMethod: 'textsplitArraySize',
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.ANY, optionalArg: true },
        { argumentType: FunctionArgumentType.ANY, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.ANY, optionalArg: true },
      ],
    },
    REGEXMATCH: {
      method: 'regexTestFn',
      parameters: [
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    REGEXTEST: {
      method: 'regexTestFn',
      parameters: [
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    REGEXREPLACE: {
      method: 'regexReplaceFn',
      parameters: [
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    REGEXEXTRACT: {
      method: 'regexExtractFn',
      arraySizeMethod: 'regexExtractArraySize',
      parameters: [
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    ASC: {
      method: 'ascFn',
      parameters: [{ argumentType: FunctionArgumentType.STRING }],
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
      arraySizeMethod: 'modeMultArraySize',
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
      arraySizeMethod: 'trendArraySize',
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE, optionalArg: true },
        { argumentType: FunctionArgumentType.RANGE, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
      ],
    },
    GROWTH: {
      method: 'growthFn',
      arraySizeMethod: 'trendArraySize',
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE, optionalArg: true },
        { argumentType: FunctionArgumentType.RANGE, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
      ],
    },
    LINEST: {
      method: 'linestFn',
      arraySizeMethod: 'linestArraySize',
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
      ],
    },
    LOGEST: {
      method: 'logestFn',
      arraySizeMethod: 'linestArraySize',
      arrayFunction: true,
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
      arraySizeMethod: 'frequencyArraySize',
      arrayFunction: true,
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
    MINVERSE: {
      method: 'minverseFn',
      arraySizeMethod: 'minverseArraySize',
      arrayFunction: true,
      parameters: [{ argumentType: FunctionArgumentType.RANGE }],
    },
    MDETERM: {
      method: 'mdetermFn',
      parameters: [{ argumentType: FunctionArgumentType.RANGE }],
    },
    AREAS: {
      method: 'areasFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
      repeatLastArgs: 1,
    },
    ENCODEURL: {
      method: 'encodeUrlFn',
      parameters: [{ argumentType: FunctionArgumentType.STRING }],
    },
    BAHTTEXT: {
      method: 'bahtTextFn',
      parameters: [{ argumentType: FunctionArgumentType.NUMBER }],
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
    ACCRINTM: {
      method: 'accrintmFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    AMORLINC: {
      method: 'amorlincFn',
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
    AMORDEGRC: {
      method: 'amordegrcFn',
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
    COUPDAYBS: {
      method: 'coupdaybsFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    COUPDAYSNC: {
      method: 'coupdaysncFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    COUPNCD: {
      method: 'coupncdFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    COUPPCD: {
      method: 'couppcdFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    COUPNUM: {
      method: 'coupnumFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    DURATION: {
      method: 'durationFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    MDURATION: {
      method: 'mdurationFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    INTRATE: {
      method: 'intrateFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    RECEIVED: {
      method: 'receivedFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    YIELDDISC: {
      method: 'yielddiscFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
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
    PRICEMAT: {
      method: 'pricematFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    YIELDMAT: {
      method: 'yieldmatFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    PRICE: {
      method: 'priceFn',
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
    YIELD: {
      method: 'yieldFn',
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
    ODDFPRICE: {
      method: 'oddfPriceFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    ODDFYIELD: {
      method: 'oddfYieldFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    ODDLPRICE: {
      method: 'oddlPriceFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    ODDLYIELD: {
      method: 'oddlYieldFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    TRIMRANGE: {
      method: 'trimRangeFn',
      arraySizeMethod: 'trimRangeArraySize',
      arrayFunction: true,
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    'FORECAST.ETS': {
      method: 'forecastEtsFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    'FORECAST.ETS.SEASONALITY': {
      method: 'forecastEtsSeasonalityFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    'FORECAST.ETS.CONFINT': {
      method: 'forecastEtsConfintFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    'FORECAST.ETS.STAT': {
      method: 'forecastEtsStatFn',
      parameters: [
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.RANGE },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    GETPIVOTDATA: {
      method: 'getpivotdataFn',
      parameters: [
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.ANY },
      ],
      repeatLastArgs: 2,
    },
    VDB: {
      method: 'vdbFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.BOOLEAN, optionalArg: true },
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

    // --- Information, Rich & Functional Placeholders ---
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
    CELL: {
      method: 'cellFn',
      parameters: [
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.RANGE, optionalArg: true },
      ],
    },
    INFO: {
      method: 'infoFn',
      parameters: [{ argumentType: FunctionArgumentType.STRING }],
    },
    IMAGE: {
      method: 'imageFn',
      parameters: [
        { argumentType: FunctionArgumentType.STRING },
        { argumentType: FunctionArgumentType.STRING, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
        { argumentType: FunctionArgumentType.NUMBER, optionalArg: true },
      ],
    },
    ISOMITTED: {
      method: 'isOmittedFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
    },
    LET: {
      method: 'passthroughFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
      repeatLastArgs: 1,
    },
    LAMBDA: {
      method: 'passthroughFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
      repeatLastArgs: 1,
    },
    MAP: {
      method: 'passthroughFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
      repeatLastArgs: 1,
    },
    REDUCE: {
      method: 'passthroughFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
      repeatLastArgs: 1,
    },
    SCAN: {
      method: 'passthroughFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
      repeatLastArgs: 1,
    },
    BYROW: {
      method: 'passthroughFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
      repeatLastArgs: 1,
    },
    BYCOL: {
      method: 'passthroughFn',
      parameters: [{ argumentType: FunctionArgumentType.ANY }],
      repeatLastArgs: 1,
    },
    MAKEARRAY: {
      method: 'passthroughFn',
      parameters: [
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.NUMBER },
        { argumentType: FunctionArgumentType.ANY },
      ],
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
    const s = this.arraySizeForAst(ast.args[0], state);
    return new ArraySize(Math.max(1, s.width), Math.max(1, s.height), false);
  }

  filterFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('FILTER'),
      (range: SimpleRangeValue, include: SimpleRangeValue, ifEmpty?: unknown) => {
        const m = toMatrixValues(range);
        const f = toMatrixValues(include);
        const outRows: any[][] = [];
        if (f.length === 1 && f[0].length === (m[0]?.length || 0) && m.length > 1) {
          // Column-wise filter (1 row include across multiple columns)
          const keepCols: number[] = [];
          for (let c = 0; c < f[0].length; c++) {
            const v = f[0][c];
            if (v === true || (typeof v === 'number' && v !== 0)) keepCols.push(c);
          }
          if (keepCols.length === 0) {
            return (ifEmpty !== undefined ? ifEmpty : new CellError(ErrorType.NA)) as any;
          }
          return SimpleRangeValue.onlyValues(m.map((r) => keepCols.map((c) => r[c] as any)));
        }
        for (let r = 0; r < m.length; r++) {
          const flag = f[r]?.[0];
          if (flag === true || (typeof flag === 'number' && flag !== 0)) {
            outRows.push(m[r] as any[]);
          }
        }
        if (outRows.length === 0) {
          return (ifEmpty !== undefined ? ifEmpty : new CellError(ErrorType.NA)) as any;
        }
        return SimpleRangeValue.onlyValues(outRows);
      }
    );
  }

  filterArraySize(ast: any, state: any) {
    if (!ast?.args?.length) return ArraySize.scalar();
    const s = this.arraySizeForAst(ast.args[0], state);
    return new ArraySize(Math.max(1, s.width), Math.max(1, s.height), false);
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
    const s = this.arraySizeForAst(ast.args[0], state);
    return new ArraySize(Math.max(1, s.width), Math.max(1, s.height), false);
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
    return new ArraySize(Math.min(200, c), Math.min(5000, r), false);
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

  vstackArraySize(ast: any, state: any) {
    const sizes = (ast?.args || []).map((a: any) => this.arraySizeForAst(a, state));
    const width = Math.max(1, ...sizes.map((s: ArraySize) => s.width));
    const height = Math.max(1, sizes.reduce((sum: number, s: ArraySize) => sum + s.height, 0));
    return new ArraySize(width, height, false);
  }

  hstackFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('HSTACK'), (...args: unknown[]) => {
      const matrices = args.map(toMatrixValues);
      return callFjs('HSTACK', ...matrices);
    });
  }

  hstackArraySize(ast: any, state: any) {
    const sizes = (ast?.args || []).map((a: any) => this.arraySizeForAst(a, state));
    const width = Math.max(1, sizes.reduce((sum: number, s: ArraySize) => sum + s.width, 0));
    const height = Math.max(1, ...sizes.map((s: ArraySize) => s.height));
    return new ArraySize(width, height, false);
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

  takeArraySize(ast: any, state: any) {
    const src = ast?.args?.[0] ? this.arraySizeForAst(ast.args[0], state) : ArraySize.scalar();
    const rArg = ast?.args?.[1]?.value;
    const cArg = ast?.args?.[2]?.value;
    const height = typeof rArg === 'number' ? Math.max(1, Math.min(src.height, Math.abs(Math.trunc(rArg)))) : Math.max(1, src.height);
    const width = typeof cArg === 'number' ? Math.max(1, Math.min(src.width, Math.abs(Math.trunc(cArg)))) : Math.max(1, src.width);
    return new ArraySize(width, height, false);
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

  dropArraySize(ast: any, state: any) {
    const src = ast?.args?.[0] ? this.arraySizeForAst(ast.args[0], state) : ArraySize.scalar();
    return new ArraySize(Math.max(1, src.width), Math.max(1, src.height), false);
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

  chooseColsArraySize(ast: any, state: any) {
    const src = ast?.args?.[0] ? this.arraySizeForAst(ast.args[0], state) : ArraySize.scalar();
    return new ArraySize(Math.max(1, (ast?.args?.length || 2) - 1), Math.max(1, src.height), false);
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

  chooseRowsArraySize(ast: any, state: any) {
    const src = ast?.args?.[0] ? this.arraySizeForAst(ast.args[0], state) : ArraySize.scalar();
    return new ArraySize(Math.max(1, src.width), Math.max(1, (ast?.args?.length || 2) - 1), false);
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

  expandArraySize(ast: any, state: any) {
    const src = ast?.args?.[0] ? this.arraySizeForAst(ast.args[0], state) : ArraySize.scalar();
    const r = typeof ast?.args?.[1]?.value === 'number' ? Math.max(src.height, Math.floor(ast.args[1].value)) : src.height;
    const c = typeof ast?.args?.[2]?.value === 'number' ? Math.max(src.width, Math.floor(ast.args[2].value)) : src.width;
    return new ArraySize(Math.max(1, c), Math.max(1, r), false);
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

  tocolArraySize(ast: any, state: any) {
    const src = ast?.args?.[0] ? this.arraySizeForAst(ast.args[0], state) : ArraySize.scalar();
    return new ArraySize(1, Math.max(1, src.width * src.height), false);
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

  torowArraySize(ast: any, state: any) {
    const src = ast?.args?.[0] ? this.arraySizeForAst(ast.args[0], state) : ArraySize.scalar();
    return new ArraySize(Math.max(1, src.width * src.height), 1, false);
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

  wraprowsArraySize(ast: any, state: any) {
    const src = ast?.args?.[0] ? this.arraySizeForAst(ast.args[0], state) : ArraySize.scalar();
    const wrapCount = typeof ast?.args?.[1]?.value === 'number' ? Math.max(1, Math.floor(ast.args[1].value)) : 1;
    const total = Math.max(1, src.width * src.height);
    return new ArraySize(wrapCount, Math.max(1, Math.ceil(total / wrapCount)), false);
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

  wrapcolsArraySize(ast: any, state: any) {
    const src = ast?.args?.[0] ? this.arraySizeForAst(ast.args[0], state) : ArraySize.scalar();
    const wrapCount = typeof ast?.args?.[1]?.value === 'number' ? Math.max(1, Math.floor(ast.args[1].value)) : 1;
    const total = Math.max(1, src.width * src.height);
    return new ArraySize(Math.max(1, Math.ceil(total / wrapCount)), wrapCount, false);
  }

  groupbyFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('GROUPBY'),
      (
        rowFields: SimpleRangeValue,
        values: SimpleRangeValue,
        aggFn: unknown,
        fieldHeaders = 0,
        totalDepth = 1,
        sortOrder = 1
      ) => {
        const rMat = toMatrixValues(rowFields);
        const vMat = toMatrixValues(values);
        if (rMat.length === 0 || rMat.length !== vMat.length) return new CellError(ErrorType.VALUE);

        const aggName = String(aggFn ?? 'SUM').toUpperCase();
        const hasHeaders = fieldHeaders === 1 || fieldHeaders === 3 || (fieldHeaders === 0 && typeof rMat[0]?.[0] === 'string' && typeof vMat[0]?.[0] === 'number' === false);
        const startIdx = hasHeaders ? 1 : 0;

        const computeAgg = (nums: number[], all: unknown[], totalNums: number[]): number => {
          if (aggName === 'COUNTA') return all.filter((x) => !isBlankCellVal(x)).length;
          if (aggName === 'COUNT') return nums.length;
          if (aggName === 'AVERAGE' || aggName === 'AVG') return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
          if (aggName === 'MIN') return nums.length ? Math.min(...nums) : 0;
          if (aggName === 'MAX') return nums.length ? Math.max(...nums) : 0;
          if (aggName === 'MEDIAN') {
            if (!nums.length) return 0;
            const s = [...nums].sort((a, b) => a - b);
            const mid = Math.floor(s.length / 2);
            return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
          }
          if (aggName === 'PERCENTOF') {
            const grand = totalNums.reduce((a, b) => a + b, 0);
            return grand !== 0 ? nums.reduce((a, b) => a + b, 0) / grand : 0;
          }
          return nums.reduce((a, b) => a + b, 0);
        };

        const groups = new Map<string, { keys: unknown[]; vals: unknown[][] }>();
        const colCount = vMat[0]?.length || 1;
        const allColNums: number[][] = Array.from({ length: colCount }, () => []);

        for (let r = startIdx; r < rMat.length; r++) {
          const keys = rMat[r];
          const gKey = JSON.stringify(keys);
          if (!groups.has(gKey)) {
            groups.set(gKey, { keys, vals: Array.from({ length: colCount }, () => []) });
          }
          const bucket = groups.get(gKey)!;
          for (let c = 0; c < colCount; c++) {
            const v = vMat[r][c];
            bucket.vals[c].push(v);
            if (typeof v === 'number' && Number.isFinite(v)) allColNums[c].push(v);
          }
        }

        const outRows: unknown[][] = [];
        if (hasHeaders && fieldHeaders !== 2) {
          outRows.push([...rMat[0], ...vMat[0]]);
        }

        const entries = Array.from(groups.values());
        if (sortOrder !== 0) {
          const dir = sortOrder < 0 ? -1 : 1;
          entries.sort((a, b) => compareLoose(a.keys[0], b.keys[0]) * dir);
        }

        for (const entry of entries) {
          const aggRow = entry.vals.map((colVals, c) => {
            const nums = colVals.filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
            return computeAgg(nums, colVals, allColNums[c]);
          });
          outRows.push([...entry.keys, ...aggRow]);
        }

        if (totalDepth !== 0) {
          const totalRow: unknown[] = rMat[0].map((_, idx) => (idx === 0 ? 'Total' : ''));
          for (let c = 0; c < colCount; c++) {
            const allColRaw = entries.flatMap((e) => e.vals[c]);
            totalRow.push(computeAgg(allColNums[c], allColRaw, allColNums[c]));
          }
          if (totalDepth < 0) outRows.splice(hasHeaders && fieldHeaders !== 2 ? 1 : 0, 0, totalRow);
          else outRows.push(totalRow);
        }

        return SimpleRangeValue.onlyValues(outRows as any[][]);
      }
    );
  }

  groupbyArraySize(ast: any, state: any) {
    const r = ast?.args?.[0] ? this.arraySizeForAst(ast.args[0], state) : ArraySize.scalar();
    const v = ast?.args?.[1] ? this.arraySizeForAst(ast.args[1], state) : ArraySize.scalar();
    return new ArraySize(Math.max(1, r.width + v.width), Math.max(1, r.height + 1), false);
  }

  pivotbyFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('PIVOTBY'),
      (
        rowFields: SimpleRangeValue,
        colFields: SimpleRangeValue,
        values: SimpleRangeValue,
        aggFn: unknown,
        fieldHeaders = 0,
        rowTotalDepth = 1
      ) => {
        const rMat = toMatrixValues(rowFields);
        const cMat = toMatrixValues(colFields);
        const vMat = toMatrixValues(values);
        if (rMat.length === 0 || rMat.length !== cMat.length || rMat.length !== vMat.length) {
          return new CellError(ErrorType.VALUE);
        }
        const aggName = String(aggFn ?? 'SUM').toUpperCase();
        const hasHeaders = fieldHeaders === 1 || fieldHeaders === 3 || (fieldHeaders === 0 && typeof vMat[0]?.[0] !== 'number');
        const startIdx = hasHeaders ? 1 : 0;

        const rowKeysList: string[] = [];
        const colKeysList: string[] = [];
        const rowLabels = new Map<string, unknown>();
        const colLabels = new Map<string, unknown>();
        const cellBuckets = new Map<string, unknown[]>();
        const allNums: number[] = [];

        for (let i = startIdx; i < rMat.length; i++) {
          const rk = String(rMat[i][0] ?? '');
          const ck = String(cMat[i][0] ?? '');
          if (!rowLabels.has(rk)) {
            rowLabels.set(rk, rMat[i][0]);
            rowKeysList.push(rk);
          }
          if (!colLabels.has(ck)) {
            colLabels.set(ck, cMat[i][0]);
            colKeysList.push(ck);
          }
          const cellKey = `${rk}\u0000${ck}`;
          if (!cellBuckets.has(cellKey)) cellBuckets.set(cellKey, []);
          const val = vMat[i][0];
          cellBuckets.get(cellKey)!.push(val);
          if (typeof val === 'number' && Number.isFinite(val)) allNums.push(val);
        }

        const aggList = (vals: unknown[]): number => {
          const nums = vals.filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
          if (aggName === 'COUNTA') return vals.filter((x) => !isBlankCellVal(x)).length;
          if (aggName === 'COUNT') return nums.length;
          if (aggName === 'AVERAGE' || aggName === 'AVG') return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
          if (aggName === 'MIN') return nums.length ? Math.min(...nums) : 0;
          if (aggName === 'MAX') return nums.length ? Math.max(...nums) : 0;
          if (aggName === 'PERCENTOF') {
            const grand = allNums.reduce((a, b) => a + b, 0);
            return grand !== 0 ? nums.reduce((a, b) => a + b, 0) / grand : 0;
          }
          return nums.reduce((a, b) => a + b, 0);
        };

        const headerLabel = hasHeaders ? String(rMat[0][0] ?? '') : '';
        const headerRow: unknown[] = [headerLabel, ...colKeysList.map((ck) => colLabels.get(ck)), ...(rowTotalDepth !== 0 ? ['Total'] : [])];
        const outRows: unknown[][] = [headerRow];

        for (const rk of rowKeysList) {
          const rowValsAll: unknown[] = [];
          const rowCells = colKeysList.map((ck) => {
            const bucket = cellBuckets.get(`${rk}\u0000${ck}`) || [];
            rowValsAll.push(...bucket);
            return bucket.length ? aggList(bucket) : 0;
          });
          if (rowTotalDepth !== 0) rowCells.push(aggList(rowValsAll));
          outRows.push([rowLabels.get(rk), ...rowCells]);
        }

        if (rowTotalDepth !== 0) {
          const totalRow: unknown[] = ['Total'];
          for (const ck of colKeysList) {
            const colBucket = rowKeysList.flatMap((rk) => cellBuckets.get(`${rk}\u0000${ck}`) || []);
            totalRow.push(aggList(colBucket));
          }
          totalRow.push(aggList(allNums));
          outRows.push(totalRow);
        }

        return SimpleRangeValue.onlyValues(outRows as any[][]);
      }
    );
  }

  pivotbyArraySize(ast: any, state: any) {
    const r = ast?.args?.[0] ? this.arraySizeForAst(ast.args[0], state) : ArraySize.scalar();
    return new ArraySize(Math.max(3, r.width + 4), Math.max(2, r.height + 2), false);
  }

  percentofFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('PERCENTOF'),
      (subset: SimpleRangeValue, total: SimpleRangeValue) => {
        const sSum = toNumericFlat([subset]).reduce((a, b) => a + b, 0);
        const tSum = toNumericFlat([total]).reduce((a, b) => a + b, 0);
        if (tSum === 0) return new CellError(ErrorType.DIV_BY_ZERO);
        return sSum / tSum;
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

  textsplitArraySize(ast: any, _state: any) {
    const rawText = typeof ast?.args?.[0]?.value === 'string' ? ast.args[0].value : '';
    const colDelim = typeof ast?.args?.[1]?.value === 'string' ? ast.args[1].value : '';
    const rowDelim = typeof ast?.args?.[2]?.value === 'string' ? ast.args[2].value : '';
    const rows = rowDelim ? rawText.split(rowDelim) : [rawText];
    const cols = Math.max(1, ...rows.map((r) => (colDelim ? r.split(colDelim).length : 1)));
    return new ArraySize(cols, Math.max(1, rows.length), false);
  }

  regexTestFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('REGEXTEST'),
      (text: string, pattern: string, caseSensitivity = 0) => {
        try {
          const rx = new RegExp(String(pattern ?? ''), caseSensitivity === 1 ? 'i' : '');
          return rx.test(String(text ?? ''));
        } catch {
          return new CellError(ErrorType.VALUE);
        }
      }
    );
  }

  regexReplaceFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('REGEXREPLACE'),
      (text: string, pattern: string, replacement: string, occurrence = 0, caseSensitivity = 0) => {
        try {
          const flags = (occurrence === 0 ? 'g' : '') + (caseSensitivity === 1 ? 'i' : '');
          const rx = new RegExp(String(pattern ?? ''), flags);
          const input = String(text ?? '');
          const rep = String(replacement ?? '');
          if (occurrence === 0) return input.replace(rx, rep);
          const matches = Array.from(input.matchAll(new RegExp(String(pattern ?? ''), 'g' + (caseSensitivity === 1 ? 'i' : ''))));
          if (matches.length === 0) return input;
          const idx = occurrence > 0 ? occurrence - 1 : matches.length + occurrence;
          if (idx < 0 || idx >= matches.length) return input;
          const m = matches[idx];
          const start = m.index ?? 0;
          return input.slice(0, start) + m[0].replace(new RegExp(String(pattern ?? ''), caseSensitivity === 1 ? 'i' : ''), rep) + input.slice(start + m[0].length);
        } catch {
          return new CellError(ErrorType.VALUE);
        }
      }
    );
  }

  regexExtractFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('REGEXEXTRACT'),
      (text: string, pattern: string, returnMode = 0, caseSensitivity = 0) => {
        try {
          const input = String(text ?? '');
          const iFlag = caseSensitivity === 1 ? 'i' : '';
          if (returnMode === 1) {
            const matches = Array.from(input.matchAll(new RegExp(String(pattern ?? ''), 'g' + iFlag))).map((m) => m[0]);
            if (matches.length === 0) return new CellError(ErrorType.NA);
            return SimpleRangeValue.onlyValues([matches as any[]]);
          }
          const rx = new RegExp(String(pattern ?? ''), iFlag);
          const m = input.match(rx);
          if (!m) return new CellError(ErrorType.NA);
          if (returnMode === 2 && m.length > 1) {
            return SimpleRangeValue.onlyValues([m.slice(1).map((g) => g ?? '') as any[]]);
          }
          return m[1] !== undefined && returnMode === 0 && !pattern.includes('(?:') ? (m.length > 1 ? m[1] : m[0]) : m[0];
        } catch {
          return new CellError(ErrorType.VALUE);
        }
      }
    );
  }

  regexExtractArraySize(ast: any, _state: any) {
    const mode = typeof ast?.args?.[2]?.value === 'number' ? ast.args[2].value : 0;
    if (mode === 1 || mode === 2) return new ArraySize(8, 1, false);
    return new ArraySize(1, 1, false);
  }

  ascFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('ASC'), (text: string) => {
      return String(text ?? '').replace(/[\uFF01-\uFF5E]/g, (ch) =>
        String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
      ).replace(/\u3000/g, ' ');
    });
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

  modeMultArraySize(_ast: any, _state: any) {
    return new ArraySize(1, 4, false);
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

  trendArraySize(ast: any, state: any) {
    const target = ast?.args?.[2] ? this.arraySizeForAst(ast.args[2], state) : (ast?.args?.[0] ? this.arraySizeForAst(ast.args[0], state) : ArraySize.scalar());
    return new ArraySize(Math.max(1, target.width), Math.max(1, target.height), false);
  }

  linestArraySize(ast: any, _state: any) {
    const stats = ast?.args?.[3]?.value === true;
    return new ArraySize(2, stats ? 5 : 1, false);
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
      (dataRange: SimpleRangeValue, binsRange: SimpleRangeValue) => {
        const counts = callFjs('FREQUENCY', toNumericFlat([dataRange]), toNumericFlat([binsRange]));
        if (counts instanceof CellError) return counts;
        if (Array.isArray(counts)) {
          return SimpleRangeValue.onlyValues(counts.map((c) => [c]) as any[][]);
        }
        return counts;
      }
    );
  }

  frequencyArraySize(ast: any, state: any) {
    const bins = ast?.args?.[1] ? this.arraySizeForAst(ast.args[1], state) : ArraySize.scalar();
    return new ArraySize(1, Math.max(1, bins.height * bins.width + 1), false);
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

  vdbFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('VDB'),
      (
        cost: number,
        salvage: number,
        life: number,
        startPeriod: number,
        endPeriod: number,
        factor = 2,
        noSwitch = false
      ) => {
        if (
          cost < 0 ||
          salvage < 0 ||
          life <= 0 ||
          startPeriod < 0 ||
          endPeriod < startPeriod ||
          endPeriod > life ||
          factor <= 0
        ) {
          return new CellError(ErrorType.NUM);
        }
        if (startPeriod === endPeriod) return 0;

        const depForPeriod = (pIdx: number, currentBook: number): number => {
          const remainingLife = life - pIdx;
          if (remainingLife <= 0 || currentBook <= salvage) return 0;
          const ddb = Math.min(currentBook - salvage, (currentBook * factor) / life);
          if (noSwitch) return Math.max(0, ddb);
          const sln = Math.max(0, (currentBook - salvage) / remainingLife);
          return Math.max(ddb, sln);
        };

        let book = cost;
        let totalDep = 0;
        const maxPeriod = Math.ceil(endPeriod);

        for (let p = 0; p < maxPeriod; p++) {
          const dep = depForPeriod(p, book);
          const overlapStart = Math.max(p, startPeriod);
          const overlapEnd = Math.min(p + 1, endPeriod);
          if (overlapEnd > overlapStart) {
            totalDep += dep * (overlapEnd - overlapStart);
          }
          book -= dep;
        }
        return totalDep;
      }
    );
  }

  // --- New Matrix, Reference, Text & Bond/Depreciation Implementations ---
  minverseFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('MINVERSE'), (arg: SimpleRangeValue) => {
      const mat = toNumericMatrix(arg);
      if (mat instanceof CellError) return mat;
      if (mat.length !== mat[0].length) return new CellError(ErrorType.VALUE);
      const inv = computeInverseMatrix(mat);
      if (!inv) return new CellError(ErrorType.NUM);
      return SimpleRangeValue.onlyValues(inv as any[][]);
    });
  }

  minverseArraySize(ast: any, state: any) {
    const src = ast?.args?.[0] ? this.arraySizeForAst(ast.args[0], state) : ArraySize.scalar();
    return new ArraySize(Math.max(1, src.width), Math.max(1, src.height), false);
  }

  mdetermFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('MDETERM'), (arg: SimpleRangeValue) => {
      const mat = toNumericMatrix(arg);
      if (mat instanceof CellError) return mat;
      if (mat.length !== mat[0].length) return new CellError(ErrorType.VALUE);
      return computeDeterminant(mat);
    });
  }

  areasFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('AREAS'), (...args: unknown[]) => {
      if (args.length === 0) return new CellError(ErrorType.VALUE);
      return args.length;
    });
  }

  encodeUrlFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('ENCODEURL'), (text: string) => {
      return encodeURIComponent(String(text ?? '')).replace(
        /[!'()*]/g,
        (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
      );
    });
  }

  bahtTextFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('BAHTTEXT'), (num: number) => {
      if (typeof num !== 'number' || !Number.isFinite(num)) return new CellError(ErrorType.VALUE);
      return convertBahtText(num);
    });
  }

  accrintmFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('ACCRINTM'),
      (issue: number, settlement: number, rate: number, par = 1000, basis = 0) => {
        const b = Math.trunc(basis);
        if (issue >= settlement || rate <= 0 || par <= 0 || b < 0 || b > 4) {
          return new CellError(ErrorType.NUM);
        }
        return par * rate * yearFracBasis(issue, settlement, b);
      }
    );
  }

  amorlincFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('AMORLINC'),
      (
        cost: number,
        datePurchased: number,
        firstPeriod: number,
        salvage: number,
        period: number,
        rate: number,
        basis = 0
      ) => {
        const b = Math.trunc(basis);
        const per = Math.trunc(period);
        if (cost < 0 || salvage < 0 || salvage > cost || rate <= 0 || per < 0 || datePurchased > firstPeriod || b < 0 || b > 4) {
          return new CellError(ErrorType.NUM);
        }
        const totalDepr = cost - salvage;
        if (totalDepr <= 0) return 0;
        const annual = cost * rate;
        const firstFrac = yearFracBasis(datePurchased, firstPeriod, b);
        const period0 = firstFrac > 0 ? Math.min(totalDepr, annual * firstFrac) : annual;
        if (per === 0) return period0;
        const remainingBefore = Math.max(0, totalDepr - period0 - (per - 1) * annual);
        return Math.min(annual, remainingBefore);
      }
    );
  }

  amordegrcFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('AMORDEGRC'),
      (
        cost: number,
        datePurchased: number,
        firstPeriod: number,
        salvage: number,
        period: number,
        rate: number,
        basis = 0
      ) => {
        const b = Math.trunc(basis);
        const per = Math.trunc(period);
        if (cost < 0 || salvage < 0 || salvage > cost || rate <= 0 || per < 0 || datePurchased > firstPeriod || b < 0 || b > 4) {
          return new CellError(ErrorType.NUM);
        }
        const assetLife = 1 / rate;
        const coeff = assetLife < 3 ? 1 : assetLife <= 4 ? 1.5 : assetLife <= 6 ? 2 : 2.5;
        const deprRate = rate * coeff;
        const firstFrac = yearFracBasis(datePurchased, firstPeriod, b);
        let value = cost;
        let depr = Math.round(firstFrac * deprRate * cost);
        if (value - depr < salvage) depr = Math.max(0, Math.round(value - salvage));
        if (per === 0) return depr;
        value -= depr;
        for (let p = 1; p <= per; p++) {
          const remainingLife = Math.ceil(assetLife - firstFrac) - p + 1;
          if (remainingLife <= 2) {
            if (remainingLife <= 0) return 0;
            depr = Math.round((value - salvage) / 2);
            if (p === per) return Math.max(0, depr);
          } else {
            depr = Math.round(value * deprRate);
            if (value - depr < salvage) depr = Math.max(0, Math.round(value - salvage));
            if (p === per) return depr;
          }
          value -= depr;
          if (value <= salvage) {
            return p === per ? 0 : 0;
          }
        }
        return 0;
      }
    );
  }

  coupdaybsFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('COUPDAYBS'),
      (settlement: number, maturity: number, frequency: number, basis = 0) => {
        const sched = computeCouponSchedule(settlement, maturity, frequency, basis);
        return sched instanceof CellError ? sched : sched.coupDayBS;
      }
    );
  }

  coupdaysncFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('COUPDAYSNC'),
      (settlement: number, maturity: number, frequency: number, basis = 0) => {
        const sched = computeCouponSchedule(settlement, maturity, frequency, basis);
        return sched instanceof CellError ? sched : sched.coupDaysNC;
      }
    );
  }

  coupncdFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('COUPNCD'),
      (settlement: number, maturity: number, frequency: number, basis = 0) => {
        const sched = computeCouponSchedule(settlement, maturity, frequency, basis);
        return sched instanceof CellError ? sched : sched.ncd;
      }
    );
  }

  couppcdFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('COUPPCD'),
      (settlement: number, maturity: number, frequency: number, basis = 0) => {
        const sched = computeCouponSchedule(settlement, maturity, frequency, basis);
        return sched instanceof CellError ? sched : sched.pcd;
      }
    );
  }

  coupnumFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('COUPNUM'),
      (settlement: number, maturity: number, frequency: number, basis = 0) => {
        const sched = computeCouponSchedule(settlement, maturity, frequency, basis);
        return sched instanceof CellError ? sched : sched.coupNum;
      }
    );
  }

  intrateFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('INTRATE'),
      (settlement: number, maturity: number, investment: number, redemption: number, basis = 0) => {
        const b = Math.trunc(basis);
        if (settlement >= maturity || investment <= 0 || redemption <= 0 || b < 0 || b > 4) {
          return new CellError(ErrorType.NUM);
        }
        const yf = yearFracBasis(settlement, maturity, b);
        if (yf <= 0) return new CellError(ErrorType.NUM);
        return (redemption - investment) / investment / yf;
      }
    );
  }

  receivedFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('RECEIVED'),
      (settlement: number, maturity: number, investment: number, discount: number, basis = 0) => {
        const b = Math.trunc(basis);
        if (settlement >= maturity || investment <= 0 || discount <= 0 || b < 0 || b > 4) {
          return new CellError(ErrorType.NUM);
        }
        const denom = 1 - discount * yearFracBasis(settlement, maturity, b);
        if (denom <= 0) return new CellError(ErrorType.NUM);
        return investment / denom;
      }
    );
  }

  yielddiscFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('YIELDDISC'),
      (settlement: number, maturity: number, pr: number, redemption: number, basis = 0) => {
        const b = Math.trunc(basis);
        if (settlement >= maturity || pr <= 0 || redemption <= 0 || b < 0 || b > 4) {
          return new CellError(ErrorType.NUM);
        }
        const yf = yearFracBasis(settlement, maturity, b);
        if (yf <= 0) return new CellError(ErrorType.NUM);
        return (redemption - pr) / pr / yf;
      }
    );
  }

  pricematFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('PRICEMAT'),
      (settlement: number, maturity: number, issue: number, rate: number, yld: number, basis = 0) => {
        const b = Math.trunc(basis);
        if (settlement >= maturity || issue >= maturity || rate < 0 || yld < 0 || b < 0 || b > 4) {
          return new CellError(ErrorType.NUM);
        }
        const bDays = annualBasisLength(issue, maturity, b);
        const dim = daysBetweenWithBasis(issue, maturity, b);
        const dsm = daysBetweenWithBasis(settlement, maturity, b);
        const a = Math.max(0, daysBetweenWithBasis(issue, settlement, b));
        return (100 + (dim / bDays) * rate * 100) / (1 + (dsm / bDays) * yld) - (a / bDays) * rate * 100;
      }
    );
  }

  yieldmatFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('YIELDMAT'),
      (settlement: number, maturity: number, issue: number, rate: number, pr: number, basis = 0) => {
        const b = Math.trunc(basis);
        if (settlement >= maturity || issue >= maturity || rate < 0 || pr <= 0 || b < 0 || b > 4) {
          return new CellError(ErrorType.NUM);
        }
        const bDays = annualBasisLength(issue, maturity, b);
        const dim = daysBetweenWithBasis(issue, maturity, b);
        const dsm = daysBetweenWithBasis(settlement, maturity, b);
        const a = Math.max(0, daysBetweenWithBasis(issue, settlement, b));
        if (dsm <= 0) return new CellError(ErrorType.NUM);
        return ((100 + (dim / bDays) * rate * 100) / (pr + (a / bDays) * rate * 100) - 1) * (bDays / dsm);
      }
    );
  }

  priceFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('PRICE'),
      (
        settlement: number,
        maturity: number,
        rate: number,
        yld: number,
        redemption: number,
        frequency: number,
        basis = 0
      ) => computeBondPrice(settlement, maturity, rate, yld, redemption, frequency, basis)
    );
  }

  yieldFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('YIELD'),
      (
        settlement: number,
        maturity: number,
        rate: number,
        pr: number,
        redemption: number,
        frequency: number,
        basis = 0
      ) => {
        if (rate < 0 || pr <= 0 || redemption <= 0) return new CellError(ErrorType.NUM);
        const sched = computeCouponSchedule(settlement, maturity, frequency, basis);
        if (sched instanceof CellError) return sched;
        const freq = Math.trunc(frequency);
        if (sched.coupNum === 1) {
          const term1 = redemption / 100 + rate / freq;
          const term2 = pr / 100 + (sched.coupDayBS / sched.coupDays) * (rate / freq);
          if (term2 === 0 || sched.coupDaysNC === 0) return new CellError(ErrorType.NUM);
          return ((term1 - term2) / term2) * ((freq * sched.coupDays) / sched.coupDaysNC);
        }

        const evalDiff = (y: number): number => {
          const p = computeBondPrice(settlement, maturity, rate, y, redemption, freq, basis);
          return typeof p === 'number' ? p - pr : NaN;
        };

        let y = rate > 0 ? rate : 0.05;
        for (let iter = 0; iter < 100; iter++) {
          const f = evalDiff(y);
          if (!Number.isFinite(f)) break;
          if (Math.abs(f) < 1e-9) return y;
          const eps = 1e-6;
          const f2 = evalDiff(y + eps);
          const deriv = (f2 - f) / eps;
          if (!Number.isFinite(deriv) || Math.abs(deriv) < 1e-12) break;
          const next = y - f / deriv;
          y = Math.max(0, Math.min(10, next));
          if (Math.abs(next - y) < 1e-10 && Math.abs(evalDiff(y)) < 1e-7) return y;
        }

        // Bisection safeguard
        let lo = 0;
        let hi = 2;
        let flo = evalDiff(lo);
        let fhi = evalDiff(hi);
        while (Number.isFinite(flo) && Number.isFinite(fhi) && flo * fhi > 0 && hi < 64) {
          hi *= 2;
          fhi = evalDiff(hi);
        }
        if (!Number.isFinite(flo) || !Number.isFinite(fhi) || flo * fhi > 0) {
          return new CellError(ErrorType.NUM);
        }
        for (let iter = 0; iter < 100; iter++) {
          const mid = (lo + hi) / 2;
          const fmid = evalDiff(mid);
          if (Math.abs(fmid) < 1e-9) return mid;
          if (flo * fmid <= 0) {
            hi = mid;
            fhi = fmid;
          } else {
            lo = mid;
            flo = fmid;
          }
        }
        return (lo + hi) / 2;
      }
    );
  }

  oddfPriceFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('ODDFPRICE'),
      (
        settlement: number,
        maturity: number,
        issue: number,
        firstCoupon: number,
        rate: number,
        yld: number,
        redemption: number,
        frequency: number,
        basis = 0
      ) => computeOddFirstPrice(settlement, maturity, issue, firstCoupon, rate, yld, redemption, frequency, basis)
    );
  }

  oddfYieldFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('ODDFYIELD'),
      (
        settlement: number,
        maturity: number,
        issue: number,
        firstCoupon: number,
        rate: number,
        pr: number,
        redemption: number,
        frequency: number,
        basis = 0
      ) =>
        solveOddBondYield(pr, (y) =>
          computeOddFirstPrice(settlement, maturity, issue, firstCoupon, rate, y, redemption, frequency, basis)
        )
    );
  }

  oddlPriceFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('ODDLPRICE'),
      (
        settlement: number,
        maturity: number,
        lastInterest: number,
        rate: number,
        yld: number,
        redemption: number,
        frequency: number,
        basis = 0
      ) => computeOddLastPrice(settlement, maturity, lastInterest, rate, yld, redemption, frequency, basis)
    );
  }

  oddlYieldFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('ODDLYIELD'),
      (
        settlement: number,
        maturity: number,
        lastInterest: number,
        rate: number,
        pr: number,
        redemption: number,
        frequency: number,
        basis = 0
      ) => {
        const freq = Math.trunc(frequency);
        const b = Math.trunc(basis);
        if (
          ![1, 2, 4].includes(freq) ||
          b < 0 ||
          b > 4 ||
          rate < 0 ||
          pr <= 0 ||
          redemption <= 0 ||
          !(lastInterest < settlement && settlement < maturity)
        ) {
          return new CellError(ErrorType.NUM);
        }
        const li = parseSerialYMD(lastInterest);
        if (!li) return new CellError(ErrorType.NUM);
        const stepMonths = 12 / freq;
        const isLiEom = li.day === daysInMonthCal(li.year, li.month);
        const nextReg = addMonthsEom(li.year, li.month, li.day, stepMonths, isLiEom).serial;
        const regLen = Math.max(1, daysBetweenWithBasis(lastInterest, nextReg, b));
        const nl = b === 0 || b === 4 ? 360 / freq : b === 3 ? 365 / freq : regLen;
        const dsc = Math.max(0, daysBetweenWithBasis(settlement, maturity, b));
        const a = Math.max(0, daysBetweenWithBasis(lastInterest, settlement, b));
        const dim = Math.max(0, daysBetweenWithBasis(lastInterest, maturity, b));
        const c = (100 * rate) / freq;
        const denom = pr + c * (a / nl);
        if (denom <= 0 || dsc <= 0) return new CellError(ErrorType.NUM);
        return ((redemption + c * (dim / nl) - denom) / denom) * ((freq * nl) / dsc);
      }
    );
  }

  trimRangeFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('TRIMRANGE'),
      (range: SimpleRangeValue, trimRows = 3, trimCols = 3) => {
        const rMode = Math.trunc(trimRows);
        const cMode = Math.trunc(trimCols);
        if (rMode < 0 || rMode > 3 || cMode < 0 || cMode > 3) {
          return new CellError(ErrorType.VALUE);
        }
        const m = toMatrixValues(range);
        if (m.length === 0) return '' as any;
        const isBlank = (v: unknown) =>
          v === null || v === undefined || v === '' || typeof v === 'symbol';
        const rowBlank = (row: unknown[]) => row.every(isBlank);
        const numRows = m.length;
        const numCols = Math.max(1, m[0]?.length || 1);
        const colBlank = (c: number) => m.every((row) => isBlank(row[c]));

        let top = 0;
        let bottom = numRows - 1;
        let left = 0;
        let right = numCols - 1;

        if (rMode === 1 || rMode === 3) {
          while (top <= bottom && rowBlank(m[top])) top++;
        }
        if (rMode === 2 || rMode === 3) {
          while (bottom >= top && rowBlank(m[bottom])) bottom--;
        }
        if (cMode === 1 || cMode === 3) {
          while (left <= right && colBlank(left)) left++;
        }
        if (cMode === 2 || cMode === 3) {
          while (right >= left && colBlank(right)) right--;
        }
        if (top > bottom || left > right) return '' as any;

        const out: any[][] = [];
        for (let r = top; r <= bottom; r++) {
          out.push(m[r].slice(left, right + 1) as any[]);
        }
        if (out.length === 1 && out[0].length === 1) return out[0][0] as any;
        return SimpleRangeValue.onlyValues(out);
      }
    );
  }

  trimRangeArraySize(ast: any, state: any) {
    const src = ast?.args?.[0] ? this.arraySizeForAst(ast.args[0], state) : ArraySize.scalar();
    return new ArraySize(Math.max(1, src.width), Math.max(1, src.height), false);
  }

  forecastEtsFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('FORECAST.ETS'),
      (
        targetDate: number,
        valuesRange: SimpleRangeValue,
        timelineRange: SimpleRangeValue,
        seasonality = 1,
        dataCompletion = 1,
        aggregation = 1
      ) => {
        const vals = toMatrixValues(valuesRange).flat();
        const timesRaw = toMatrixValues(timelineRange).flat();
        const prep = prepareEtsSeries(vals, timesRaw, dataCompletion, aggregation);
        if (prep instanceof CellError) return prep;
        const { times, values, step } = prep;
        const horizon = (targetDate - times[times.length - 1]) / step;
        if (!Number.isFinite(horizon) || horizon < 0) return new CellError(ErrorType.NUM);
        const sParam = Math.trunc(seasonality);
        if (sParam < 0) return new CellError(ErrorType.NUM);
        const period = sParam === 1 ? detectEtsSeasonality(values) : sParam;
        return fitAndForecastEts(values, horizon, period);
      }
    );
  }

  forecastEtsSeasonalityFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('FORECAST.ETS.SEASONALITY'),
      (
        valuesRange: SimpleRangeValue,
        timelineRange: SimpleRangeValue,
        dataCompletion = 1,
        aggregation = 1
      ) => {
        const vals = toMatrixValues(valuesRange).flat();
        const timesRaw = toMatrixValues(timelineRange).flat();
        const prep = prepareEtsSeries(vals, timesRaw, dataCompletion, aggregation);
        if (prep instanceof CellError) return prep;
        return detectEtsSeasonality(prep.values);
      }
    );
  }

  forecastEtsConfintFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('FORECAST.ETS.CONFINT'),
      (
        targetDate: number,
        valuesRange: SimpleRangeValue,
        timelineRange: SimpleRangeValue,
        confidenceLevel = 0.95,
        seasonality = 1,
        dataCompletion = 1,
        aggregation = 1
      ) => {
        if (!Number.isFinite(confidenceLevel) || confidenceLevel <= 0 || confidenceLevel >= 1) {
          return new CellError(ErrorType.NUM);
        }
        const vals = toMatrixValues(valuesRange).flat();
        const timesRaw = toMatrixValues(timelineRange).flat();
        const prep = prepareEtsSeries(vals, timesRaw, dataCompletion, aggregation);
        if (prep instanceof CellError) return prep;
        const { times, values, step } = prep;
        const horizon = (targetDate - times[times.length - 1]) / step;
        if (!Number.isFinite(horizon) || horizon < 0) return new CellError(ErrorType.NUM);
        const sParam = Math.trunc(seasonality);
        if (sParam < 0) return new CellError(ErrorType.NUM);
        const period = sParam === 1 ? detectEtsSeasonality(values) : sParam;
        const fit = fitEtsDetailed(values, horizon, period);
        const z = normSInv((1 + confidenceLevel) / 2);
        const horizonScale = Math.sqrt(1 + 0.1 * Math.max(0, horizon - 1));
        return Math.abs(z) * fit.rmse * horizonScale;
      }
    );
  }

  forecastEtsStatFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('FORECAST.ETS.STAT'),
      (
        valuesRange: SimpleRangeValue,
        timelineRange: SimpleRangeValue,
        statisticType: number,
        seasonality = 1,
        dataCompletion = 1,
        aggregation = 1
      ) => {
        const statType = Math.trunc(statisticType);
        if (statType < 1 || statType > 8) return new CellError(ErrorType.NUM);
        const vals = toMatrixValues(valuesRange).flat();
        const timesRaw = toMatrixValues(timelineRange).flat();
        const prep = prepareEtsSeries(vals, timesRaw, dataCompletion, aggregation);
        if (prep instanceof CellError) return prep;
        const sParam = Math.trunc(seasonality);
        if (sParam < 0) return new CellError(ErrorType.NUM);
        const period = sParam === 1 ? detectEtsSeasonality(prep.values) : sParam;
        const fit = fitEtsDetailed(prep.values, 1, period);
        switch (statType) {
          case 1:
            return fit.alpha;
          case 2:
            return fit.beta;
          case 3:
            return fit.gamma;
          case 4:
            return fit.mase;
          case 5:
            return fit.smape;
          case 6:
            return fit.mae;
          case 7:
            return fit.rmse;
          case 8:
          default:
            return prep.step;
        }
      }
    );
  }

  getpivotdataFn(ast: any, state: any) {
    if (!hfInstance || !ast?.args || ast.args.length < 2 || (ast.args.length - 2) % 2 !== 0) {
      return new CellError(ErrorType.VALUE);
    }

    const evalArgVal = (argAst: any): unknown => {
      const v = this.evaluateAst(argAst, state);
      if (v instanceof SimpleRangeValue) {
        const data = v.data;
        return data?.[0]?.[0];
      }
      return v;
    };

    const dataFieldVal = evalArgVal(ast.args[0]);
    if (dataFieldVal instanceof CellError) return dataFieldVal;
    const dataField = String(dataFieldVal ?? '').trim().toLowerCase();

    const refNode = ast.args[1];
    let anchorCol = 0;
    let anchorRow = 0;
    let targetSheetId: number | undefined;
    if (refNode?.type === 'CELL_REFERENCE' && refNode.reference) {
      const addr =
        typeof refNode.reference.toSimpleCellAddress === 'function'
          ? refNode.reference.toSimpleCellAddress(state.formulaAddress)
          : refNode.reference;
      anchorCol = addr.col;
      anchorRow = addr.row;
      targetSheetId = addr.sheet;
    } else if (refNode?.type === 'CELL_RANGE' && refNode.start) {
      const addr =
        typeof refNode.start.toSimpleCellAddress === 'function'
          ? refNode.start.toSimpleCellAddress(state.formulaAddress)
          : refNode.start;
      anchorCol = addr.col;
      anchorRow = addr.row;
      targetSheetId = addr.sheet;
    } else {
      return new CellError(ErrorType.REF);
    }

    const sheetId = targetSheetId ?? state.formulaAddress.sheet;
    const sheetName = hfInstance.getSheetName(sheetId) || 'Sheet1';
    const pairs: Array<{ field: string; item: string }> = [];
    for (let k = 2; k < ast.args.length; k += 2) {
      const fVal = evalArgVal(ast.args[k]);
      const iVal = evalArgVal(ast.args[k + 1]);
      if (fVal instanceof CellError) return fVal;
      if (iVal instanceof CellError) return iVal;
      pairs.push({
        field: String(fVal ?? '').trim().toLowerCase(),
        item: String(iVal ?? '').trim().toLowerCase(),
      });
    }

    // Check registered PivotSummaryMeta first
    const metas = sheetPivotMetaMap.get(sheetName) || [];
    for (const meta of metas) {
      const [sStr, eStr] = meta.targetRange.split(':');
      const sCoords = parseCellId(sStr);
      const eCoords = parseCellId(eStr || sStr);
      if (!sCoords || !eCoords) continue;
      if (
        anchorCol >= sCoords.col &&
        anchorCol <= eCoords.col &&
        anchorRow >= sCoords.row &&
        anchorRow <= eCoords.row
      ) {
        if (dataField) {
          const validDataNames = new Set([
            meta.valueField.toLowerCase(),
            `${meta.aggregation} of ${meta.valueField}`.toLowerCase(),
          ]);
          if (!validDataNames.has(dataField)) return new CellError(ErrorType.REF);
        }

        const rowFieldNames = meta.rowFields.map((f) => f.toLowerCase());
        const colFieldName = meta.colField?.toLowerCase() || '';
        const selectedRowFilters = new Map<number, string>();
        let selectedColItem: string | null = null;

        for (const p of pairs) {
          const rIdx = rowFieldNames.indexOf(p.field);
          if (rIdx >= 0) {
            selectedRowFilters.set(rIdx, p.item);
          } else if (colFieldName && p.field === colFieldName) {
            selectedColItem = p.item;
          } else {
            return new CellError(ErrorType.REF);
          }
        }

        let targetRowOffset = -1;
        if (selectedRowFilters.size === 0) {
          targetRowOffset = meta.rowKeys.length; // Grand Total row
        } else {
          targetRowOffset = meta.rowKeys.findIndex((keyStr) => {
            const parts = keyStr.split(' · ').map((s) => s.trim().toLowerCase());
            if (selectedRowFilters.size === 1 && rowFieldNames.length === 1) {
              return keyStr.trim().toLowerCase() === selectedRowFilters.get(0);
            }
            for (const [fIdx, expectedItem] of selectedRowFilters.entries()) {
              if ((parts[fIdx] ?? '') !== expectedItem) return false;
            }
            return true;
          });
        }
        if (targetRowOffset < 0) return new CellError(ErrorType.REF);

        let targetColOffset = 1;
        if (meta.colField) {
          if (selectedColItem === null) {
            if (!meta.grandTotalColLabel) return new CellError(ErrorType.REF);
            targetColOffset = 1 + meta.colKeys.length;
          } else {
            const cIdx = meta.colKeys.findIndex((ck) => ck.trim().toLowerCase() === selectedColItem);
            if (cIdx < 0) return new CellError(ErrorType.REF);
            targetColOffset = 1 + cIdx;
          }
        }

        const lookupCol = sCoords.col + targetColOffset;
        const lookupRow = sCoords.row + 1 + targetRowOffset;
        if (lookupCol > eCoords.col || lookupRow > eCoords.row) return new CellError(ErrorType.REF);
        const val = hfInstance.getCellValue({ sheet: sheetId, col: lookupCol, row: lookupRow });
        return val === null || val === undefined ? 0 : (val as any);
      }
    }

    // Fallback: scan live grid table anchored at (anchorCol, anchorRow)
    const readStr = (c: number, r: number): string => {
      const v = hfInstance.getCellValue({ sheet: sheetId, col: c, row: r });
      return v === null || v === undefined ? '' : String(v).trim();
    };
    let maxCol = anchorCol;
    while (maxCol < anchorCol + 64 && readStr(maxCol + 1, anchorRow) !== '') maxCol++;
    let maxRow = anchorRow;
    while (maxRow < anchorRow + 200 && readStr(anchorCol, maxRow + 1) !== '') maxRow++;
    if (maxCol === anchorCol || maxRow === anchorRow) return new CellError(ErrorType.REF);

    const colHeaders: string[] = [];
    for (let c = anchorCol + 1; c <= maxCol; c++) {
      colHeaders.push(readStr(c, anchorRow).toLowerCase());
    }
    const rowLabels: string[] = [];
    for (let r = anchorRow + 1; r <= maxRow; r++) {
      rowLabels.push(readStr(anchorCol, r).toLowerCase());
    }

    const cornerField = readStr(anchorCol, anchorRow).toLowerCase();
    let matchedRowIdx = rowLabels.findIndex((lbl) => lbl === 'grand total');
    let matchedColIdx = colHeaders.length === 1 ? 0 : colHeaders.findIndex((h) => h === 'grand total');

    for (const p of pairs) {
      const rMatch = rowLabels.findIndex((lbl) => lbl === p.item);
      const cMatch = colHeaders.findIndex((h) => h === p.item);
      if (cornerField.includes(p.field) && rMatch >= 0) {
        matchedRowIdx = rMatch;
      } else if (cMatch >= 0) {
        matchedColIdx = cMatch;
      } else if (rMatch >= 0) {
        matchedRowIdx = rMatch;
      } else {
        return new CellError(ErrorType.REF);
      }
    }

    if (matchedRowIdx < 0 || matchedColIdx < 0) return new CellError(ErrorType.REF);
    const val = hfInstance.getCellValue({
      sheet: sheetId,
      col: anchorCol + 1 + matchedColIdx,
      row: anchorRow + 1 + matchedRowIdx,
    });
    return val === null || val === undefined ? 0 : (val as any);
  }

  durationFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('DURATION'),
      (
        settlement: number,
        maturity: number,
        coupon: number,
        yld: number,
        frequency: number,
        basis = 0
      ) => {
        if (coupon < 0 || yld < 0) return new CellError(ErrorType.NUM);
        const sched = computeCouponSchedule(settlement, maturity, frequency, basis);
        if (sched instanceof CellError) return sched;
        const freq = Math.trunc(frequency);
        const { coupNum: n, coupDays: e, coupDaysNC: dsc } = sched;
        const yFactor = 1 + yld / freq;
        const c = (100 * coupon) / freq;
        let pvTotal = 0;
        let weighted = 0;
        for (let k = 1; k <= n; k++) {
          const tPeriods = k - 1 + dsc / e;
          const cashFlow = k === n ? c + 100 : c;
          const pv = cashFlow / Math.pow(yFactor, tPeriods);
          pvTotal += pv;
          weighted += (tPeriods / freq) * pv;
        }
        return pvTotal > 0 ? weighted / pvTotal : new CellError(ErrorType.NUM);
      }
    );
  }

  mdurationFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('MDURATION'),
      (
        settlement: number,
        maturity: number,
        coupon: number,
        yld: number,
        frequency: number,
        basis = 0
      ) => {
        if (coupon < 0 || yld < 0) return new CellError(ErrorType.NUM);
        const sched = computeCouponSchedule(settlement, maturity, frequency, basis);
        if (sched instanceof CellError) return sched;
        const freq = Math.trunc(frequency);
        const { coupNum: n, coupDays: e, coupDaysNC: dsc } = sched;
        const yFactor = 1 + yld / freq;
        const c = (100 * coupon) / freq;
        let pvTotal = 0;
        let weighted = 0;
        for (let k = 1; k <= n; k++) {
          const tPeriods = k - 1 + dsc / e;
          const cashFlow = k === n ? c + 100 : c;
          const pv = cashFlow / Math.pow(yFactor, tPeriods);
          pvTotal += pv;
          weighted += (tPeriods / freq) * pv;
        }
        if (pvTotal <= 0) return new CellError(ErrorType.NUM);
        return weighted / pvTotal / yFactor;
      }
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

  cellFn(ast: any, state: any) {
    const infoRaw = ast?.args?.[0] ? this.evaluateAst(ast.args[0], state) : '';
    const infoType = String(
      infoRaw instanceof SimpleRangeValue ? infoRaw.valuesFromTopLeftCorner().flat()[0] ?? '' : infoRaw ?? ''
    )
      .trim()
      .toLowerCase();

    const refAst = ast?.args?.[1];
    let targetCol = state?.formulaAddress?.col ?? 0;
    let targetRow = state?.formulaAddress?.row ?? 0;

    if (refAst?.reference) {
      targetCol = refAst.reference.col ?? targetCol;
      targetRow = refAst.reference.row ?? targetRow;
    } else if (refAst?.start) {
      targetCol = refAst.start.col ?? targetCol;
      targetRow = refAst.start.row ?? targetRow;
    }

    const colName = getCellId(targetCol, 0).replace(/[0-9]/g, '');
    const addressStr = `$${colName}$${targetRow + 1}`;

    if (infoType === 'address') return addressStr;
    if (infoType === 'col') return targetCol + 1;
    if (infoType === 'row') return targetRow + 1;
    if (infoType === 'prefix') return '';
    if (infoType === 'format') return 'G';
    if (infoType === 'width') return 11;

    const evaluatedRef = refAst ? this.evaluateAst(refAst, state) : undefined;
    const val =
      evaluatedRef instanceof SimpleRangeValue
        ? evaluatedRef.valuesFromTopLeftCorner().flat()[0]
        : evaluatedRef;

    if (infoType === 'contents') {
      if (val === undefined || val === null) return '';
      return val as any;
    }
    if (infoType === 'type') {
      if (val === undefined || val === null || val === '') return 'b';
      if (typeof val === 'string') return 'l';
      return 'v';
    }
    if (infoType === 'filename') return 'LatticeWorkbook.xlsx';
    return new CellError(ErrorType.VALUE);
  }

  infoFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('INFO'), (typeText: string) => {
      const key = String(typeText ?? '').trim().toLowerCase();
      switch (key) {
        case 'system':
          return 'pcdos';
        case 'osversion':
          return 'Windows (64-bit) NT 10.00';
        case 'release':
          return '16.0';
        case 'recalc':
          return 'Automatic';
        case 'numfile':
          return Math.max(1, hfInstance?.getSheetNames().length || 1);
        case 'origin':
          return '$A$1';
        case 'directory':
          return '/';
        default:
          return new CellError(ErrorType.VALUE);
      }
    });
  }

  imageFn(ast: any, state: any) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata('IMAGE'),
      (source: string, altText = '', sizing = 0, height?: number, width?: number) => {
        const url = String(source ?? '').trim();
        if (!/^https?:\/\//i.test(url) && !/^data:image\//i.test(url)) {
          return new CellError(ErrorType.VALUE);
        }
        return `${IMAGE_CELL_MARKER_PREFIX}${JSON.stringify({
          url,
          alt: String(altText ?? ''),
          sizing: typeof sizing === 'number' && Number.isFinite(sizing) ? sizing : 0,
          height: typeof height === 'number' && Number.isFinite(height) && height > 0 ? height : undefined,
          width: typeof width === 'number' && Number.isFinite(width) && width > 0 ? width : undefined,
        })}`;
      }
    );
  }

  isOmittedFn(ast: any, state: any) {
    return this.runFunction(ast.args, state, this.metadata('ISOMITTED'), (val: unknown) => {
      return val === '__LATTICE_OMITTED__';
    });
  }

  passthroughFn(ast: any, state: any) {
    const fnName = String(ast?.procedureName || '').toUpperCase();
    if (fnName === 'LAMBDA') {
      return new CellError(ErrorType.VALUE);
    }
    return this.runFunction(ast.args, state, this.metadata(fnName || 'LET'), (...args: any[]): any => {
      return args.length > 0 ? args[args.length - 1] : '';
    });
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

// --- NAMED RANGES & MODERN EXCEL PREPROCESSOR (LET / LAMBDA / MAP / REDUCE / SCAN / BYROW / BYCOL / MAKEARRAY) ---

let activeNamedRanges: NamedRange[] = [];
const namedLambdasMap = new Map<string, string>();
const activeSpillRangesMap = new Map<string, { sheetName: string; endId: CellId }>();

export const setActiveSpillRanges = (
  sheetName: string,
  spills: Array<{ originId: CellId; endId: CellId }>
) => {
  for (const [k, v] of Array.from(activeSpillRangesMap.entries())) {
    if (v.sheetName === sheetName) activeSpillRangesMap.delete(k);
  }
  for (const s of spills) {
    activeSpillRangesMap.set(`${sheetName}!${s.originId.toUpperCase()}`, {
      sheetName,
      endId: s.endId,
    });
  }
};

export const syncNamedRangesToHF = (
  namedRanges: NamedRange[],
  sheets: Array<{ id?: string; name: string; cells: Record<CellId, CellData> }> = []
) => {
  activeNamedRanges = Array.isArray(namedRanges) ? namedRanges : [];
  namedLambdasMap.clear();

  try {
    const existing = hfInstance.listNamedExpressions();
    for (const name of existing) {
      if (name !== 'TRUE' && name !== 'FALSE') {
        try {
          hfInstance.removeNamedExpression(name);
        } catch {
          // ignore removal errors
        }
      }
    }
  } catch {
    // ignore if listNamedExpressions not available
  }

  for (const nr of activeNamedRanges) {
    const upperName = nr.name.trim().toUpperCase();
    if (!upperName || upperName === 'TRUE' || upperName === 'FALSE') continue;
    const rawRef = nr.ref.trim();
    if (!rawRef) continue;

    if (/^=?\s*LAMBDA\s*\(/i.test(rawRef)) {
      const normalizedLambda = rawRef.startsWith('=') ? rawRef.slice(1).trim() : rawRef;
      namedLambdasMap.set(upperName, normalizedLambda);
      continue;
    }

    let expr = rawRef.startsWith('=') ? rawRef : `=${rawRef}`;
    if (!expr.includes('!') && nr.sheetId) {
      const targetSheet = sheets.find((s) => s.id === nr.sheetId || s.name === nr.sheetId);
      if (targetSheet) {
        const safeSheetName = /^[A-Za-z0-9_]+$/.test(targetSheet.name)
          ? targetSheet.name
          : `'${targetSheet.name.replace(/'/g, "''")}'`;
        const body = expr.slice(1).trim();
        if (/^\$?[A-Z]+\$?\d+(?::\$?[A-Z]+\$?\d+)?$/i.test(body)) {
          expr = `=${safeSheetName}!${body}`;
        }
      }
    }

    try {
      hfInstance.addNamedExpression(upperName, expr);
    } catch {
      // ignore invalid named expression syntax
    }
  }
};

const findMatchingParen = (text: string, openIdx: number): number => {
  let depth = 1;
  let inQuotes = false;
  let braceDepth = 0;
  for (let i = openIdx + 1; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        i++;
        continue;
      }
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === '{') braceDepth++;
      else if (ch === '}' && braceDepth > 0) braceDepth--;
      else if (braceDepth === 0) {
        if (ch === '(') depth++;
        else if (ch === ')') {
          depth--;
          if (depth === 0) return i;
        }
      }
    }
  }
  return -1;
};

const splitTopLevelArgs = (inner: string): string[] => {
  if (!inner.trim()) return [];
  const args: string[] = [];
  let current = '';
  let depth = 0;
  let braceDepth = 0;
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
      else if (ch === '{') braceDepth++;
      else if (ch === '}' && braceDepth > 0) braceDepth--;
      else if (ch === ',' && depth === 0 && braceDepth === 0) {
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

const substituteFormulaIdentifiers = (
  expr: string,
  bindings: Record<string, string>
): string => {
  const keys = Object.keys(bindings);
  if (keys.length === 0) return expr;

  const lookup = new Map<string, string>();
  for (const k of keys) {
    lookup.set(k.toUpperCase(), bindings[k]);
  }

  let out = '';
  let i = 0;
  let inQuotes = false;
  while (i < expr.length) {
    const ch = expr[i];
    if (ch === '"') {
      if (inQuotes && expr[i + 1] === '"') {
        out += '""';
        i += 2;
        continue;
      }
      inQuotes = !inQuotes;
      out += ch;
      i++;
      continue;
    }

    if (!inQuotes && /[A-Za-z_]/.test(ch)) {
      const prev = i > 0 ? expr[i - 1] : '';
      if (!/[A-Za-z0-9_.$!]/.test(prev)) {
        let j = i + 1;
        while (j < expr.length && /[A-Za-z0-9_.]/.test(expr[j])) j++;
        const ident = expr.slice(i, j);
        const afterWs = expr.slice(j).match(/^\s*/)?.[0] || '';
        const nextChar = expr[j + afterWs.length] || '';
        const replacement = lookup.get(ident.toUpperCase());

        // Replace identifier unless it is clearly a function invocation (unless it's a bound callable lambda) or sheet qualifier
        if (replacement !== undefined && nextChar !== '!' && (nextChar !== '(' || /^\s*LAMBDA\s*\(/i.test(replacement))) {
          const trimmedRep = replacement.trim();
          const isRangeOrRefOrLiteral =
            /^(?:(?:'(?:''|[^'])*'|[A-Za-z0-9_]+)!)?\$?[A-Z]+\$?\d+(?::\$?[A-Z]+\$?\d+)?$/i.test(trimmedRep) ||
            /^"(?:[^"]|"")*"$/.test(trimmedRep) ||
            /^-?\d+(?:\.\d+)?$/.test(trimmedRep) ||
            /^(?:TRUE|FALSE)$/i.test(trimmedRep) ||
            (/^\{.*\}$/.test(trimmedRep)) ||
            (/^\(.*\)$/.test(trimmedRep));

          out += isRangeOrRefOrLiteral ? trimmedRep : `(${trimmedRep})`;
          i = j;
          continue;
        }
        out += ident;
        i = j;
        continue;
      }
    }

    out += ch;
    i++;
  }

  return out;
};

const toExcelLiteral = (val: unknown): string => {
  if (val === null || val === undefined || val === '') return '""';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return '#NUM!';
    return String(val);
  }
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (val instanceof CellError) return val.message || '#VALUE!';
  if (typeof val === 'object' && val !== null && 'value' in (val as any)) {
    return String((val as any).value || '#VALUE!');
  }
  return `"${String(val).replace(/"/g, '""')}"`;
};

const matrixToInlineArray = (mat: unknown[][]): string => {
  if (mat.length === 0) return '""';
  if (mat.length === 1 && mat[0].length === 1) return toExcelLiteral(mat[0][0]);
  const rowStrs = mat.map((row) => row.map(toExcelLiteral).join(','));
  return `{${rowStrs.join(';')}}`;
};

const parseLambdaDef = (
  rawLambdaExpr: string
): { params: string[]; body: string } | null => {
  const trimmed = rawLambdaExpr.trim();
  const m = trimmed.match(/^LAMBDA\s*\(/i);
  if (!m) return null;
  const openIdx = m[0].length - 1;
  const closeIdx = findMatchingParen(trimmed, openIdx);
  if (closeIdx !== trimmed.length - 1) return null;
  const args = splitTopLevelArgs(trimmed.slice(openIdx + 1, closeIdx));
  if (args.length < 1) return null;
  const body = args[args.length - 1].trim();
  const params = args.slice(0, -1).map((p) => p.trim());
  return { params, body };
};

const resolveArraySourceGrid = (
  expr: string,
  sheetId: number,
  depth: number
): { refsMatrix?: string[][]; valuesMatrix: unknown[][] } => {
  const trimmed = expr.trim();
  const rangeMatch = trimmed.match(
    /^((?:(?:'(?:''|[^'])*'|[A-Za-z0-9_]+)!))?(\$?[A-Z]+\$?\d+):(\$?[A-Z]+\$?\d+)$/i
  );
  if (rangeMatch) {
    const prefix = rangeMatch[1] || '';
    const start = parseCellId(rangeMatch[2].replace(/\$/g, '').toUpperCase());
    const end = parseCellId(rangeMatch[3].replace(/\$/g, '').toUpperCase());
    if (start && end) {
      const r0 = Math.min(start.row, end.row);
      const r1 = Math.max(start.row, end.row);
      const c0 = Math.min(start.col, end.col);
      const c1 = Math.max(start.col, end.col);
      const refsMatrix: string[][] = [];
      for (let r = r0; r <= r1; r++) {
        const rowRefs: string[] = [];
        for (let c = c0; c <= c1; c++) {
          rowRefs.push(`${prefix}${getCellId(c, r)}`);
        }
        refsMatrix.push(rowRefs);
      }
      const rawRes = hfInstance.calculateFormula(`=${trimmed}`, sheetId);
      const valuesMatrix = Array.isArray(rawRes)
        ? (Array.isArray(rawRes[0]) ? (rawRes as unknown[][]) : [rawRes as unknown[]])
        : [[rawRes]];
      return { refsMatrix, valuesMatrix };
    }
  }

  const singleRef = trimmed.match(/^((?:(?:'(?:''|[^'])*'|[A-Za-z0-9_]+)!))?(\$?[A-Z]+\$?\d+)$/i);
  if (singleRef) {
    const rawRes = hfInstance.calculateFormula(`=${trimmed}`, sheetId);
    const valuesMatrix = Array.isArray(rawRes)
      ? (Array.isArray(rawRes[0]) ? (rawRes as unknown[][]) : [rawRes as unknown[]])
      : [[rawRes]];
    return { refsMatrix: [[trimmed]], valuesMatrix };
  }

  const prep = preprocessModernExcelFormulas('=' + trimmed, sheetId, depth + 1);
  const evalRes = hfInstance.calculateFormula(prep, sheetId);
  if (Array.isArray(evalRes)) {
    const valuesMatrix = Array.isArray(evalRes[0])
      ? (evalRes as unknown[][])
      : (evalRes as unknown[]).map((v) => [v]);
    return { valuesMatrix };
  }
  return { valuesMatrix: [[evalRes]] };
};

const ETA_AGG_FUNCTIONS = new Set(['SUM', 'AVERAGE', 'AVG', 'COUNT', 'COUNTA', 'MIN', 'MAX', 'MEDIAN', 'PERCENTOF']);

export const preprocessModernExcelFormulas = (
  formula: string,
  sheetId: number = 0,
  depth: number = 0
): string => {
  if (!formula.startsWith('=') || depth > 12) return formula;

  // Replace active spill references like B1# or Sheet1!B1#
  let working = formula;
  if (working.includes('#')) {
    const activeSheetName = hfInstance.getSheetName(sheetId) || 'Sheet1';
    working = working.replace(
      /(^|[^A-Z0-9_."])((?:(?:'(?:''|[^'])*'|[A-Za-z0-9_]+)!))?(\$?[A-Z]+\$?\d+)#/gi,
      (full, prefix, sheetPart, cellPart) => {
        const cleanCell = cellPart.replace(/\$/g, '').toUpperCase();
        const targetSheet = sheetPart
          ? sheetPart.slice(0, -1).replace(/^'(.*)'$/, '$1').replace(/''/g, "'")
          : activeSheetName;
        const entry = activeSpillRangesMap.get(`${targetSheet}!${cleanCell}`);
        if (!entry) return full;
        return `${prefix}${sheetPart || ''}${cleanCell}:${entry.endId}`;
      }
    );
  }

  const quickPattern = /\b(LET|LAMBDA|MAP|REDUCE|SCAN|BYROW|BYCOL|MAKEARRAY|OFFSET|GROUPBY|PIVOTBY|AREAS|SUBTOTAL)\b/i;
  const hasNamedLambda = namedLambdasMap.size > 0;
  if (!quickPattern.test(working) && !hasNamedLambda) {
    return working;
  }

  let out = '';
  let i = 0;
  let inQuotes = false;

  while (i < working.length) {
    const ch = working[i];
    if (ch === '"') {
      if (inQuotes && working[i + 1] === '"') {
        out += '""';
        i += 2;
        continue;
      }
      inQuotes = !inQuotes;
      out += ch;
      i++;
      continue;
    }

    if (!inQuotes && /[A-Za-z_]/.test(ch)) {
      const prevChar = i > 0 ? working[i - 1] : '';
      if (!/[A-Za-z0-9_.$]/.test(prevChar)) {
        const callMatch = working.slice(i).match(/^([A-Za-z_][A-Za-z0-9_.]*)\s*\(/);
        if (callMatch) {
          const fnUpper = callMatch[1].toUpperCase();
          const openIdx = i + callMatch[0].length - 1;
          const closeIdx = findMatchingParen(working, openIdx);

          if (closeIdx !== -1) {
            const inner = working.slice(openIdx + 1, closeIdx);
            const rawArgs = splitTopLevelArgs(inner);

            // 1. Named LAMBDA function call
            if (namedLambdasMap.has(fnUpper)) {
              const lambdaExpr = namedLambdasMap.get(fnUpper)!;
              const expanded = `${lambdaExpr}(${inner})`;
              const res = preprocessModernExcelFormulas('=' + expanded, sheetId, depth + 1).slice(1);
              out += res;
              i = closeIdx + 1;
              continue;
            }

            // 2. LET(name1, val1, ..., calc)
            if (fnUpper === 'LET') {
              if (rawArgs.length >= 3 && rawArgs.length % 2 === 1) {
                const env: Record<string, string> = {};
                for (let k = 0; k < rawArgs.length - 1; k += 2) {
                  const varName = rawArgs[k].trim();
                  const boundValRaw = substituteFormulaIdentifiers(rawArgs[k + 1].trim(), env);
                  const boundVal = preprocessModernExcelFormulas('=' + boundValRaw, sheetId, depth + 1).slice(1);
                  env[varName] = boundVal;
                }
                const calcExpr = substituteFormulaIdentifiers(rawArgs[rawArgs.length - 1].trim(), env);
                const resolvedCalc = preprocessModernExcelFormulas('=' + calcExpr, sheetId, depth + 1).slice(1);
                out += resolvedCalc;
              } else {
                out += '#VALUE!';
              }
              i = closeIdx + 1;
              continue;
            }

            // 3. Direct LAMBDA(...)(args...)
            if (fnUpper === 'LAMBDA') {
              const afterWs = working.slice(closeIdx + 1).match(/^\s*/)?.[0] || '';
              const nextParenStart = closeIdx + 1 + afterWs.length;
              if (working[nextParenStart] === '(') {
                const invokeClose = findMatchingParen(working, nextParenStart);
                if (invokeClose !== -1) {
                  const callArgs = splitTopLevelArgs(working.slice(nextParenStart + 1, invokeClose));
                  const body = rawArgs[rawArgs.length - 1]?.trim() ?? '';
                  const params = rawArgs.slice(0, -1).map((p) => p.trim());
                  if (callArgs.length > params.length) {
                    out += '#VALUE!';
                  } else {
                    const bindings: Record<string, string> = {};
                    params.forEach((pName, idx) => {
                      const passed = callArgs[idx]?.trim();
                      bindings[pName] = passed ? passed : '"__LATTICE_OMITTED__"';
                    });
                    const boundBody = substituteFormulaIdentifiers(body, bindings);
                    const evaluated = preprocessModernExcelFormulas('=' + boundBody, sheetId, depth + 1).slice(1);
                    out += evaluated;
                  }
                  i = invokeClose + 1;
                  continue;
                }
              }
            }

            // 4. MAP(array1, [array2, ...], lambda)
            if (fnUpper === 'MAP' && rawArgs.length >= 2) {
              const lambdaDef = parseLambdaDef(rawArgs[rawArgs.length - 1]);
              if (lambdaDef && lambdaDef.params.length === rawArgs.length - 1) {
                const resolvedArrays = rawArgs
                  .slice(0, -1)
                  .map((a) => resolveArraySourceGrid(a, sheetId, depth));
                const maxR = Math.max(...resolvedArrays.map((a) => a.valuesMatrix.length));
                const maxC = Math.max(...resolvedArrays.map((a) => a.valuesMatrix[0]?.length || 1));
                const resultGrid: unknown[][] = [];

                for (let r = 0; r < maxR; r++) {
                  const rowOut: unknown[] = [];
                  for (let c = 0; c < maxC; c++) {
                    const bindings: Record<string, string> = {};
                    let err: CellError | null = null;
                    for (let k = 0; k < resolvedArrays.length; k++) {
                      const arr = resolvedArrays[k];
                      if (r >= arr.valuesMatrix.length || c >= (arr.valuesMatrix[r]?.length || 0)) {
                        err = new CellError(ErrorType.NA);
                        break;
                      }
                      const pName = lambdaDef.params[k];
                      bindings[pName] =
                        arr.refsMatrix?.[r]?.[c] ?? toExcelLiteral(arr.valuesMatrix[r][c]);
                    }
                    if (err) {
                      rowOut.push(err);
                    } else {
                      const expr = preprocessModernExcelFormulas(
                        '=' + substituteFormulaIdentifiers(lambdaDef.body, bindings),
                        sheetId,
                        depth + 1
                      );
                      rowOut.push(hfInstance.calculateFormula(expr, sheetId));
                    }
                  }
                  resultGrid.push(rowOut);
                }
                out += matrixToInlineArray(resultGrid);
                i = closeIdx + 1;
                continue;
              }
            }

            // 5. REDUCE(initial_value, array, lambda(acc, val))
            if (fnUpper === 'REDUCE' && rawArgs.length === 3) {
              const lambdaDef = parseLambdaDef(rawArgs[2]);
              if (lambdaDef && lambdaDef.params.length === 2) {
                const initPrep = preprocessModernExcelFormulas('=' + rawArgs[0].trim(), sheetId, depth + 1);
                let accVal = hfInstance.calculateFormula(initPrep, sheetId);
                const { refsMatrix, valuesMatrix } = resolveArraySourceGrid(rawArgs[1], sheetId, depth);
                for (let r = 0; r < valuesMatrix.length; r++) {
                  for (let c = 0; c < (valuesMatrix[r]?.length || 0); c++) {
                    const expr = preprocessModernExcelFormulas(
                      '=' +
                        substituteFormulaIdentifiers(lambdaDef.body, {
                          [lambdaDef.params[0]]: toExcelLiteral(accVal),
                          [lambdaDef.params[1]]: refsMatrix?.[r]?.[c] ?? toExcelLiteral(valuesMatrix[r][c]),
                        }),
                      sheetId,
                      depth + 1
                    );
                    accVal = hfInstance.calculateFormula(expr, sheetId);
                  }
                }
                out += Array.isArray(accVal) ? matrixToInlineArray(accVal as unknown[][]) : toExcelLiteral(accVal);
                i = closeIdx + 1;
                continue;
              }
            }

            // 6. SCAN(initial_value, array, lambda(acc, val))
            if (fnUpper === 'SCAN' && rawArgs.length === 3) {
              const lambdaDef = parseLambdaDef(rawArgs[2]);
              if (lambdaDef && lambdaDef.params.length === 2) {
                const initPrep = preprocessModernExcelFormulas('=' + rawArgs[0].trim(), sheetId, depth + 1);
                let accVal = hfInstance.calculateFormula(initPrep, sheetId);
                const { refsMatrix, valuesMatrix } = resolveArraySourceGrid(rawArgs[1], sheetId, depth);
                const outGrid: unknown[][] = [];
                for (let r = 0; r < valuesMatrix.length; r++) {
                  const rowOut: unknown[] = [];
                  for (let c = 0; c < (valuesMatrix[r]?.length || 0); c++) {
                    const expr = preprocessModernExcelFormulas(
                      '=' +
                        substituteFormulaIdentifiers(lambdaDef.body, {
                          [lambdaDef.params[0]]: toExcelLiteral(accVal),
                          [lambdaDef.params[1]]: refsMatrix?.[r]?.[c] ?? toExcelLiteral(valuesMatrix[r][c]),
                        }),
                      sheetId,
                      depth + 1
                    );
                    accVal = hfInstance.calculateFormula(expr, sheetId);
                    rowOut.push(accVal);
                  }
                  outGrid.push(rowOut);
                }
                out += matrixToInlineArray(outGrid);
                i = closeIdx + 1;
                continue;
              }
            }

            // 7. BYROW(array, lambda(row))
            if (fnUpper === 'BYROW' && rawArgs.length === 2) {
              const lambdaDef = parseLambdaDef(rawArgs[1]);
              if (lambdaDef && lambdaDef.params.length === 1) {
                const { refsMatrix, valuesMatrix } = resolveArraySourceGrid(rawArgs[0], sheetId, depth);
                const outGrid: unknown[][] = [];
                for (let r = 0; r < valuesMatrix.length; r++) {
                  const rowArg = refsMatrix?.[r]?.length
                    ? refsMatrix[r].length === 1
                      ? refsMatrix[r][0]
                      : `${refsMatrix[r][0]}:${refsMatrix[r][refsMatrix[r].length - 1]}`
                    : matrixToInlineArray([valuesMatrix[r]]);
                  const expr = preprocessModernExcelFormulas(
                    '=' + substituteFormulaIdentifiers(lambdaDef.body, { [lambdaDef.params[0]]: rowArg }),
                    sheetId,
                    depth + 1
                  );
                  const val = hfInstance.calculateFormula(expr, sheetId);
                  outGrid.push([Array.isArray(val) ? val[0]?.[0] ?? val[0] : val]);
                }
                out += matrixToInlineArray(outGrid);
                i = closeIdx + 1;
                continue;
              }
            }

            // 8. BYCOL(array, lambda(col))
            if (fnUpper === 'BYCOL' && rawArgs.length === 2) {
              const lambdaDef = parseLambdaDef(rawArgs[1]);
              if (lambdaDef && lambdaDef.params.length === 1) {
                const { refsMatrix, valuesMatrix } = resolveArraySourceGrid(rawArgs[0], sheetId, depth);
                const colCount = valuesMatrix[0]?.length || 0;
                const rowOut: unknown[] = [];
                for (let c = 0; c < colCount; c++) {
                  const colArg = refsMatrix?.length
                    ? refsMatrix.length === 1
                      ? refsMatrix[0][c]
                      : `${refsMatrix[0][c]}:${refsMatrix[refsMatrix.length - 1][c]}`
                    : matrixToInlineArray(valuesMatrix.map((row) => [row[c]]));
                  const expr = preprocessModernExcelFormulas(
                    '=' + substituteFormulaIdentifiers(lambdaDef.body, { [lambdaDef.params[0]]: colArg }),
                    sheetId,
                    depth + 1
                  );
                  const val = hfInstance.calculateFormula(expr, sheetId);
                  rowOut.push(Array.isArray(val) ? val[0]?.[0] ?? val[0] : val);
                }
                out += matrixToInlineArray([rowOut]);
                i = closeIdx + 1;
                continue;
              }
            }

            // 9. MAKEARRAY(rows, cols, lambda(r, c))
            if (fnUpper === 'MAKEARRAY' && rawArgs.length === 3) {
              const lambdaDef = parseLambdaDef(rawArgs[2]);
              if (lambdaDef && lambdaDef.params.length === 2) {
                const rCount = Number(
                  hfInstance.calculateFormula(
                    preprocessModernExcelFormulas('=' + rawArgs[0].trim(), sheetId, depth + 1),
                    sheetId
                  )
                );
                const cCount = Number(
                  hfInstance.calculateFormula(
                    preprocessModernExcelFormulas('=' + rawArgs[1].trim(), sheetId, depth + 1),
                    sheetId
                  )
                );
                if (!Number.isFinite(rCount) || !Number.isFinite(cCount) || rCount < 1 || cCount < 1 || rCount * cCount > 2500) {
                  out += '#VALUE!';
                } else {
                  const outGrid: unknown[][] = [];
                  for (let r = 1; r <= Math.floor(rCount); r++) {
                    const rowOut: unknown[] = [];
                    for (let c = 1; c <= Math.floor(cCount); c++) {
                      const expr = preprocessModernExcelFormulas(
                        '=' +
                          substituteFormulaIdentifiers(lambdaDef.body, {
                            [lambdaDef.params[0]]: String(r),
                            [lambdaDef.params[1]]: String(c),
                          }),
                        sheetId,
                        depth + 1
                      );
                      rowOut.push(hfInstance.calculateFormula(expr, sheetId));
                    }
                    outGrid.push(rowOut);
                  }
                  out += matrixToInlineArray(outGrid);
                }
                i = closeIdx + 1;
                continue;
              }
            }

            // 10. GROUPBY / PIVOTBY eta-lambda keyword normalization (SUM -> "SUM")
            if ((fnUpper === 'GROUPBY' && rawArgs.length >= 3) || (fnUpper === 'PIVOTBY' && rawArgs.length >= 4)) {
              const aggIdx = fnUpper === 'GROUPBY' ? 2 : 3;
              const cand = rawArgs[aggIdx].trim().toUpperCase();
              if (ETA_AGG_FUNCTIONS.has(cand)) {
                rawArgs[aggIdx] = `"${cand}"`;
              }
              const processedArgs = rawArgs.map((arg) =>
                preprocessModernExcelFormulas('=' + arg, sheetId, depth + 1).slice(1)
              );
              out += `${fnUpper}(${processedArgs.join(',')})`;
              i = closeIdx + 1;
              continue;
            }

            // 11. AREAS((A1:B2, C3:D4)) union normalization -> AREAS(A1:B2, C3:D4)
            if (fnUpper === 'AREAS' && rawArgs.length === 1) {
              const innerTrim = rawArgs[0].trim();
              if (innerTrim.startsWith('(') && innerTrim.endsWith(')')) {
                const unionParts = splitTopLevelArgs(innerTrim.slice(1, -1));
                out += `AREAS(${unionParts.join(',')})`;
                i = closeIdx + 1;
                continue;
              }
            }

            // 12. SUBTOTAL(function_num, ref1, [ref2], ...) — true nested-SUBTOTAL exclusion & 101–111 hidden-row skip
            if (fnUpper === 'SUBTOTAL' && rawArgs.length >= 2) {
              const rawCode = preprocessModernExcelFormulas('=' + rawArgs[0].trim(), sheetId, depth + 1);
              let codeNum = Number(rawArgs[0].trim());
              if (Number.isNaN(codeNum)) {
                try {
                  const evalCode = hfInstance.calculateFormula(rawCode, sheetId);
                  codeNum = Number(evalCode);
                } catch {
                  codeNum = NaN;
                }
              }
              const fnInt = Math.trunc(codeNum);
              const ignoreHidden = fnInt >= 101 && fnInt <= 111;
              const baseCode = ignoreHidden ? fnInt - 100 : fnInt;
              const aggFnMap: Record<number, string> = {
                1: 'AVERAGE',
                2: 'COUNT',
                3: 'COUNTA',
                4: 'MAX',
                5: 'MIN',
                6: 'PRODUCT',
                7: 'STDEV.S',
                8: 'STDEV.P',
                9: 'SUM',
                10: 'VAR.S',
                11: 'VAR.P',
              };
              const targetAggFn = aggFnMap[baseCode];
              if (!targetAggFn) {
                out += '#VALUE!';
                i = closeIdx + 1;
                continue;
              }

              const activeSheetName = hfInstance.getSheetName(sheetId) || 'Sheet1';
              const rewrittenRefs: string[] = [];
              let hadRef = false;

              for (const rawRefArg of rawArgs.slice(1)) {
                const trimmedArg = rawRefArg.trim();
                const refMatch = trimmedArg.match(
                  /^((?:(?:'(?:''|[^'])*'|[A-Za-z0-9_]+)!))?(\$?[A-Z]+\$?\d+)(?::(\$?[A-Z]+\$?\d+))?$/i
                );
                if (!refMatch) {
                  rewrittenRefs.push(
                    preprocessModernExcelFormulas('=' + trimmedArg, sheetId, depth + 1).slice(1)
                  );
                  hadRef = true;
                  continue;
                }

                hadRef = true;
                const sheetPrefix = refMatch[1] || '';
                const targetSheetName = sheetPrefix
                  ? sheetPrefix.slice(0, -1).replace(/^'(.*)'$/, '$1').replace(/''/g, "'")
                  : activeSheetName;
                const sCoords = parseCellId(refMatch[2].replace(/\$/g, '').toUpperCase());
                const eCoords = parseCellId((refMatch[3] || refMatch[2]).replace(/\$/g, '').toUpperCase());
                if (!sCoords || !eCoords) continue;

                const minCol = Math.min(sCoords.col, eCoords.col);
                const maxCol = Math.max(sCoords.col, eCoords.col);
                const minRow = Math.min(sCoords.row, eCoords.row);
                const maxRow = Math.max(sCoords.row, eCoords.row);

                const rawFormulas = sheetRawFormulaMap.get(targetSheetName);
                const hiddenSet = ignoreHidden ? sheetHiddenRowsMap.get(targetSheetName) : undefined;

                // Filter column-by-column into contiguous row intervals to preserve clean range refs
                for (let c = minCol; c <= maxCol; c++) {
                  const colChar = numToChar(c);
                  let runStart: number | null = null;
                  for (let r = minRow; r <= maxRow; r++) {
                    const cid = `${colChar}${r + 1}`;
                    const cellRaw = rawFormulas?.get(cid) || '';
                    const isNestedSubtotal = /^\s*=\s*(?:SUBTOTAL|AGGREGATE)\s*\(/i.test(cellRaw);
                    const isHiddenRow = Boolean(hiddenSet?.has(r));
                    const keep = !isNestedSubtotal && !isHiddenRow;

                    if (keep && runStart === null) {
                      runStart = r;
                    } else if (!keep && runStart !== null) {
                      const segRef =
                        runStart === r - 1
                          ? `${sheetPrefix}${colChar}${runStart + 1}`
                          : `${sheetPrefix}${colChar}${runStart + 1}:${colChar}${r}`;
                      rewrittenRefs.push(segRef);
                      runStart = null;
                    }
                  }
                  if (runStart !== null) {
                    const segRef =
                      runStart === maxRow
                        ? `${sheetPrefix}${colChar}${runStart + 1}`
                        : `${sheetPrefix}${colChar}${runStart + 1}:${colChar}${maxRow + 1}`;
                    rewrittenRefs.push(segRef);
                  }
                }
              }

              if (!hadRef) {
                out += '#VALUE!';
              } else if (rewrittenRefs.length === 0) {
                out += baseCode === 9 || baseCode === 2 || baseCode === 3 ? '0' : '#DIV/0!';
              } else {
                out += `${targetAggFn}(${rewrittenRefs.join(',')})`;
              }
              i = closeIdx + 1;
              continue;
            }
          }
        }
      }
    }

    out += ch;
    i++;
  }

  return normalizeOffsetFormulaForHF(out);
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
          const scan = findMatchingParen(formula, openIdx);
          if (scan !== -1) {
            const inner = formula.slice(openIdx + 1, scan);
            const rawArgs = splitTopLevelArgs(inner);
            if (rawArgs.length < 3) {
              out += '#VALUE!';
              i = scan + 1;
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
            i = scan + 1;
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

const normalizeHfInputValue = (raw: string, sheetId: number = 0): string | number | boolean | null => {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  if (raw.startsWith('=')) return preprocessModernExcelFormulas(raw, sheetId);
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
    if (sheetRawFormulaMap.has(oldName)) {
      sheetRawFormulaMap.set(newName, sheetRawFormulaMap.get(oldName)!);
      sheetRawFormulaMap.delete(oldName);
    }
    if (sheetHiddenRowsMap.has(oldName)) {
      sheetHiddenRowsMap.set(newName, sheetHiddenRowsMap.get(oldName)!);
      sheetHiddenRowsMap.delete(oldName);
    }
    if (sheetPivotMetaMap.has(oldName)) {
      sheetPivotMetaMap.set(newName, sheetPivotMetaMap.get(oldName)!);
      sheetPivotMetaMap.delete(oldName);
    }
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
    sheetRawFormulaMap.delete(sheetName);
    sheetHiddenRowsMap.delete(sheetName);
    sheetPivotMetaMap.delete(sheetName);
    if (!hfInstance.doesSheetExist(sheetName)) return;
    const sheetId = hfInstance.getSheetId(sheetName);
    if (sheetId === undefined) return;
    hfInstance.removeSheet(sheetId);
    sheetIdMap.delete(sheetName);
  } catch (e) {
    console.warn(`HF delete failed (${sheetName}):`, e);
  }
};

export const getEffectiveHiddenRows = (sheet: {
  hiddenRows?: number[];
  rowHeights?: Record<number, number>;
}): number[] => {
  const hidden = new Set<number>(Array.isArray(sheet.hiddenRows) ? sheet.hiddenRows : []);
  if (sheet.rowHeights && typeof sheet.rowHeights === 'object') {
    for (const [k, h] of Object.entries(sheet.rowHeights)) {
      const rowIdx = Number(k);
      if (Number.isInteger(rowIdx) && rowIdx >= 0 && h === 0) {
        hidden.add(rowIdx);
      }
    }
  }
  return Array.from(hidden);
};

export const syncWorkbookToHyperFormula = (
  sheets: Array<{
    name: string;
    cells: Record<CellId, CellData>;
    hiddenRows?: number[];
    rowHeights?: Record<number, number>;
    pivotMeta?: PivotSummaryMeta[];
  }>,
  options: { clearRemovedSheets?: boolean; clearSheetContents?: boolean } = {}
) => {
  if (!Array.isArray(sheets)) return;
  try {
    // Populate sheet-level metadata snapshots BEFORE compiling formulas so SUBTOTAL & GETPIVOTDATA see full sheet context
    if (options.clearRemovedSheets) {
      const activeNames = new Set(sheets.map((s) => s.name));
      for (const name of Array.from(sheetRawFormulaMap.keys())) {
        if (!activeNames.has(name)) {
          sheetRawFormulaMap.delete(name);
          sheetHiddenRowsMap.delete(name);
          sheetPivotMetaMap.delete(name);
        }
      }
    }
    for (const sheet of sheets) {
      const hasHiddenInfo = sheet.hiddenRows !== undefined || sheet.rowHeights !== undefined;
      setSheetContextForEvaluator(sheet.name, {
        cells: sheet.cells || {},
        ...(hasHiddenInfo ? { hiddenRows: getEffectiveHiddenRows(sheet) } : {}),
        ...(sheet.pivotMeta !== undefined ? { pivotMeta: sheet.pivotMeta } : {}),
      });
    }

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
          if (cellData?.isSpill && !cellData.raw) continue;
          const coords = parseCellId(id);
          if (!coords) continue;
          const val = normalizeHfInputValue(cellData?.raw ?? '', sheetId);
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

export const syncHyperFormula = (
  cells: Record<CellId, CellData>,
  sheetName: string,
  opts?: { hiddenRows?: number[]; pivotMeta?: PivotSummaryMeta[] }
) => {
  syncWorkbookToHyperFormula([{ name: sheetName, cells, ...opts }], { clearSheetContents: true });
};

export const updateCellInHF = (id: string, raw: string, sheetName: string) => {
  const sheetId = getSheetId(sheetName);
  const coords = parseCellId(id);
  if (!coords) return;

  try {
    let fMap = sheetRawFormulaMap.get(sheetName);
    if (!fMap) {
      fMap = new Map<CellId, string>();
      sheetRawFormulaMap.set(sheetName, fMap);
    }
    const upperId = id.toUpperCase();
    if (raw.startsWith('=')) fMap.set(upperId, raw);
    else fMap.delete(upperId);

    const val = normalizeHfInputValue(raw, sheetId);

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

  try {
    const sheetId = getSheetId(sheetName);
    const normalized = preprocessModernExcelFormulas(balanced, sheetId);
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

// --- DYNAMIC SPILLING ENGINE ---

const formatHFScalarValue = (val: unknown): string => {
  if (val === null || val === undefined) return '';
  if (val instanceof Error) return val.message;
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'object' && val !== null && 'value' in (val as any)) {
    return String((val as any).value);
  }
  return String(val);
};

const DYNAMIC_ARRAY_TRIGGER_RE =
  /\b(UNIQUE|FILTER|SORT|SORTBY|SEQUENCE|RANDARRAY|VSTACK|HSTACK|TAKE|DROP|CHOOSEROWS|CHOOSECOLS|EXPAND|TOCOL|TOROW|WRAPROWS|WRAPCOLS|TEXTSPLIT|GROUPBY|PIVOTBY|TREND|GROWTH|LINEST|LOGEST|FREQUENCY|REGEXEXTRACT|MODE\.MULT|MAP|SCAN|BYROW|BYCOL|MAKEARRAY|MUNIT|MINVERSE|TRIMRANGE)\s*\(/i;

const isDynamicOrInlineArrayFormula = (raw: string): boolean => {
  if (!raw.startsWith('=')) return false;
  if (DYNAMIC_ARRAY_TRIGGER_RE.test(raw)) return true;
  if (/^\s*=\s*\{/.test(raw)) return true;
  return false;
};

export const recalculateSheetWithSpills = (
  cells: Record<CellId, CellData>,
  sheetName: string,
  gridSize: { rows: number; cols: number } = { rows: 1000, cols: 100 },
  merges: Array<string | { startCol: number; startRow: number; endCol: number; endRow: number }> = []
): Record<CellId, CellData> => {
  // Normalize string merges ("A1:B2") into coordinate bounds
  const normalizedMerges: Array<{ startCol: number; startRow: number; endCol: number; endRow: number }> = [];
  for (const m of merges) {
    if (typeof m === 'string') {
      const [sPart, ePart] = m.split(':');
      const s = sPart ? parseCellId(sPart.trim().toUpperCase()) : null;
      const e = parseCellId((ePart || sPart || '').trim().toUpperCase());
      if (s && e) {
        normalizedMerges.push({
          startCol: Math.min(s.col, e.col),
          startRow: Math.min(s.row, e.row),
          endCol: Math.max(s.col, e.col),
          endRow: Math.max(s.row, e.row),
        });
      }
    } else if (m && typeof m === 'object') {
      normalizedMerges.push(m);
    }
  }

  // 1. Strip previous auto-generated spill cells cleanly
  const cleaned: Record<CellId, CellData> = {};
  for (const [id, cell] of Object.entries(cells)) {
    if (cell.isSpill && !cell.raw) continue;
    cleaned[id] = cell.isSpill ? { ...cell, isSpill: undefined, spillSource: undefined } : { ...cell };
  }

  const sheetId = getSheetId(sheetName);
  setActiveSpillRanges(sheetName, []);
  syncHyperFormula(cleaned, sheetName);

  const isCellInAnyMerge = (col: number, row: number, onlyMultiCell = false): boolean => {
    for (const m of normalizedMerges) {
      const cMin = Math.min(m.startCol, m.endCol);
      const cMax = Math.max(m.startCol, m.endCol);
      const rMin = Math.min(m.startRow, m.endRow);
      const rMax = Math.max(m.startRow, m.endRow);
      if (onlyMultiCell && cMin === cMax && rMin === rMax) continue;
      if (col >= cMin && col <= cMax && row >= rMin && row <= rMax) return true;
    }
    return false;
  };

  // Evaluate pass helper so formulas referencing B1# recalculate cleanly after spills resolve
  const resolveSpillsPass = (workingCells: Record<CellId, CellData>): Record<CellId, CellData> => {
    const next: Record<CellId, CellData> = { ...workingCells };
    const newSpillRanges: Array<{ originId: CellId; endId: CellId }> = [];
    const claimedSpillCells = new Set<CellId>();
    const resolvedOriginValues = new Map<CellId, string>();

    // Process formulas deterministically in row-major order
    const formulaIds = Object.keys(next)
      .filter((id) => {
        const c = next[id];
        return c && !c.isSpill && c.raw?.startsWith('=');
      })
      .sort((a, b) => {
        const ca = parseCellId(a);
        const cb = parseCellId(b);
        if (!ca || !cb) return 0;
        return ca.row !== cb.row ? ca.row - cb.row : ca.col - cb.col;
      });

    for (const originId of formulaIds) {
      const originCell = next[originId];
      const originCoords = parseCellId(originId);
      if (!originCell || !originCoords) continue;

      if (!isDynamicOrInlineArrayFormula(originCell.raw)) continue;

      // Skip volatile RANDARRAY double-eval by reading existing HF spilled matrix if present
      let matrix: unknown[][] | null = null;
      if (/\bRANDARRAY\s*\(/i.test(originCell.raw)) {
        const topVal = hfInstance.getCellValue({ sheet: sheetId, col: originCoords.col, row: originCoords.row });
        matrix = [[topVal]];
        // Expand right/down while HF reports matching volatile array neighbors with no raw in cleaned
        let maxR = originCoords.row;
        let maxC = originCoords.col;
        while (maxR + 1 < gridSize.rows && !cleaned[getCellId(originCoords.col, maxR + 1)]?.raw) {
          const probe = hfInstance.getCellValue({ sheet: sheetId, col: originCoords.col, row: maxR + 1 });
          if (probe === null || probe === undefined) break;
          maxR++;
        }
        while (maxC + 1 < gridSize.cols && !cleaned[getCellId(maxC + 1, originCoords.row)]?.raw) {
          const probe = hfInstance.getCellValue({ sheet: sheetId, col: maxC + 1, row: originCoords.row });
          if (probe === null || probe === undefined) break;
          maxC++;
        }
        if (maxR > originCoords.row || maxC > originCoords.col) {
          matrix = [];
          for (let r = originCoords.row; r <= maxR; r++) {
            const rowArr: unknown[] = [];
            for (let c = originCoords.col; c <= maxC; c++) {
              rowArr.push(hfInstance.getCellValue({ sheet: sheetId, col: c, row: r }));
            }
            matrix.push(rowArr);
          }
        }
      } else {
        try {
          const preprocessed = preprocessModernExcelFormulas(originCell.raw, sheetId);
          const calcRes = hfInstance.calculateFormula(preprocessed, sheetId);
          if (Array.isArray(calcRes)) {
            matrix = Array.isArray(calcRes[0])
              ? (calcRes as unknown[][])
              : (calcRes as unknown[]).map((v) => [v]);
          } else {
            matrix = [[calcRes]];
          }
        } catch {
          matrix = [[new CellError(ErrorType.VALUE)]];
        }
      }

      if (!matrix || matrix.length === 0) continue;
      const numRows = matrix.length;
      const numCols = Math.max(1, matrix[0]?.length || 1);

      if (numRows === 1 && numCols === 1) {
        const val = formatHFScalarValue(matrix[0]?.[0]);
        next[originId] = { ...originCell, value: val };
        continue;
      }

      // Check spill obstructions
      let blocked = isCellInAnyMerge(originCoords.col, originCoords.row, true);
      if (!blocked && (originCoords.row + numRows > gridSize.rows || originCoords.col + numCols > gridSize.cols)) {
        blocked = true;
      }

      if (!blocked) {
        for (let r = 0; r < numRows && !blocked; r++) {
          for (let c = 0; c < numCols; c++) {
            if (r === 0 && c === 0) continue;
            const targetId = getCellId(originCoords.col + c, originCoords.row + r);
            const existing = next[targetId];
            if (
              (existing && !existing.isSpill && existing.raw !== undefined && existing.raw !== '') ||
              claimedSpillCells.has(targetId) ||
              isCellInAnyMerge(originCoords.col + c, originCoords.row + r, false)
            ) {
              blocked = true;
              break;
            }
          }
        }
      }

      if (blocked) {
        next[originId] = { ...originCell, value: '#SPILL!' };
        continue;
      }

      // Populate origin and spilled sibling cells
      const originScalar = formatHFScalarValue(matrix[0][0]);
      next[originId] = { ...originCell, value: originScalar };
      resolvedOriginValues.set(originId, originScalar);

      for (let r = 0; r < numRows; r++) {
        for (let c = 0; c < numCols; c++) {
          if (r === 0 && c === 0) continue;
          const targetId = getCellId(originCoords.col + c, originCoords.row + r);
          const scalar = formatHFScalarValue(matrix[r]?.[c]);
          claimedSpillCells.add(targetId);
          next[targetId] = {
            id: targetId,
            raw: '',
            value: scalar,
            isSpill: true,
            spillSource: originId,
          };
        }
      }

      const endId = getCellId(originCoords.col + numCols - 1, originCoords.row + numRows - 1);
      newSpillRanges.push({ originId, endId });
    }

    setActiveSpillRanges(sheetName, newSpillRanges);

    // Sync spill origin + sibling scalar values into HF so HF doesn't mark array formulas as #SPILL! when siblings are populated
    hfInstance.batch(() => {
      for (const [originId, originScalar] of resolvedOriginValues.entries()) {
        const coords = parseCellId(originId);
        if (!coords) continue;
        const val = normalizeHfInputValue(originScalar, sheetId);
        hfInstance.setCellContents({ sheet: sheetId, col: coords.col, row: coords.row }, [[val]]);
      }

      for (const spillId of claimedSpillCells) {
        const coords = parseCellId(spillId);
        const cell = next[spillId];
        if (!coords || !cell) continue;
        const val = normalizeHfInputValue(cell.value ?? '', sheetId);
        hfInstance.setCellContents({ sheet: sheetId, col: coords.col, row: coords.row }, [[val]]);
      }

      // Update any cells referencing # ranges
      for (const id of formulaIds) {
        const raw = next[id]?.raw || '';
        if (raw.includes('#')) {
          const coords = parseCellId(id);
          if (coords) {
            const val = normalizeHfInputValue(raw, sheetId);
            hfInstance.setCellContents({ sheet: sheetId, col: coords.col, row: coords.row }, [[val]]);
          }
        }
      }
    });

    // Update all non-blocked scalar formula cells
    for (const id of formulaIds) {
      const c = next[id];
      if (!c || c.value === '#SPILL!') continue;
      if (isDynamicOrInlineArrayFormula(c.raw) && !c.raw.includes('#')) continue;
      const freshVal = getCellValueFromHF(id, sheetName);
      next[id] = { ...c, value: freshVal };
    }

    return next;
  };

  let resolved = resolveSpillsPass(cleaned);
  // If any formula uses spill-range `#` operator (e.g. =SUM(B1#) or =SORT(B1#)), run one follow-up pass
  const hasSpillRef = Object.values(resolved).some((c) => !c.isSpill && c.raw?.startsWith('=') && c.raw.includes('#'));
  if (hasSpillRef) {
    resolved = resolveSpillsPass(resolved);
  }

  return resolved;
};

// --- FORMULA AUDITING UTILITIES ---

export const traceFormulaPrecedents = (
  formula: string,
  _cells?: Record<CellId, CellData>
): {
  cells: CellId[];
  ranges: Array<{ startCol: number; startRow: number; endCol: number; endRow: number }>;
} => {
  if (!formula || !formula.startsWith('=')) return { cells: [], ranges: [] };

  // Strip quoted strings so text inside quotes is never treated as cell refs
  const unquoted = formula.replace(/"(?:[^"]|"")*"/g, '""');
  const rangeSet = new Map<string, { startCol: number; startRow: number; endCol: number; endRow: number }>();
  const singleSet = new Set<CellId>();

  // Match ranges like A1:B5 (ignoring cross-sheet Sheet2!A1:B5 for local grid overlay)
  const rangeRe = /(^|[^A-Z0-9_!])(\$?[A-Z]+\$?\d+):(\$?[A-Z]+\$?\d+)(?![A-Z0-9_(])/gi;
  let masked = unquoted;
  let m: RegExpExecArray | null;
  while ((m = rangeRe.exec(unquoted)) !== null) {
    const start = parseCellId(m[2].replace(/\$/g, '').toUpperCase());
    const end = parseCellId(m[3].replace(/\$/g, '').toUpperCase());
    if (start && end) {
      const startCol = Math.min(start.col, end.col);
      const endCol = Math.max(start.col, end.col);
      const startRow = Math.min(start.row, end.row);
      const endRow = Math.max(start.row, end.row);
      const key = `${startCol},${startRow},${endCol},${endRow}`;
      rangeSet.set(key, { startCol, startRow, endCol, endRow });
    }
    masked = masked.replace(m[0], ' '.repeat(m[0].length));
  }

  const cellRe = /(^|[^A-Z0-9_!])(\$?[A-Z]+\$?\d+)(?![A-Z0-9_(])/gi;
  while ((m = cellRe.exec(masked)) !== null) {
    const clean = m[2].replace(/\$/g, '').toUpperCase();
    if (parseCellId(clean)) singleSet.add(clean);
  }

  return {
    cells: Array.from(singleSet),
    ranges: Array.from(rangeSet.values()),
  };
};

export const traceFormulaDependents = (
  targetCellId: CellId,
  cells: Record<CellId, CellData>
): CellId[] => {
  const coords = parseCellId(targetCellId.toUpperCase());
  if (!coords) return [];
  const normTarget = targetCellId.toUpperCase();
  const dependents: CellId[] = [];

  for (const [id, cell] of Object.entries(cells)) {
    if (!cell?.raw?.startsWith('=')) continue;
    if (id.toUpperCase() === normTarget) continue;
    const { cells: directCells, ranges } = traceFormulaPrecedents(cell.raw, cells);
    if (directCells.includes(normTarget)) {
      dependents.push(id);
      continue;
    }
    const inRange = ranges.some(
      (r) => coords.col >= r.startCol && coords.col <= r.endCol && coords.row >= r.startRow && coords.row <= r.endRow
    );
    if (inRange) {
      dependents.push(id);
    }
  }

  return dependents;
};

export interface FormulaEvalStep {
  expression: string;
  highlightStart: number;
  highlightEnd: number;
  evaluated: string;
}

export const evaluateFormulaSteps = (
  formula: string,
  _cells: Record<CellId, CellData>,
  sheetName: string = 'Sheet1'
): FormulaEvalStep[] => {
  if (!formula || !formula.startsWith('=')) return [];
  const sheetId = getSheetId(sheetName);
  const steps: FormulaEvalStep[] = [];
  let current = preprocessModernExcelFormulas(formula, sheetId);

  for (let iter = 0; iter < 15; iter++) {
    // Find innermost function call `FN(...)` without nested `(` inside
    const innerFnMatch = current.match(/([A-Z_][A-Z0-9_.]*)\(([^()"]*?(?:"(?:[^"]|"")*"[^()"]*?)*)\)/i);
    if (innerFnMatch && innerFnMatch.index !== undefined) {
      const subExpr = innerFnMatch[0];
      const start = innerFnMatch.index;
      const end = start + subExpr.length;
      const res = hfInstance.calculateFormula('=' + subExpr, sheetId);
      const valStr = Array.isArray(res)
        ? matrixToInlineArray(Array.isArray(res[0]) ? (res as unknown[][]) : [res as unknown[]])
        : toExcelLiteral(res);
      steps.push({
        expression: current,
        highlightStart: start,
        highlightEnd: end,
        evaluated: Array.isArray(res) ? valStr : formatHFScalarValue(res),
      });
      current = current.slice(0, start) + valStr + current.slice(end);
      if (current === '=' + valStr) break;
      continue;
    }

    // Next check standalone cell/range references inside current expression
    const refMatch = current.match(/([A-Z]+\d+(?::[A-Z]+\d+)?)/i);
    if (refMatch && refMatch.index !== undefined) {
      const subExpr = refMatch[1];
      const start = refMatch.index;
      const end = start + subExpr.length;
      const res = hfInstance.calculateFormula('=' + subExpr, sheetId);
      const literal = Array.isArray(res)
        ? matrixToInlineArray(Array.isArray(res[0]) ? (res as unknown[][]) : [res as unknown[]])
        : toExcelLiteral(res);
      steps.push({
        expression: current,
        highlightStart: start,
        highlightEnd: end,
        evaluated: Array.isArray(res) ? literal : formatHFScalarValue(res),
      });
      current = current.slice(0, start) + literal + current.slice(end);
      continue;
    }

    // Final full expression evaluation
    const finalRes = hfInstance.calculateFormula(current, sheetId);
    const finalStr = Array.isArray(finalRes)
      ? matrixToInlineArray(Array.isArray(finalRes[0]) ? (finalRes as unknown[][]) : [finalRes as unknown[]])
      : formatHFScalarValue(finalRes);
    steps.push({
      expression: current,
      highlightStart: 1,
      highlightEnd: current.length,
      evaluated: finalStr,
    });
    break;
  }

  return steps;
};

