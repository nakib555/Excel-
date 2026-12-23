import { CellData, CellId } from '../types';
import {
  getCellValueFromHF,
  syncWorkbookToHyperFormula,
  updateCellInHF,
} from './evaluator';
import { isCellLockedOnProtectedSheet, parseCellId } from './helpers';

export interface GoalSeekSheetInput {
  id?: string;
  name: string;
  cells: Record<CellId, CellData>;
  styles?: Record<string, any>;
  isProtected?: boolean;
}

export interface GoalSeekInput {
  sheets: GoalSeekSheetInput[];
  targetSheetName: string;
  targetCellId: CellId;
  desiredValue: number;
  changingSheetName?: string;
  changingCellId: CellId;
  maxIterations?: number;
  tolerance?: number;
}

export interface GoalSeekResult {
  converged: boolean;
  solution: number | null;
  achievedValue: number | null;
  initialChangingValue: number;
  initialTargetValue: number | null;
  iterations: number;
  error?: string;
}

const normalizeCellRef = (ref: string): CellId =>
  ref.trim().toUpperCase().replace(/\$/g, '');

const cleanSolutionPrecision = (val: number): number => {
  if (!Number.isFinite(val)) return val;
  if (Math.abs(val) < 1e-12) return 0;
  return Number(val.toPrecision(12));
};

/**
 * Evaluates numerical Goal Seek (What-If Analysis) over the workbook using
 * HyperFormula without mutating the React sheet state. Restores HF state on exit.
 */
