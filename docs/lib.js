const SCALE = 1_000_000n;

const definitions = {
  calories: ['Calories', 'kcal', null, 'energy'],
  totalFat: ['Total fat', 'g', 78, 'fat'],
  saturatedFat: ['Saturated fat', 'g', 20, 'fat'],
  transFat: ['Trans fat', 'g', null, 'fat'],
  cholesterol: ['Cholesterol', 'mg', 300, 'cholesterol'],
  sodium: ['Sodium', 'mg', 2300, 'sodium'],
  totalCarbohydrate: ['Total carbohydrate', 'g', 275, 'gram'],
  dietaryFiber: ['Dietary fiber', 'g', 28, 'gram'],
  totalSugars: ['Total sugars', 'g', null, 'gram'],
  addedSugars: ['Added sugars', 'g', 50, 'gram'],
  protein: ['Protein', 'g', 50, 'gram'],
  vitaminD: ['Vitamin D', 'mcg', 20, 'micronutrient'],
  calcium: ['Calcium', 'mg', 1300, 'micronutrient'],
  iron: ['Iron', 'mg', 18, 'micronutrient'],
  potassium: ['Potassium', 'mg', 4700, 'micronutrient'],
};

/** Metadata for the standard U.S. label for adults and children aged four and older. */
export const NUTRIENTS = Object.freeze(Object.fromEntries(
  Object.entries(definitions).map(([key, [label, unit, dailyValue, rule]]) => [
    key, Object.freeze({ label, unit, dailyValue, hasAmountRule: rule !== 'micronutrient' }),
  ]),
));

function decimal(value) {
  const input = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
  const match = /^(\d+)(?:\.(\d{1,6}))?$/.exec(input);
  if (match) {
    const whole = match[1].replace(/^0+(?=\d)/, '');
    const fraction = (match[2] ?? '').padEnd(6, '0');
    if (whole.length <= 12 || (whole === '1000000000000' && fraction === '000000')) {
      return BigInt(whole) * SCALE + BigInt(fraction);
    }
  }
  throw new RangeError('Expected a nonnegative decimal up to 1 trillion with up to six fractional digits.');
}

function decimalString(value) {
  const whole = (value / SCALE).toString();
  const fraction = (value % SCALE).toString().padStart(6, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}

function roundRatio(numerator, denominator) {
  return (2n * numerator + denominator) / (2n * denominator);
}

function nearest(value, step) {
  return roundRatio(value, step) * step;
}

// Apply zero and less-than thresholds to the measured value before rounding.
function amountFor(rule, raw, cholesterolClaim) {
  switch (rule) {
    case 'energy':
      return raw < 5n * SCALE ? 0n : nearest(raw, raw <= 50n * SCALE ? 5n * SCALE : 10n * SCALE);
    case 'fat':
      return raw < SCALE / 2n ? 0n : nearest(raw, raw < 5n * SCALE ? SCALE / 2n : SCALE);
    case 'sodium':
      return raw < 5n * SCALE ? 0n : nearest(raw, raw <= 140n * SCALE ? 5n * SCALE : 10n * SCALE);
    case 'cholesterol':
      if (raw < 2n * SCALE) {
        if (cholesterolClaim) throw new RangeError('Review cholesterol below 2 mg when a fat, fatty acid, or cholesterol claim is made.');
        return 0n;
      }
      return raw < 5n * SCALE ? '<5' : nearest(raw, 5n * SCALE);
    case 'gram':
      if (raw < SCALE / 2n) return 0n;
      return raw < SCALE ? '<1' : nearest(raw, SCALE);
    case 'micronutrient':
      return null;
  }
}

function percentageFor(value, dailyValue, rule) {
  const numerator = value * 100n;
  const denominator = BigInt(dailyValue) * SCALE;
  if (rule !== 'micronutrient') return Number(roundRatio(numerator, denominator));
  if (numerator < 2n * denominator) return 0;
  const step = numerator <= 10n * denominator ? 2n : numerator <= 50n * denominator ? 5n : 10n;
  return Number(roundRatio(numerator, denominator * step) * step);
}

/**
 * Format one measured per-serving nutrient. Strings preserve the exact input decimal.
 * A null field means that the selected policy has no result for that field.
 */
export function roundNutrient(nutrient, amount, options = {}) {
  if (typeof nutrient !== 'string' || !Object.hasOwn(definitions, nutrient)) {
    throw new RangeError('Unsupported nutrient. Use a key from NUTRIENTS.');
  }
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('Expected an options object.');
  }
  const { dvBasis = 'measured', cholesterolClaim = false, correctedProtein } = options;
  if (dvBasis !== 'measured' && dvBasis !== 'declared') {
    throw new RangeError('dvBasis must be measured or declared.');
  }
  if (typeof cholesterolClaim !== 'boolean') throw new TypeError('cholesterolClaim must be a boolean.');
  const [, unit, dailyValue, rule] = definitions[nutrient];
  const raw = decimal(amount);
  const declared = amountFor(rule, raw, cholesterolClaim);

  let value = dvBasis === 'measured' ? raw : declared;
  let percentBasis = dvBasis;
  if (nutrient === 'protein') {
    value = correctedProtein === undefined ? null : decimal(correctedProtein);
    if (value !== null && value > raw) throw new RangeError('Corrected protein cannot exceed measured protein.');
    percentBasis = 'correctedProtein';
  } else if (correctedProtein !== undefined) {
    throw new RangeError('correctedProtein is only available for protein.');
  }

  const hasPercentage = dailyValue !== null && typeof value === 'bigint';
  return {
    nutrient,
    unit,
    measured: decimalString(raw),
    amount: typeof declared === 'bigint' ? decimalString(declared) : declared,
    dailyValue: dailyValue === null ? null : String(dailyValue),
    percentDailyValue: hasPercentage ? percentageFor(value, dailyValue, rule) : null,
    percentBasis: hasPercentage ? percentBasis : null,
  };
}

/** Compare supplied fields with the selected deterministic declaration policy. */
export function validateDeclaration(nutrient, amount, declaration, options) {
  if (!declaration || typeof declaration !== 'object' || Array.isArray(declaration)) {
    throw new TypeError('Expected a declaration object.');
  }
  const hasAmount = Object.hasOwn(declaration, 'amount');
  const hasPercentage = Object.hasOwn(declaration, 'percentDailyValue');
  if (!hasAmount && !hasPercentage) throw new TypeError('Supply an amount or percentDailyValue in the declaration.');

  const expected = roundNutrient(nutrient, amount, options);
  const issues = [];
  if (hasAmount) {
    const entered = typeof declaration.amount === 'string' ? declaration.amount.trim() : declaration.amount;
    const actual = entered === '<1' || entered === '<5' ? entered : decimalString(decimal(entered));
    if (actual !== expected.amount) issues.push({ field: 'amount', actual, expected: expected.amount });
  }
  if (hasPercentage) {
    const actual = declaration.percentDailyValue;
    if (!Number.isSafeInteger(actual) || actual < 0) {
      throw new RangeError('percentDailyValue must be a nonnegative safe integer.');
    }
    if (actual !== expected.percentDailyValue) {
      issues.push({ field: 'percentDailyValue', actual, expected: expected.percentDailyValue });
    }
  }
  return { ok: issues.length === 0, expected, issues };
}
