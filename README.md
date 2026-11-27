# FDA 21 CFR 101.9 nutrition rounding

An exact-decimal JavaScript reference for per-serving Nutrition Facts declarations on the standard U.S. label for adults and children aged four and older. Pure ESM, MIT licensed, and dependency-free. [Open the interactive validator](https://shihaowei49-cloud.github.io/fda-21cfr101-nutrition-rounding/).

## Use it

Use Node.js 20+ or a modern browser. In a checkout, run this as an ES module at the repository root. The package name resolves from installed copies too.

```js
import { roundNutrient, validateDeclaration } from 'fda-21cfr101-nutrition-rounding';

const result = roundNutrient('addedSugars', '1.49');
console.log(result.amount, result.percentDailyValue); // 1 3

const comparison = validateDeclaration(
  'addedSugars', '1.49', { amount: '1', percentDailyValue: 2 }, { dvBasis: 'declared' },
);
console.log(comparison.ok); // true
```

- `NUTRIENTS` maps each supported key to a label, input unit, Daily Value as a number or `null`, and `hasAmountRule`.
- `roundNutrient(key, measured, options?)` returns the key, unit, normalized measured decimal string, declaration amount string or `null`, Daily Value string or `null`, integer `percentDailyValue` or `null`, and `percentBasis`. Input accepts nonnegative plain decimals through one trillion with up to six fractional digits. Pass a string to preserve the exact measurement.
- `validateDeclaration(key, measured, declaration, options?)` checks a supplied `amount`, `percentDailyValue`, or both. It returns `{ ok, expected, issues }`. Amounts accept decimal strings, numbers, or `'<1'` and `'<5'`. Percentages are nonnegative safe integers without a percent sign. Each mismatch has `field`, `actual`, and `expected`. Invalid inputs throw.

## Supported declarations

| Keys | Amount unit | Daily Value treatment |
| --- | --- | --- |
| `calories` | kcal | No %DV |
| `totalFat`, `saturatedFat`, `transFat` | g | 78 g, 20 g, and no %DV, respectively |
| `cholesterol`, `sodium` | mg | 300 mg and 2,300 mg |
| `totalCarbohydrate`, `dietaryFiber`, `totalSugars`, `addedSugars` | g | 275 g, 28 g, no %DV, and 50 g, respectively |
| `protein` | g | %DV from the optional caller-supplied `correctedProtein` amount against 50 g |
| `vitaminD`, `calcium`, `iron`, `potassium` | mcg, mg, mg, mg | %DV only, against 20 mcg, 1,300 mg, 18 mg, and 4,700 mg |

The formatter selects the rounding increment from the measured amount and rounds ties up. Its deterministic amount policy selects zero wherever supported by its low-amount branches, `<1` for covered gram amounts from 0.5 to below 1, and `<5` for cholesterol from 2 mg to below 5 mg. For cholesterol below 2 mg, set `cholesterolClaim: true` to surface a manual-review error when a relevant fat, fatty acid, or cholesterol claim applies.

`dvBasis: 'measured'` is the default. Choose `'declared'` to use a numeric declaration where supported. A less-than declaration and a missing amount both yield a null declared-basis percentage. The four vitamin and mineral rules use measured amounts and 2-, 5-, or 10-point %DV steps, with zero selected below 2%. Protein quality correction is a caller input.

The validator checks this policy. Label formats, alternate allowable declarations, vitamin and mineral amount formatting, special populations and products, nutrient content claims, serving sizes, and analytical compliance tolerances require separate review. [21 CFR 101.9](https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-A/section-101.9) and [FDA Daily Value reference](https://www.fda.gov/food/nutrition-facts-label/daily-value-nutrition-and-supplement-facts-labels)

## Test and preview

```sh
node --test
```

When updating the source, copy `src/index.js` to `docs/lib.js` before testing. The suite verifies that the two files are byte-identical. Serve `docs/` as a static HTTP directory to preview locally. For GitHub Pages, select **Deploy from a branch**, the default branch, and **/docs**. All demo assets live in that folder.

For a printable label proof, see [NutritionLabelPack](https://nutritionlabel.shihaoeth.site/?utm_source=github_oss&utm_medium=repo_pages&utm_campaign=quality_wave_a). Food businesses can organize shared-kitchen permits and supporting records with [Commissary Permit Pack](https://commissary.shihaoeth.site/?utm_source=github_oss&utm_medium=repo_pages&utm_campaign=quality_wave_a).