export const solveGoalSeek = (input: GoalSeekInput): GoalSeekResult => {
  const {
    sheets,
    targetSheetName,
    desiredValue,
    changingSheetName = targetSheetName,
    maxIterations = 100,
    tolerance = 1e-6,
  } = input;

  const targetCellId = normalizeCellRef(input.targetCellId);
  const changingCellId = normalizeCellRef(input.changingCellId);

  const fail = (
    error: string,
    initialChangingValue = 0,
    initialTargetValue: number | null = null
  ): GoalSeekResult => ({
    converged: false,
    solution: null,
    achievedValue: initialTargetValue,
    initialChangingValue,
    initialTargetValue,
    iterations: 0,
    error,
  });

  if (!parseCellId(targetCellId)) {
    return fail(`Invalid target cell reference "${input.targetCellId}".`);
  }
  if (!parseCellId(changingCellId)) {
    return fail(`Invalid changing cell reference "${input.changingCellId}".`);
  }
  if (!Number.isFinite(desiredValue)) {
    return fail('Target value must be a valid finite number.');
  }
  if (targetSheetName === changingSheetName && targetCellId === changingCellId) {
    return fail('"Set cell" and "By changing cell" must be different cells.');
  }

  const targetSheet = sheets.find((s) => s.name === targetSheetName);
  const changingSheet = sheets.find((s) => s.name === changingSheetName);
  if (!targetSheet || !changingSheet) {
    return fail('Referenced worksheet could not be found.');
  }

  const targetCell = targetSheet.cells[targetCellId];
  const changingCell = changingSheet.cells[changingCellId];

  if (!targetCell || !(targetCell.raw || '').trim().startsWith('=')) {
    return fail(`Set cell ${targetCellId} must contain a formula.`);
  }
  if (changingCell && (changingCell.raw || '').trim().startsWith('=')) {
    return fail(`By changing cell ${changingCellId} cannot contain a formula.`);
  }

  const changingStyle = changingCell?.styleId ? changingSheet.styles?.[changingCell.styleId] : undefined;
  if (isCellLockedOnProtectedSheet(changingSheet.isProtected, changingStyle)) {
    return fail(`By changing cell ${changingCellId} is locked on a protected sheet.`);
  }

  const parsedInitial = Number(changingCell?.raw ?? changingCell?.value ?? 0);
  if (changingCell?.raw && changingCell.raw.trim() !== '' && !Number.isFinite(parsedInitial)) {
    return fail(`By changing cell ${changingCellId} must contain a numeric value or be blank.`);
  }
  const initialChangingValue = Number.isFinite(parsedInitial) ? parsedInitial : 0;

  let evalCount = 0;
  let initialTargetValue: number | null = null;

  try {
    syncWorkbookToHyperFormula(sheets, { clearSheetContents: true });

    const evaluateAt = (x: number): number | null => {
      if (!Number.isFinite(x)) return null;
      evalCount++;
      updateCellInHF(changingCellId, String(x), changingSheetName);
      const rawOut = getCellValueFromHF(targetCellId, targetSheetName);
      if (!rawOut || rawOut.startsWith('#')) return null;
      const num = Number(rawOut);
      return Number.isFinite(num) ? num : null;
    };

    const g0 = (() => {
      const v0 = evaluateAt(initialChangingValue);
      initialTargetValue = v0;
      return v0 === null ? null : v0 - desiredValue;
    })();

    let bestX = initialChangingValue;
    let bestF = initialTargetValue;
    let bestErr = g0 === null ? Infinity : Math.abs(g0);

    const record = (x: number, fx: number | null): number | null => {
      if (fx === null) return null;
      const g = fx - desiredValue;
      const err = Math.abs(g);
      if (err < bestErr) {
        bestErr = err;
        bestX = x;
        bestF = fx;
      }
      return g;
    };

    if (g0 !== null && Math.abs(g0) <= tolerance) {
      return {
        converged: true,
        solution: cleanSolutionPrecision(initialChangingValue),
        achievedValue: initialTargetValue,
        initialChangingValue,
        initialTargetValue,
        iterations: 0,
      };
    }

    // Check if the formula even depends on changingCell by probing nearby steps
    let bracketLo: { x: number; g: number } | null = null;
    let bracketHi: { x: number; g: number } | null = null;

    const considerBracket = (x1: number, g1: number, x2: number, g2: number) => {
      if (g1 * g2 <= 0) {
        if (x1 <= x2) {
          bracketLo = { x: x1, g: g1 };
          bracketHi = { x: x2, g: g2 };
        } else {
          bracketLo = { x: x2, g: g2 };
          bracketHi = { x: x1, g: g1 };
        }
      }
    };

    // Start point for secant
    let xPrev = initialChangingValue;
    let gPrev = g0;
    if (gPrev === null) {
      // Initial value hit domain error (e.g. division by zero when starting from 0) -> probe nearby starting points
      const seedCandidates = [1, -1, 0.5, 0.05, 10, 100, -10];
      for (const seed of seedCandidates) {
        const fx = evaluateAt(seed);
        const g = record(seed, fx);
        if (g !== null) {
          xPrev = seed;
          gPrev = g;
          break;
        }
      }
      if (gPrev === null) {
        return fail('Formula could not evaluate to a valid number near starting value.', initialChangingValue, initialTargetValue);
      }
    }

    const baseStep = Math.max(1e-4, Math.abs(xPrev) * 1e-4);
    let xCurr = xPrev + baseStep;
    let gCurr = record(xCurr, evaluateAt(xCurr));
    if (gCurr === null) {
      xCurr = xPrev - baseStep;
      gCurr = record(xCurr, evaluateAt(xCurr));
    }

    if (gCurr !== null) {
      considerBracket(xPrev, gPrev, xCurr, gCurr);
    }

    // Damped Secant phase (fast superlinear convergence + discovers brackets automatically)
    let iterations = 0;
    if (gCurr !== null && !bracketLo) {
      const maxSecant = Math.min(45, maxIterations);
      for (let i = 0; i < maxSecant; i++) {
        iterations++;
        if (Math.abs(gCurr) <= tolerance) break;

        const dg = gCurr - gPrev;
        if (Math.abs(dg) < 1e-15) {
          break; // Flat derivative -> fall through to bracket scan
        }

        const rawStep = (-gCurr * (xCurr - xPrev)) / dg;
        // Trust-region cap to prevent huge jumps into invalid domains
        const maxAllowedStep = Math.max(100, Math.abs(xCurr) * 5 + 10);
        let step = Math.max(-maxAllowedStep, Math.min(maxAllowedStep, rawStep));

        let accepted = false;
        for (let halve = 0; halve < 10; halve++) {
          const xTrial = xCurr + step;
          const fTrial = evaluateAt(xTrial);
          const gTrial = record(xTrial, fTrial);
          if (gTrial !== null) {
            if (gTrial * gCurr <= 0) {
              considerBracket(xCurr, gCurr, xTrial, gTrial);
              xPrev = xCurr;
              gPrev = gCurr;
              xCurr = xTrial;
              gCurr = gTrial;
              accepted = true;
              break;
            }
            if (Math.abs(gTrial) < Math.abs(gCurr) * 2 || halve >= 5) {
              xPrev = xCurr;
              gPrev = gCurr;
              xCurr = xTrial;
              gCurr = gTrial;
              accepted = true;
              break;
            }
          }
          step *= 0.5;
        }
        if (!accepted || bracketLo) break;
      }
    }

    // Multi-scale outward bracket discovery if secant didn't already converge or bracket
    if (bestErr > tolerance && !bracketLo) {
      const anchor = Number.isFinite(xCurr) ? xCurr : initialChangingValue;
      const offsets = [
        0.001, -0.001, 0.01, -0.01, 0.05, -0.05, 0.25, -0.25,
        1, -1, 5, -5, 25, -25, 100, -100, 1000, -1000, 10000, -10000,
      ];
      let lastValidX = anchor;
      let lastValidG = gCurr ?? gPrev;
      const samples: Array<{ x: number; g: number }> = [{ x: lastValidX, g: lastValidG }];

      for (const off of offsets) {
        const xt = anchor + off;
        const fx = evaluateAt(xt);
        const gt = record(xt, fx);
        if (gt === null) continue;
        if (Math.abs(gt) <= tolerance) {
          bracketLo = { x: xt, g: gt };
          bracketHi = { x: xt, g: gt };
          break;
        }
        samples.push({ x: xt, g: gt });
        if (gt * lastValidG <= 0) {
          considerBracket(lastValidX, lastValidG, xt, gt);
          break;
        }
        // Check against any earlier sample too
        for (const prevSample of samples) {
          if (gt * prevSample.g <= 0) {
            considerBracket(prevSample.x, prevSample.g, xt, gt);
            break;
          }
        }
        if (bracketLo) break;
      }
    }

    // Safeguarded Secant + Bisection inside verified bracket [bracketLo, bracketHi]
    if (bracketLo && bracketHi && bestErr > tolerance) {
      let lo = bracketLo;
      let hi = bracketHi;
      let stallCount = 0;

      while (iterations < maxIterations && bestErr > tolerance) {
        iterations++;
        if (Math.abs(hi.x - lo.x) <= 1e-12 * (1 + Math.abs(lo.x))) break;

        let nextX: number;
        const denom = hi.g - lo.g;
        const useSecant = stallCount < 2 && Math.abs(denom) > 1e-15;
        if (useSecant) {
          const secX = lo.x - (lo.g * (hi.x - lo.x)) / denom;
          const margin = (hi.x - lo.x) * 0.05;
          nextX = secX > lo.x + margin && secX < hi.x - margin ? secX : 0.5 * (lo.x + hi.x);
        } else {
          nextX = 0.5 * (lo.x + hi.x);
        }

        const fNext = evaluateAt(nextX);
        const gNext = record(nextX, fNext);
        if (gNext === null) {
          nextX = 0.5 * (lo.x + hi.x);
          const fMid = evaluateAt(nextX);
          const gMid = record(nextX, fMid);
          if (gMid === null) break;
          if (gMid * lo.g <= 0) hi = { x: nextX, g: gMid };
          else lo = { x: nextX, g: gMid };
          stallCount = 0;
          continue;
        }

        if (Math.abs(gNext) <= tolerance) break;

        const prevWidth = hi.x - lo.x;
        if (gNext * lo.g <= 0) {
          hi = { x: nextX, g: gNext };
        } else {
          lo = { x: nextX, g: gNext };
        }
        const nextWidth = hi.x - lo.x;
        stallCount = nextWidth > prevWidth * 0.7 ? stallCount + 1 : 0;
      }
    }

    const converged = bestErr <= Math.max(tolerance, 1e-4 * Math.max(1, Math.abs(desiredValue)));
    return {
      converged,
      solution: cleanSolutionPrecision(bestX),
      achievedValue: bestF,
      initialChangingValue,
      initialTargetValue,
      iterations: Math.max(iterations, evalCount > 0 ? 1 : 0),
      ...(converged
        ? {}
        : {
            error: `Could not reach ${desiredValue} exactly (closest result: ${bestF ?? 'N/A'}). You can still apply the closest value found.`,
          }),
    };
  } finally {
    // Always leave HyperFormula synchronized cleanly with the untouched input sheets
    syncWorkbookToHyperFormula(sheets, { clearSheetContents: true });
  }
};
