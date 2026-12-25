// 源泉徴収票ベースの計算は、源泉で読み取れる項目 (社会保険料・生命保険料控除・
// 地震保険料控除・扶養控除) を源泉の値から取り、手動入力は源泉に無い項目
// (iDeCo・娘の国民年金など) だけに使うことを保証する。
// 実行: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCalc } from './helpers/load-calc.mjs';

// 取り込みJSON (パーサー出力) のフィールド名そのままの源泉徴収票レコード。
// earthquakeDeduction / totalDeductions / elderlyDependentCount は
// アプリ内部名 (earthquakeInsuranceDeduction 等) と異なる名前で届く。
function withholdingDoc() {
  return {
    kind: 'withholding', year: 2026,
    paymentAmount: 10000000,
    salaryIncomeAfterDeduction: 8200000,
    totalDeductions: 2610000,
    socialInsurance: 1400000,
    lifeInsuranceDeduction: 120000,
    earthquakeDeduction: 50000,
    basicDeduction: 480000,
    dependentGeneralCount: 1,
    dependentSpecificCount: 0,
    elderlyDependentCount: 0,
    specialDependentCount: 0,
    specialDependent: 0,
  };
}

function manual(basisSource) {
  const basis = {};
  for (const k of ['temporary', 'life', 'earthquake', 'ideco', 'nationalPension', 'daughterNationalPension', 'dependents']) {
    basis[k] = { source: Boolean(basisSource[k]), salary: true };
  }
  return {
    newLife: 0, oldLife: 0, medical: 0, newPension: 0, oldPension: 0,
    earthquake: 50000, oldLongTermDamage: 0,
    ideco: 240000, nationalPension: 0, daughterNationalPension: 52000,
    daughterPensionEligible: true, temporary: 0, temporaryTaxable: true,
    under23Dependent: false, adjustmentSpecialDisabled: false,
    dependentsGeneral: 1, dependentsSpecific: 0,
    dependentsElderly: 0, dependentsElderlyCohabiting: 0,
    specialDependentCount: 0, specialDependentIncome: 0,
    basis, note: '',
  };
}

test('地震保険料控除は手動チェックなしで源泉から読む', () => {
  const calc = loadCalc({ withTables: true });
  const docs = [withholdingDoc()];
  // 源泉側の手動反映は iDeCo と娘の国民年金だけ (源泉に無い項目)
  calc.__reset(); calc.__setDocuments(docs);
  calc.__setManual(2026, manual({ ideco: true, daughterNationalPension: true }));
  const f = calc.forecast(docs, 2026);
  assert.equal(f.withholding.sourceEarth, 50000);
  assert.equal(f.withholding.sourceCalc.earth, 50000);
  assert.equal(f.withholding.sourceCalc.life, 120000);
  assert.equal(f.withholding.sourceCalc.dependent, 380000);
});

test('源泉の値がある項目は手動入力で上書きされない', () => {
  const calc = loadCalc({ withTables: true });
  const docs = [withholdingDoc()];
  calc.__reset(); calc.__setDocuments(docs);
  calc.__setManual(2026, manual({ ideco: true, daughterNationalPension: true }));
  const auto = calc.forecast(docs, 2026).withholding.capSource;

  // 手動側に違う地震保険料を入れて源泉チェックを入れても、源泉の値が優先される
  const m = manual({ ideco: true, daughterNationalPension: true, earthquake: true, life: true, dependents: true });
  m.earthquake = 10000;
  calc.__reset(); calc.__setDocuments(docs); calc.__setManual(2026, m);
  const overridden = calc.forecast(docs, 2026).withholding;
  assert.equal(overridden.sourceCalc.earth, 50000);
  assert.equal(overridden.capSource, auto);
});
