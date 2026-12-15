import { FUNCTION_DEFINITIONS, FUNCTION_NAMES } from '../app/constants/functionDefinitions';
import { charToNum } from './helpers';
import { autoCloseFormulaParens, isIncompleteFormula } from './formulaSelection';

export interface FormulaDiagnostic {
  severity: 'error' | 'warning';
  code:
    | 'missing-equals'
    | 'empty-equals'
    | 'unclosed-quote'
    | 'unbalanced-parens'
    | 'extra-closing-paren'
    | 'trailing-operator'
    | 'empty-arg'
    | 'unknown-function'
    | 'arg-count'
    | 'invalid-ref'
    | 'error-literal'
    | 'semicolon-separator'
    | 'range-dots';
  message: string;
  quickFixLabel?: string;
  quickFixValue?: string;
}

const levenshtein = (a: string, b: string): number => {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
};

const findClosestFunctionName = (name: string): string | null => {
  const upper = name.toUpperCase();
  if (FUNCTION_DEFINITIONS[upper]) return null;
  let best: string | null = null;
  let bestDist = Infinity;
  for (const candidate of FUNCTION_NAMES) {
    if (candidate.startsWith(upper) && candidate.length - upper.length <= 2) {
      return candidate;
    }
    const dist = levenshtein(upper, candidate);
    if (dist < bestDist) {
      bestDist = dist;
      best = candidate;
    }
  }
  if (best && bestDist <= Math.max(2, Math.floor(upper.length / 2))) {
    return best;
  }
  return null;
};

/**
 * Masks double-quoted string literals with spaces while keeping identical string indices.
 */
const maskQuotedStrings = (text: string): { masked: string; unclosedQuote: boolean } => {
  let masked = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      masked += '"';
      inQuotes = !inQuotes;
    } else {
      masked += inQuotes ? ' ' : ch;
    }
  }
  return { masked, unclosedQuote: inQuotes };
};

/**
 * Parses arguments inside a function call starting right after '('.
 */
const inspectFunctionCallArgs = (
  masked: string,
  openParenIndex: number
): { isClosed: boolean; closeIndex: number; argCount: number; hasEmptyMiddleArg: boolean } => {
  let depth = 1;
  let idx = openParenIndex + 1;
  let commaCount = 0;
  let hasContentInCurrentArg = false;
  let hasEmptyMiddleArg = false;

  while (idx < masked.length && depth > 0) {
    const ch = masked[idx];
    if (ch === '(') {
      depth++;
      hasContentInCurrentArg = true;
    } else if (ch === ')') {
      depth--;
      if (depth === 0) {
        if (commaCount > 0 && !hasContentInCurrentArg) {
          hasEmptyMiddleArg = true;
        }
        const argCount = commaCount === 0 ? (hasContentInCurrentArg ? 1 : 0) : commaCount + 1;
        return { isClosed: true, closeIndex: idx, argCount, hasEmptyMiddleArg };
      }
      hasContentInCurrentArg = true;
    } else if (ch === ',' && depth === 1) {
      if (!hasContentInCurrentArg) {
        hasEmptyMiddleArg = true;
      }
      commaCount++;
      hasContentInCurrentArg = false;
    } else if (!/\s/.test(ch)) {
      hasContentInCurrentArg = true;
    }
    idx++;
  }

  const argCount = commaCount === 0 ? (hasContentInCurrentArg ? 1 : 0) : commaCount + 1;
  return { isClosed: false, closeIndex: masked.length - 1, argCount, hasEmptyMiddleArg };
};

const MAX_EXCEL_COL = 16383; // XFD
const MAX_EXCEL_ROW = 1048576;

/**
 * Validates formula or unprefixed function-like text against Lattice/Excel format rules
 * and FUNCTION_DEFINITIONS, returning prioritized diagnostics + 1-click quick fixes.
 */
