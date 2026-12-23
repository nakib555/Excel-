import { CellData, CellId } from '../types';
import { getCellId, parseCellId } from './helpers';

export interface FlashFillPatch {
  cellId: CellId;
  value: string;
}

export interface FlashFillResult {
  patches: FlashFillPatch[];
  targetCol: number;
  sourceCols: number[];
  reason?: string;
}

type TextCaseMode = 'raw' | 'lower' | 'upper' | 'proper';

interface ExtractedPart {
  label: string;
  apply: (src: string) => string | null;
}

const toProperCase = (text: string): string =>
  text.replace(/\b([a-zA-Z])([a-zA-Z']*)/g, (_, first: string, rest: string) =>
    `${first.toUpperCase()}${rest.toLowerCase()}`
  );

const applyCaseMode = (value: string, mode: TextCaseMode): string => {
  switch (mode) {
    case 'lower':
      return value.toLowerCase();
    case 'upper':
      return value.toUpperCase();
    case 'proper':
      return toProperCase(value);
    default:
      return value;
  }
};

const getCellDisplayText = (cell: CellData | undefined): string => {
  if (!cell) return '';
  if (cell.value !== undefined && cell.value !== null && cell.value !== '') {
    return String(cell.value);
  }
  return cell.raw ?? '';
};

const hasNonEmptyValue = (cell: CellData | undefined): boolean =>
  getCellDisplayText(cell).trim().length > 0;

const COMMON_DELIMITERS = [' ', ',', '-', '_', '@', '/', '.', ':', '|', ';'] as const;

const buildSingleExtractors = (): ExtractedPart[] => {
  const extractors: ExtractedPart[] = [
    { label: 'full', apply: (s) => s },
    { label: 'trim', apply: (s) => s.trim() },
    { label: 'firstChar', apply: (s) => (s.trim().length > 0 ? s.trim().charAt(0) : null) },
    { label: 'lastChar', apply: (s) => (s.trim().length > 0 ? s.trim().charAt(s.trim().length - 1) : null) },
    {
      label: 'firstWord',
      apply: (s) => {
        const parts = s.trim().split(/[\s,]+/).filter(Boolean);
        return parts.length > 0 ? parts[0] : null;
      },
    },
    {
      label: 'lastWord',
      apply: (s) => {
        const parts = s.trim().split(/[\s,]+/).filter(Boolean);
        return parts.length > 0 ? parts[parts.length - 1] : null;
      },
    },
    {
      label: 'middleWord',
      apply: (s) => {
        const parts = s.trim().split(/\s+/).filter(Boolean);
        return parts.length >= 3 ? parts.slice(1, -1).join(' ') : null;
      },
    },
    {
      label: 'lastWordInitial',
      apply: (s) => {
        const parts = s.trim().split(/\s+/).filter(Boolean);
        return parts.length > 0 ? parts[parts.length - 1].charAt(0) : null;
      },
    },
    {
      label: 'initialsTight',
      apply: (s) => {
        const parts = s.trim().split(/[\s._-]+/).filter(Boolean);
        return parts.length >= 2 ? parts.map((p) => p.charAt(0).toUpperCase()).join('') : null;
      },
    },
    {
      label: 'initialsDotted',
      apply: (s) => {
        const parts = s.trim().split(/[\s._-]+/).filter(Boolean);
        return parts.length >= 2 ? `${parts.map((p) => p.charAt(0).toUpperCase()).join('.')}.` : null;
      },
    },
    {
      label: 'digitsOnly',
      apply: (s) => {
        const d = s.replace(/\D+/g, '');
        return d.length > 0 ? d : null;
      },
    },
    {
      label: 'firstNumber',
      apply: (s) => {
        const m = s.match(/-?\d+(?:\.\d+)?/);
        return m ? m[0] : null;
      },
    },
    {
      label: 'lastNumber',
      apply: (s) => {
        const m = s.match(/\d+(?:\.\d+)?/g);
        return m && m.length > 0 ? m[m.length - 1] : null;
      },
    },
    {
      label: 'lettersOnly',
      apply: (s) => {
        const l = s.replace(/[^A-Za-z]+/g, '');
        return l.length > 0 ? l : null;
      },
    },
    {
      label: 'emailDomainBase',
      apply: (s) => {
        const at = s.indexOf('@');
        if (at < 0) return null;
        const domain = s.slice(at + 1).trim();
        const dot = domain.indexOf('.');
        return dot > 0 ? domain.slice(0, dot) : domain || null;
      },
    },
  ];

  // Delimiter before / after / nth token rules
  for (const delim of COMMON_DELIMITERS) {
    extractors.push({
      label: `before_first_${delim}`,
      apply: (s) => {
        const idx = s.indexOf(delim);
        return idx > 0 ? s.slice(0, idx).trim() : null;
      },
    });
    extractors.push({
      label: `after_first_${delim}`,
      apply: (s) => {
        const idx = s.indexOf(delim);
        return idx >= 0 ? s.slice(idx + delim.length).trim() : null;
      },
    });
    extractors.push({
      label: `before_last_${delim}`,
      apply: (s) => {
        const idx = s.lastIndexOf(delim);
        return idx > 0 ? s.slice(0, idx).trim() : null;
      },
    });
    extractors.push({
      label: `after_last_${delim}`,
      apply: (s) => {
        const idx = s.lastIndexOf(delim);
        return idx >= 0 ? s.slice(idx + delim.length).trim() : null;
      },
    });
  }

  // Word index extractors 0..3
  for (let i = 0; i < 4; i++) {
    extractors.push({
      label: `word_${i}`,
      apply: (s) => {
        const parts = s.trim().split(/\s+/).filter(Boolean);
        return i < parts.length ? parts[i] : null;
      },
    });
  }

  // Negative word index from end (-2)
  extractors.push({
    label: 'word_from_end_2',
    apply: (s) => {
      const parts = s.trim().split(/\s+/).filter(Boolean);
      return parts.length >= 2 ? parts[parts.length - 2] : null;
    },
  });

  // Fixed-length prefix/suffix (e.g. first N chars 1..6 or last N chars 1..6)
  for (let len = 1; len <= 6; len++) {
    extractors.push({
      label: `left_${len}`,
      apply: (s) => {
        const trimmed = s.trim();
        return trimmed.length >= len ? trimmed.slice(0, len) : null;
      },
    });
    extractors.push({
      label: `right_${len}`,
      apply: (s) => {
        const trimmed = s.trim();
        return trimmed.length >= len ? trimmed.slice(-len) : null;
      },
    });
  }

  return extractors;
};

const EXTRACTORS = buildSingleExtractors();
const CASE_MODES: TextCaseMode[] = ['raw', 'proper', 'lower', 'upper'];

interface ExampleRow {
  row: number;
  sources: string[];
  target: string;
}

type CandidateProgram = {
  score: number;
  run: (sources: string[]) => string | null;
};

const allExamplesMatch = (
  examples: ExampleRow[],
  fn: (sources: string[]) => string | null
): boolean => {
  for (const ex of examples) {
    const out = fn(ex.sources);
    if (out === null || out !== ex.target) return false;
  }
  return true;
};

/**
 * Infers a digit formatting mask like "(###) ###-####" or "###-##-####" when
 * every example maps digit counts consistently to non-digit punctuation + digit groups.
 */
const tryDigitMaskProgram = (examples: ExampleRow[]): CandidateProgram | null => {
  if (examples.length === 0) return null;
  const srcCount = examples[0].sources.length;

  for (let colIdx = 0; colIdx < srcCount; colIdx++) {
    const ex0SrcDigits = examples[0].sources[colIdx].replace(/\D+/g, '');
    const ex0TargetDigits = examples[0].target.replace(/\D+/g, '');
    if (!ex0SrcDigits || ex0SrcDigits !== ex0TargetDigits) continue;
    // Must contain some non-digit punctuation/formatting in target
    if (/^\d+$/.test(examples[0].target)) continue;

    const mask = examples[0].target.replace(/\d/g, '#');
    const runner = (sources: string[]): string | null => {
      const digits = (sources[colIdx] ?? '').replace(/\D+/g, '');
      const needed = (mask.match(/#/g) || []).length;
      if (digits.length !== needed) return null;
      let dPos = 0;
      let out = '';
      for (const ch of mask) {
        out += ch === '#' ? digits[dPos++] : ch;
      }
      return out;
    };
    if (allExamplesMatch(examples, runner)) {
      return { score: 92, run: runner };
    }
  }
  return null;
};

/**
 * Infers single-column extraction + optional fixed prefix/suffix wrapping + case mode.
 */
const trySingleColumnPrograms = (examples: ExampleRow[]): CandidateProgram[] => {
  const results: CandidateProgram[] = [];
  if (examples.length === 0) return results;
  const srcCount = examples[0].sources.length;
  const ex0Target = examples[0].target;

  for (let colIdx = 0; colIdx < srcCount; colIdx++) {
    for (const ext of EXTRACTORS) {
      const base0 = ext.apply(examples[0].sources[colIdx]);
      if (base0 === null || base0.length === 0) continue;

      for (const mode of CASE_MODES) {
        const piece0 = applyCaseMode(base0, mode);
        if (!piece0) continue;

        // Direct exact match
        if (piece0 === ex0Target) {
          const fn = (sources: string[]): string | null => {
            const v = ext.apply(sources[colIdx] ?? '');
            return v === null ? null : applyCaseMode(v, mode);
          };
          if (allExamplesMatch(examples, fn)) {
            const basePriority =
              ext.label === 'full' || ext.label === 'trim'
                ? 100
                : ext.label.startsWith('left_') || ext.label.startsWith('right_')
                  ? 70
                  : 88;
            const modeBonus = mode === 'raw' ? 4 : 2;
            results.push({ score: basePriority + modeBonus, run: fn });
          }
          continue;
        }

        // Prefix/Suffix wrapped match (e.g., "EMP-" + col, or "(" + word + ")")
        const matchAt = ex0Target.indexOf(piece0);
        if (matchAt >= 0 && piece0.length >= 2) {
          const prefix = ex0Target.slice(0, matchAt);
          const suffix = ex0Target.slice(matchAt + piece0.length);
          const fn = (sources: string[]): string | null => {
            const v = ext.apply(sources[colIdx] ?? '');
            if (v === null) return null;
            return `${prefix}${applyCaseMode(v, mode)}${suffix}`;
          };
          if (allExamplesMatch(examples, fn)) {
            const literalPenalty = (prefix.length + suffix.length) * 0.5;
            results.push({ score: 80 - literalPenalty, run: fn });
          }
        }
      }
    }
  }
  return results;
};

interface SegmentToken {
  start: number;
  end: number;
  colIdx: number;
  extractor: ExtractedPart;
  mode: TextCaseMode;
  weight: number;
}

type RecipeStep =
  | { kind: 'literal'; text: string }
  | { kind: 'col'; colIdx: number; extractor: ExtractedPart; mode: TextCaseMode };

/**
 * Composes multiple tokens from one or more source columns (e.g. "Doe, John",
 * "j.doe@company.com", "John D.", "$99 USD") using DP over the first example's output.
 */
const tryMultiTokenComposition = (examples: ExampleRow[]): CandidateProgram[] => {
  if (examples.length === 0) return [];
  const ex0 = examples[0];
  const target0 = ex0.target;
  const maxCols = ex0.sources.length;
  const tokensByStart: SegmentToken[][] = Array.from({ length: target0.length + 1 }, () => []);

  // Only inspect high-signal semantic extractors to avoid spurious 1-char false positives
  const semanticExtractors = EXTRACTORS.filter(
    (e) =>
      e.label === 'trim' ||
      e.label === 'firstWord' ||
      e.label === 'lastWord' ||
      e.label === 'middleWord' ||
      e.label === 'firstChar' ||
      e.label === 'lastWordInitial' ||
      e.label === 'digitsOnly' ||
      e.label === 'firstNumber' ||
      e.label === 'lettersOnly' ||
      e.label === 'emailDomainBase' ||
      e.label.startsWith('word_') ||
      e.label.startsWith('before_first_') ||
      e.label.startsWith('after_first_') ||
      e.label.startsWith('before_last_') ||
      e.label.startsWith('after_last_')
  );

  for (let colIdx = 0; colIdx < maxCols; colIdx++) {
    const rawVal = ex0.sources[colIdx] ?? '';
    if (!rawVal.trim()) continue;
    for (const ext of semanticExtractors) {
      const piece = ext.apply(rawVal);
      if (!piece) continue;
      for (const mode of CASE_MODES) {
        const rendered = applyCaseMode(piece, mode);
        if (!rendered) continue;

        let searchFrom = 0;
        const isAlphaNum = (ch: string): boolean => /[A-Za-z0-9]/.test(ch);
        while (searchFrom < target0.length) {
          const idx = target0.indexOf(rendered, searchFrom);
          if (idx === -1) break;
          const prevCh = idx > 0 ? target0[idx - 1] : '';
          const nextCh = idx + rendered.length < target0.length ? target0[idx + rendered.length] : '';
          const onDelimiterBoundary = !isAlphaNum(prevCh) && !isAlphaNum(nextCh);
          // Encourage multi-char semantic tokens; only allow 1-char initials on clean delimiter boundaries
          const isInitialExt = ext.label === 'firstChar' || ext.label === 'lastWordInitial';
          if (rendered.length >= 2 || (isInitialExt && onDelimiterBoundary)) {
            const weight =
              rendered.length * 4 +
              (ext.label === 'trim' ? 5 : 0) +
              (ext.label === 'firstWord' || ext.label === 'lastWord' ? 4 : 0) +
              (mode === 'raw' ? 1 : 0);
            tokensByStart[idx].push({
              start: idx,
              end: idx + rendered.length,
              colIdx,
              extractor: ext,
              mode,
              weight,
            });
          }
          searchFrom = idx + 1;
        }
      }
    }
  }

  // Generate top N decompositions using recursive beam search over target0
  const recipes: { steps: RecipeStep[]; score: number }[] = [];

  const search = (pos: number, steps: RecipeStep[], literalChars: number, tokenScore: number, colTokensUsed: number) => {
    if (recipes.length > 250) return;
    if (pos === target0.length) {
      if (colTokensUsed >= 1) {
        recipes.push({
          steps,
          score: tokenScore - literalChars * 1.5 + colTokensUsed * 6,
        });
      }
      return;
    }

    const candidates = tokensByStart[pos]
      .slice()
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 6);

    for (const tok of candidates) {
      search(
        tok.end,
        [...steps, { kind: 'col', colIdx: tok.colIdx, extractor: tok.extractor, mode: tok.mode }],
        literalChars,
        tokenScore + tok.weight,
        colTokensUsed + 1
      );
    }

    // Also allow advancing a literal separator chunk up to the next token boundary
    let nextPos = pos + 1;
    while (nextPos < target0.length && tokensByStart[nextPos].length === 0) {
      nextPos++;
    }
    const litText = target0.slice(pos, nextPos);
    const prev = steps[steps.length - 1];
    const nextSteps =
      prev && prev.kind === 'literal'
        ? [...steps.slice(0, -1), { kind: 'literal' as const, text: prev.text + litText }]
        : [...steps, { kind: 'literal' as const, text: litText }];
    search(nextPos, nextSteps, literalChars + litText.length, tokenScore, colTokensUsed);
  };

  search(0, [], 0, 0, 0);
  recipes.sort((a, b) => b.score - a.score);

  const validPrograms: CandidateProgram[] = [];
  for (const recipe of recipes) {
    const fn = (sources: string[]): string | null => {
      let out = '';
      for (const step of recipe.steps) {
        if (step.kind === 'literal') {
          out += step.text;
        } else {
          const v = step.extractor.apply(sources[step.colIdx] ?? '');
          if (v === null) return null;
          out += applyCaseMode(v, step.mode);
        }
      }
      return out;
    };
    if (allExamplesMatch(examples, fn)) {
      validPrograms.push({ score: 84 + Math.min(12, recipe.score * 0.2), run: fn });
      if (validPrograms.length >= 4) break;
    }
  }
  return validPrograms;
};

/**
 * Infers Flash Fill patches for empty cells in the active column based on
 * populated example cells and contiguous adjacent source columns.
 */
export const computeFlashFillPatches = (
  cells: Record<CellId, CellData>,
  activeCell: CellId,
  selectionRange: CellId[],
  gridSize: { rows: number; cols: number }
): FlashFillResult => {
  const parsedActive = parseCellId(activeCell);
  if (!parsedActive) {
    return { patches: [], targetCol: 0, sourceCols: [], reason: 'Invalid active cell.' };
  }

  const targetCol = parsedActive.col;

  // Determine source columns immediately contiguous to targetCol (prefer left, fallback right)
  const hasColumnDataNearRow = (colIdx: number, anchorRow: number): boolean => {
    const minCheck = Math.max(0, anchorRow - 5);
    const maxCheck = Math.min(gridSize.rows - 1, anchorRow + 20);
    for (let r = minCheck; r <= maxCheck; r++) {
      if (hasNonEmptyValue(cells[getCellId(colIdx, r)])) return true;
    }
    // Check whole column if none nearby
    for (let r = 0; r < gridSize.rows; r++) {
      if (hasNonEmptyValue(cells[getCellId(colIdx, r)])) return true;
    }
    return false;
  };

  const leftCols: number[] = [];
  for (let c = targetCol - 1; c >= 0; c--) {
    if (hasColumnDataNearRow(c, parsedActive.row)) {
      leftCols.unshift(c);
    } else {
      break;
    }
  }

  const rightCols: number[] = [];
  if (leftCols.length === 0) {
    for (let c = targetCol + 1; c < gridSize.cols; c++) {
      if (hasColumnDataNearRow(c, parsedActive.row)) {
        rightCols.push(c);
      } else {
        break;
      }
    }
  }

  const sourceCols = leftCols.length > 0 ? leftCols : rightCols;
  if (sourceCols.length === 0) {
    return {
      patches: [],
      targetCol,
      sourceCols: [],
      reason: 'Flash Fill needs adjacent non-empty source data next to the active column.',
    };
  }

  // Determine contiguous row span around the active cell (or explicit multi-row selection)
  const rowHasSourceData = (r: number): boolean =>
    sourceCols.some((c) => hasNonEmptyValue(cells[getCellId(c, r)]));

  const selectedTargetRows = selectionRange
    .map((id) => parseCellId(id))
    .filter((p): p is { col: number; row: number } => Boolean(p && p.col === targetCol))
    .map((p) => p.row);

  let minRow: number;
  let maxRow: number;

  if (new Set(selectedTargetRows).size > 1) {
    minRow = Math.min(...selectedTargetRows);
    maxRow = Math.max(...selectedTargetRows);
    // Include any preceding contiguous example rows above selection so training still works
    while (minRow > 0 && (rowHasSourceData(minRow - 1) || hasNonEmptyValue(cells[getCellId(targetCol, minRow - 1)]))) {
      minRow--;
    }
  } else {
    let startR = parsedActive.row;
    if (!rowHasSourceData(startR) && startR > 0 && rowHasSourceData(startR - 1)) {
      startR = startR - 1;
    }
    if (!rowHasSourceData(startR)) {
      return {
        patches: [],
        targetCol,
        sourceCols,
        reason: 'Select a cell adjacent to populated source data to run Flash Fill.',
      };
    }
    minRow = startR;
    maxRow = startR;
    while (minRow > 0 && (rowHasSourceData(minRow - 1) || hasNonEmptyValue(cells[getCellId(targetCol, minRow - 1)]))) {
      minRow--;
    }
    while (
      maxRow < gridSize.rows - 1 &&
      (rowHasSourceData(maxRow + 1) || hasNonEmptyValue(cells[getCellId(targetCol, maxRow + 1)]))
    ) {
      maxRow++;
    }
  }

  // Collect all candidate rows in [minRow..maxRow] that have source data
  const dataRows: { row: number; sources: string[]; target: string | null }[] = [];
  for (let r = minRow; r <= maxRow; r++) {
    if (!rowHasSourceData(r)) continue;
    const sources = sourceCols.map((c) => getCellDisplayText(cells[getCellId(c, r)]));
    const targetCell = cells[getCellId(targetCol, r)];
    const target = hasNonEmptyValue(targetCell) ? getCellDisplayText(targetCell) : null;
    dataRows.push({ row: r, sources, target });
  }

  const examplesAll = dataRows.filter((d): d is ExampleRow => d.target !== null);
  const emptyRows = dataRows.filter((d) => d.target === null);

  if (examplesAll.length === 0) {
    return {
      patches: [],
      targetCol,
      sourceCols,
      reason: 'Enter at least one example output in the target column before running Flash Fill.',
    };
  }

  if (emptyRows.length === 0) {
    return {
      patches: [],
      targetCol,
      sourceCols,
      reason: 'No empty cells found in this column range to Flash Fill.',
    };
  }

  const synthesizeBestProgram = (examples: ExampleRow[]): CandidateProgram | null => {
    const candidates: CandidateProgram[] = [
      ...trySingleColumnPrograms(examples),
      ...tryMultiTokenComposition(examples),
    ];
    const maskProg = tryDigitMaskProgram(examples);
    if (maskProg) candidates.push(maskProg);

    candidates.sort((a, b) => b.score - a.score);
    return candidates[0] ?? null;
  };

  let bestProgram = synthesizeBestProgram(examplesAll);

  // If no single rule fits ALL filled rows AND there are >= 2 filled rows, the top row may be a table header (e.g. A1="Name", B1="First")!
  if (!bestProgram && examplesAll.length >= 2 && examplesAll[0].row === minRow) {
    bestProgram = synthesizeBestProgram(examplesAll.slice(1));
  }

  if (!bestProgram) {
    return {
      patches: [],
      targetCol,
      sourceCols,
      reason: 'Could not infer a consistent Flash Fill pattern from the provided example(s). Try adding one more example.',
    };
  }

  const patches: FlashFillPatch[] = [];
  for (const rowItem of emptyRows) {
    const produced = bestProgram.run(rowItem.sources);
    if (produced !== null && produced !== '') {
      patches.push({
        cellId: getCellId(targetCol, rowItem.row),
        value: produced,
      });
    }
  }

  if (patches.length === 0) {
    return {
      patches: [],
      targetCol,
      sourceCols,
      reason: 'Inferred pattern produced no fillable values for the remaining rows.',
    };
  }

  return {
    patches,
    targetCol,
    sourceCols,
  };
};
