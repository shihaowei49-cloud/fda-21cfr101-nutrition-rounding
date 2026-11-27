import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { NUTRIENTS, roundNutrient, validateDeclaration } from '../src/index.js';

const amounts = [
  ['calories', [['4.999999', '0'], ['5', '5'], ['47.5', '50'], ['50', '50'], ['50.000001', '50'], ['54.999999', '50'], ['55', '60']]],
  ['totalFat', [['0.499999', '0'], ['0.5', '0.5'], ['4.749999', '4.5'], ['4.75', '5'], ['5', '5'], ['5.5', '6']]],
  ['saturatedFat', [['0.499999', '0'], ['0.75', '1']]],
  ['transFat', [['0.49', '0'], ['0.51', '0.5'], ['5.5', '6']]],
  ['sodium', [['4.999999', '0'], ['5', '5'], ['137.5', '140'], ['140', '140'], ['140.000001', '140'], ['142.5', '140'], ['145', '150']]],
  ['cholesterol', [['1.999999', '0'], ['2', '<5'], ['4.999999', '<5'], ['5', '5'], ['7.5', '10']]],
  ['totalCarbohydrate', [['0.49', '0'], ['0.5', '<1'], ['1', '1'], ['1.5', '2']]],
  ['dietaryFiber', [['0.999999', '<1'], ['2.5', '3']]],
  ['totalSugars', [['0.51', '<1'], ['2.49', '2']]],
  ['addedSugars', [['0.49', '0'], ['0.5', '<1'], ['1.49', '1']]],
  ['protein', [['0.51', '<1'], ['5.5', '6']]],
];
for (const [nutrient, cases] of amounts) {
  test(`${nutrient} amount boundaries`, () => {
    for (const [input, expected] of cases) {
      assert.equal(roundNutrient(nutrient, input).amount, expected, input);
    }
  });
}

test('records the percentage basis and preserves the unrounded amount', () => {
  assert.deepEqual(roundNutrient('addedSugars', '001.490'), {
    nutrient: 'addedSugars', unit: 'g', measured: '1.49', amount: '1', dailyValue: '50',
    percentDailyValue: 3, percentBasis: 'measured',
  });
  assert.equal(roundNutrient('addedSugars', '1.49', { dvBasis: 'declared' }).percentDailyValue, 2);
  assert.equal(roundNutrient('cholesterol', '2').percentDailyValue, 1);
  assert.equal(roundNutrient('cholesterol', '2', { dvBasis: 'declared' }).percentDailyValue, null);
  assert.equal(roundNutrient('saturatedFat', '0.1').percentDailyValue, 1);
  assert.equal(roundNutrient('saturatedFat', '0.1', { dvBasis: 'declared' }).percentDailyValue, 0);
  assert.equal(roundNutrient('sodium', 2300).percentDailyValue, 100);
  assert.equal(roundNutrient('dietaryFiber', '56').percentDailyValue, 200);
});

test('keeps raw vitamin and mineral inputs and applies the 2/5/10-point bands', () => {
  for (const [amount, percentage] of [
    ['0.399999', 0], ['0.4', 2], ['0.6', 4], ['2', 10], ['2.000001', 10],
    ['2.5', 15], ['10', 50], ['10.000001', 50], ['11', 60],
  ]) {
    const result = roundNutrient('vitaminD', amount);
    assert.equal(result.amount, null);
    assert.equal(result.percentDailyValue, percentage, amount);
  }
  for (const [nutrient, amount] of [['calcium', '1300'], ['iron', '18'], ['potassium', '4700']]) {
    assert.equal(roundNutrient(nutrient, amount).percentDailyValue, 100);
  }
  assert.equal(roundNutrient('iron', '2', { dvBasis: 'declared' }).percentDailyValue, null);
});

test('uses independently corrected protein, and omits %DV where there is no basis', () => {
  assert.equal(roundNutrient('protein', 7).percentDailyValue, null);
  const corrected = roundNutrient('protein', '7.1', { correctedProtein: '5.25' });
  assert.equal(corrected.percentDailyValue, 11);
  assert.equal(corrected.percentBasis, 'correctedProtein');
  assert.equal(roundNutrient('protein', '0', { correctedProtein: '0' }).percentDailyValue, 0);
  for (const nutrient of ['calories', 'transFat', 'totalSugars']) {
    assert.equal(roundNutrient(nutrient, 1).dailyValue, null);
    assert.equal(roundNutrient(nutrient, 1).percentDailyValue, null);
  }
});

test('flags sub-2-mg cholesterol where claim eligibility needs review', () => {
  assert.throws(() => roundNutrient('cholesterol', '1.99', { cholesterolClaim: true }), /review/i);
  assert.equal(roundNutrient('cholesterol', '2', { cholesterolClaim: true }).amount, '<5');
});

test('validates against the chosen policy and reports unavailable or different fields', () => {
  const good = validateDeclaration('addedSugars', '1.49', { amount: '01.0', percentDailyValue: 3 });
  assert.equal(good.ok, true);
  assert.deepEqual(good.issues, []);
  const bad = validateDeclaration('addedSugars', '1.49', { amount: '2', percentDailyValue: 2 });
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.issues.map(({ field, expected }) => [field, expected]), [
    ['amount', '1'], ['percentDailyValue', 3],
  ]);
  assert.equal(validateDeclaration('cholesterol', '3.2', { amount: ' <5 ' }).ok, true);
  assert.equal(validateDeclaration('calories', '999999999999.9', { amount: '1000000000000' }).ok, true);
  assert.equal(validateDeclaration('calcium', '260', { percentDailyValue: 20 }).ok, true);
  assert.equal(validateDeclaration('vitaminD', '2', { amount: '2' }).ok, false);
  assert.equal(validateDeclaration('transFat', '0', { percentDailyValue: 0 }).ok, false);
});

test('rejects malformed fields, unsafe precision and unsupported options', () => {
  for (const input of ['', '-0.1', '1e2', '2 mg', '0.0000001', null, true, NaN, Infinity, -1, '1000000000000.1']) {
    assert.throws(() => roundNutrient('sodium', input), /decimal/i, String(input));
  }
  assert.throws(() => roundNutrient('sodium', 2, false), /options object/);
  assert.throws(() => roundNutrient('constructor', 1), /nutrient/i);
  assert.throws(() => roundNutrient('protein', 1, { correctedProtein: 2 }), /exceed/i);
  assert.throws(() => roundNutrient('sodium', 1, { correctedProtein: 0 }), /protein/i);
  assert.throws(() => roundNutrient('sodium', 1, { dvBasis: 'either' }), /dvBasis/);
  assert.throws(() => roundNutrient('cholesterol', 0, { cholesterolClaim: 'false' }), /boolean/);
  assert.throws(() => validateDeclaration('calories', 1, {}), /declaration/i);
  assert.throws(() => validateDeclaration('sodium', 5, { amount: 'five' }), /decimal/i);
  assert.throws(() => validateDeclaration('sodium', 5, { percentDailyValue: '0' }), /integer/i);
  assert.ok(Object.isFrozen(NUTRIENTS.sodium));
});

test('GitHub Pages module matches the package source byte for byte', () => {
  assert.deepEqual(readFileSync(new URL('../docs/lib.js', import.meta.url)),
    readFileSync(new URL('../src/index.js', import.meta.url)));
});