export const validateFormulaFormat = (rawInput: string): FormulaDiagnostic[] => {
  const diagnostics: FormulaDiagnostic[] = [];
  if (!rawInput) return diagnostics;

  const trimmed = rawInput.trim();
  if (!trimmed) return diagnostics;

  // 1. Detect unprefixed formula lookalikes (e.g. "SUM(A1:A5)" or "A1+B1")
  if (!trimmed.startsWith('=')) {
    const fnCallMatch = trimmed.match(/^([A-Za-z][A-Za-z0-9_.]*)\s*\(/);
    if (fnCallMatch) {
      const fnUpper = fnCallMatch[1].toUpperCase();
      if (FUNCTION_DEFINITIONS[fnUpper]) {
        diagnostics.push({
          severity: 'warning',
          code: 'missing-equals',
          message: `Formula looks missing leading '=' before ${fnUpper}(...).`,
          quickFixLabel: `Add '='`,
          quickFixValue: `=${trimmed}`,
        });
        return diagnostics;
      }
    }
    if (/^\$?[A-Za-z]{1,3}\$?[1-9][0-9]*\s*[+\-*/^&]\s*\$?[A-Za-z0-9_.$]+/.test(trimmed)) {
      diagnostics.push({
        severity: 'warning',
        code: 'missing-equals',
        message: `Cell expression missing leading '=' — will be treated as plain text.`,
        quickFixLabel: `Add '='`,
        quickFixValue: `=${trimmed}`,
      });
    }
    return diagnostics;
  }

  if (trimmed === '=') {
    diagnostics.push({
      severity: 'warning',
      code: 'empty-equals',
      message: `Enter a function, cell reference, or calculation after '='.`,
    });
    return diagnostics;
  }

  const { masked, unclosedQuote } = maskQuotedStrings(rawInput);

  if (unclosedQuote) {
    diagnostics.push({
      severity: 'error',
      code: 'unclosed-quote',
      message: `Unclosed text quotation mark (").`,
      quickFixLabel: `Close '"'`,
      quickFixValue: `${rawInput}"`,
    });
  }

  // 2. Check parenthesis balance outside quotes
  let parenDepth = 0;
  let extraClosing = false;
  for (let i = 1; i < masked.length; i++) {
    if (masked[i] === '(') parenDepth++;
    else if (masked[i] === ')') {
      parenDepth--;
      if (parenDepth < 0) {
        extraClosing = true;
        break;
      }
    }
  }

  if (extraClosing) {
    diagnostics.push({
      severity: 'error',
      code: 'extra-closing-paren',
      message: `Unexpected closing parenthesis ')' without a matching '('.`,
    });
  } else if (parenDepth > 0) {
    diagnostics.push({
      severity: 'warning',
      code: 'unbalanced-parens',
      message: `Missing ${parenDepth} closing parenthes${parenDepth === 1 ? 'is' : 'es'} ')'.`,
      quickFixLabel: `Close ')'`,
      quickFixValue: autoCloseFormulaParens(rawInput),
    });
  }

  // 3. Check embedded formula error literals outside quotes
  const errLitMatch = masked.match(/#(REF!|DIV\/0!|VALUE!|NAME\?|N\/A|NUM!|NULL!|CYCLE!|SPILL!)/i);
  if (errLitMatch) {
    diagnostics.push({
      severity: 'error',
      code: 'error-literal',
      message: `Formula contains an error token (${errLitMatch[0].toUpperCase()}).`,
    });
  }

  // 4. Inspect all function calls outside quotes
  const fnRegex = /([A-Za-z][A-Za-z0-9_.]*)\s*\(/g;
  let fnMatch: RegExpExecArray | null;
  while ((fnMatch = fnRegex.exec(masked)) !== null) {
    const rawFnName = fnMatch[1];
    const fnUpper = rawFnName.toUpperCase();
    const openIdx = fnMatch.index + fnMatch[0].lastIndexOf('(');
    const def = FUNCTION_DEFINITIONS[fnUpper];

    if (!def) {
      const suggestion = findClosestFunctionName(fnUpper);
      const startIdx = fnMatch.index;
      const endIdx = startIdx + rawFnName.length;
      diagnostics.push({
        severity: 'error',
        code: 'unknown-function',
        message: suggestion
          ? `Unknown function "${fnUpper}". Did you mean ${suggestion}?`
          : `Unknown function "${fnUpper}".`,
        quickFixLabel: suggestion ? `Use ${suggestion}` : undefined,
        quickFixValue: suggestion
          ? `${rawInput.slice(0, startIdx)}${suggestion}${rawInput.slice(endIdx)}`
          : undefined,
      });
      continue;
    }

    const { isClosed, argCount, hasEmptyMiddleArg } = inspectFunctionCallArgs(masked, openIdx);
    const hasVariadic = def.params.some((p) => p.includes('...'));
    const maxArgs = hasVariadic ? Infinity : def.params.length;

    if (argCount > maxArgs) {
      diagnostics.push({
        severity: 'error',
        code: 'arg-count',
        message: `${fnUpper} accepts at most ${maxArgs} argument${maxArgs === 1 ? '' : 's'} (got ${argCount}).`,
      });
    } else if (isClosed && argCount < def.minArgs) {
      diagnostics.push({
        severity: 'error',
        code: 'arg-count',
        message: `${fnUpper} requires at least ${def.minArgs} argument${def.minArgs === 1 ? '' : 's'} (got ${argCount}).`,
      });
    } else if (hasEmptyMiddleArg && isClosed) {
      diagnostics.push({
        severity: 'warning',
        code: 'empty-arg',
        message: `Empty argument inside ${fnUpper}(...) — check trailing or repeated commas.`,
      });
    }
  }

  // 5. Detect invalid cell references (row 0 or impossible col like A0, AAAA1) outside quotes
  const badRefRegex = /(?:^|[^A-Za-z0-9_!])(\$?[A-Za-z]{1,6}\$?0+)(?![0-9A-Za-z_(])/g;
  const badZeroMatch = badRefRegex.exec(masked);
  if (badZeroMatch) {
    diagnostics.push({
      severity: 'error',
      code: 'invalid-ref',
      message: `Invalid cell reference "${badZeroMatch[1]}" — row numbers start at 1.`,
    });
  } else {
    const refTokenRegex = /(?:^|[^A-Za-z0-9_!])(\$?[A-Za-z]{4,}\$?[1-9][0-9]*)(?![A-Za-z0-9_(])/g;
    let overRef: RegExpExecArray | null;
    while ((overRef = refTokenRegex.exec(masked)) !== null) {
      const cleaned = overRef[1].replace(/\$/g, '').toUpperCase();
      const parts = cleaned.match(/^([A-Z]+)([0-9]+)$/);
      if (parts) {
        const colIdx = charToNum(parts[1]);
        const rowNum = parseInt(parts[2], 10);
        if (colIdx > MAX_EXCEL_COL || rowNum > MAX_EXCEL_ROW) {
          diagnostics.push({
            severity: 'error',
            code: 'invalid-ref',
            message: `Reference "${overRef[1]}" exceeds maximum Excel grid bounds (XFD1048576).`,
          });
          break;
        }
      }
    }
  }

  // 5b. Detect range typos like A1..B5 instead of A1:B5 or dangling colons like A1: / :B4 outside quotes
  const dotRangeRegex = /(\$?[A-Za-z]{1,3}\$?[1-9][0-9]*)\.\.(\$?[A-Za-z]{1,3}\$?[1-9][0-9]*)/g;
  if (dotRangeRegex.test(masked)) {
    const fixed = rawInput.replace(
      /("[^"]*(?:""[^"]*)*")|(\$?[A-Za-z]{1,3}\$?[1-9][0-9]*)\.\.(\$?[A-Za-z]{1,3}\$?[1-9][0-9]*)/g,
      (m, qStr, c1, c2) => (qStr ? qStr : `${c1}:${c2}`)
    );
    diagnostics.push({
      severity: 'warning',
      code: 'range-dots',
      message: `Use colon ':' instead of '..' for cell ranges (e.g. A1:B5).`,
      quickFixLabel: `Use ':'`,
      quickFixValue: fixed,
    });
  }

  const danglingColonRegex = /(?:^|[^A-Za-z0-9_$\]]):\s*\$?[A-Za-z]{1,3}\$?[1-9][0-9]*|\$?[A-Za-z]{1,3}\$?[1-9][0-9]*\s*:(?!\s*\$?[A-Za-z])/g;
  if (danglingColonRegex.test(masked)) {
    diagnostics.push({
      severity: 'error',
      code: 'invalid-ref',
      message: `Incomplete cell range around ':' — provide both start and end cells (e.g. B2:B4).`,
    });
  }

  // 5c. Detect semicolon ';' argument separator outside quotes (Excel comma locale is expected)
  if (masked.includes(';')) {
    const fixed = rawInput.replace(/("[^"]*(?:""[^"]*)*")|;/g, (m, qStr) => (qStr ? qStr : ','));
    diagnostics.push({
      severity: 'warning',
      code: 'semicolon-separator',
      message: `Use comma ',' instead of semicolon ';' to separate function arguments.`,
      quickFixLabel: `Use ','`,
      quickFixValue: fixed,
    });
  }

  // 6. Trailing incomplete operator at end of trimmed formula (when paren balance ok or otherwise)
  const trimmedMasked = masked.trimEnd();
  if (/[+\-*/^&<>=,:]$/.test(trimmedMasked) && trimmedMasked !== '=') {
    diagnostics.push({
      severity: 'warning',
      code: 'trailing-operator',
      message: `Formula ends with operator "${trimmedMasked.slice(-1)}" — add the next value or reference.`,
    });
  }

  return diagnostics.sort((a, b) => {
    if (a.severity === b.severity) return 0;
    return a.severity === 'error' ? -1 : 1;
  });
};

/**
 * Returns a human-readable explanation for calculated spreadsheet error values.
 */
export const explainFormulaError = (displayValue: string | undefined | null): string | null => {
  if (!displayValue) return null;
  const upper = String(displayValue).trim().toUpperCase();
  if (!upper.startsWith('#')) return null;

  switch (upper) {
    case '#DIV/0!':
      return 'Division by zero or an empty divisor cell.';
    case '#VALUE!':
      return 'Incompatible argument or text value where a number was expected.';
    case '#NAME?':
      return 'Unrecognized function name or undefined label — check spelling.';
    case '#REF!':
      return 'Invalid cell reference (target row/column may have been deleted).';
    case '#N/A':
      return 'Lookup could not find a matching value.';
    case '#NUM!':
      return 'Invalid numeric value or result is out of representable range.';
    case '#CYCLE!':
      return 'Circular reference detected — a cell refers back to itself.';
    case '#SPILL!':
      return 'Array result cannot spill into non-empty adjacent cells.';
    case '#NULL!':
      return 'Ranges specified do not intersect.';
    case '#ERROR!':
    case '#ERR':
      return 'Formula syntax error — check parentheses, quotes, and operators.';
    default:
      return upper.endsWith('!') || upper.endsWith('?') ? `Formula evaluation error (${upper}).` : null;
  }
};

/**
 * Produces a post-commit diagnostic notice whenever a user finishes editing a cell
 * with malformed formula syntax, missing leading '=', or an evaluation error (#NAME?, #DIV/0!, etc.).
 */
export const getPostCommitFormulaNotice = (
  rawValue: string,
  calculatedValue: string | undefined | null,
  cellId: string
): { message: string; variant: 'warning' | 'error' } | null => {
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  const diagnostics = validateFormulaFormat(rawValue);
  const evalExplanation = explainFormulaError(calculatedValue);
  const primary = diagnostics[0];

  if (evalExplanation) {
    const code = String(calculatedValue || '').trim().toUpperCase();
    const detail = primary ? primary.message : evalExplanation;
    return {
      variant: 'error',
      message: `Formula error in ${cellId} (${code}): ${detail}`,
    };
  }

  if (primary) {
    return {
      variant: primary.severity === 'error' ? 'error' : 'warning',
      message: `Formula warning in ${cellId}: ${primary.message}`,
    };
  }

  return null;
};

/**
 * Filters noisy mid-typing diagnostics while user is actively typing or picking cells on the grid,
 * preserving genuine structural typos (unknown function, invalid ref, extra closing paren).
 */
export const filterLiveFormulaDiagnostics = (
  rawInput: string,
  options: { isEditing?: boolean; isPicking?: boolean } = {}
): FormulaDiagnostic[] => {
  const diagnostics = validateFormulaFormat(rawInput);
  if (!options.isEditing && !options.isPicking) {
    return diagnostics;
  }

  const trimmedEnd = rawInput.trimEnd();
  const isMidToken = /[=(,+\-*/^&<>:]$/.test(trimmedEnd);

  return diagnostics.filter((diag) => {
    if (diag.code === 'empty-equals' || diag.code === 'trailing-operator') {
      return false;
    }
    if (diag.code === 'unbalanced-parens' && (options.isPicking || isMidToken)) {
      return false;
    }
    if (diag.code === 'empty-arg' && options.isPicking) {
      return false;
    }
    return true;
  });
};

/**
 * Suppresses alarming red evaluation errors (#ERROR!, #VALUE!, #NAME?) while a user is
 * still typing an incomplete formula (e.g. "=SUM(" or "=A1+").
 */
export const shouldSuppressLiveFormulaError = (
  rawInput: string,
  isEditing: boolean,
  previewIsError: boolean
): boolean => {
  if (!isEditing || !previewIsError) return false;
  if (!rawInput.startsWith('=')) return false;
  return isIncompleteFormula(rawInput);
};

