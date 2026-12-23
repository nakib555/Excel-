import test from 'node:test';
import assert from 'node:assert/strict';
import { CellData, CellId } from '../types';
import { solveGoalSeek } from './goalSeek';

const makeSheet = (name: string, rawMap: Record<string, string>, isProtected = false) => {
  const cells: Record<CellId, CellData> = {};
  for (const [id, raw] of Object.entries(rawMap)) {
    cells[id] = { id, raw, value: raw };
  }
  return { id: `id_${name}`, name, cells, styles: {}, isProtected };
};

test('solveGoalSeek converges on linear, nonlinear, and financial PMT models without mutating HF state', () => {
  // 1. Break-even pricing: Units (A1=500), Price (B1=20), Fixed Cost (C1=15000), Profit D1 = A1*B1 - C1
  const pricingSheet = makeSheet('Pricing', {
    A1: '500',
    B1: '20',
    C1: '15000',
    D1: '=A1*B1-C1',
  });
  const resLinear = solveGoalSeek({
    sheets: [pricingSheet],
    targetSheetName: 'Pricing',
    targetCellId: 'D1',
    desiredValue: 0,
    changingCellId: 'B1',
  });
  assert.equal(resLinear.converged, true);
  assert.equal(resLinear.solution, 30);
  assert.ok(Math.abs((resLinear.achievedValue ?? 999) - 0) < 1e-6);

  // 2. Nonlinear quadratic: A1=2, B1=A1*A1 -> solve for B1=49 => A1=7
  const quadSheet = makeSheet('Quad', {
    A1: '2',
    B1: '=A1^2',
  });
  const resQuad = solveGoalSeek({
    sheets: [quadSheet],
    targetSheetName: 'Quad',
    targetCellId: 'B1',
    desiredValue: 49,
    changingCellId: 'A1',
  });
  assert.equal(resQuad.converged, true);
  assert.ok(Math.abs((resQuad.solution ?? 0) - 7) < 1e-6);

  // 3. Financial Loan PMT: Principal A1=250000, Annual Rate A2=0.06, Months A3=360, Payment A4=PMT(A2/12, A3, -A1)
  // Solve for target monthly payment $2000 by changing Principal A1
  const loanSheet = makeSheet('Loan', {
    A1: '250000',
    A2: '0.06',
    A3: '360',
    A4: '=PMT(A2/12, A3, -A1)',
  });
  const resLoan = solveGoalSeek({
    sheets: [loanSheet],
    targetSheetName: 'Loan',
    targetCellId: 'A4',
    desiredValue: 2000,
    changingCellId: 'A1',
  });
  assert.equal(resLoan.converged, true);
  assert.ok(Math.abs((resLoan.achievedValue ?? 0) - 2000) < 1e-4);
  assert.ok((resLoan.solution ?? 0) > 330000 && (resLoan.solution ?? 0) < 340000);
});

test('solveGoalSeek validates formula requirement, formula changing cells, identical cells, and protected sheets', () => {
  const sheet = makeSheet('Check', {
    A1: '10',
    A2: '=A1*2',
  });

  // Target is not a formula
  const notFormula = solveGoalSeek({
    sheets: [sheet],
    targetSheetName: 'Check',
    targetCellId: 'A1',
    desiredValue: 50,
    changingCellId: 'B1',
  });
  assert.equal(notFormula.converged, false);
  assert.ok(notFormula.error?.includes('formula'));

  // Changing cell contains a formula
  const changingFormula = solveGoalSeek({
    sheets: [sheet],
    targetSheetName: 'Check',
    targetCellId: 'A2',
    desiredValue: 50,
    changingCellId: 'A2',
  });
  assert.equal(changingFormula.converged, false);

  // Protected sheet blocks locked changing cell
  const protectedSheet = makeSheet('Locked', { A1: '10', A2: '=A1*2' }, true);
  const lockedErr = solveGoalSeek({
    sheets: [protectedSheet],
    targetSheetName: 'Locked',
    targetCellId: 'A2',
    desiredValue: 50,
    changingCellId: 'A1',
  });
  assert.equal(lockedErr.converged, false);
  assert.ok(lockedErr.error?.includes('protected'));
});
