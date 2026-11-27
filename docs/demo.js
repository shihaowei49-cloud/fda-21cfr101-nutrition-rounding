import { NUTRIENTS, roundNutrient, validateDeclaration } from './lib.js';

const byId = (id) => document.getElementById(id);
const form = byId('label-form');
const nutrient = byId('nutrient');
const measured = byId('measured');
const basis = byId('basis');
const printedAmount = byId('printed-amount');
const printedDv = byId('printed-dv');
const findings = byId('findings');
const status = byId('status');

for (const [key, { label }] of Object.entries(NUTRIENTS)) {
  const option = document.createElement('option');
  option.value = key;
  option.textContent = label;
  nutrient.append(option);
}

function syncFields() {
  const key = nutrient.value;
  const metadata = NUTRIENTS[key];
  byId('unit').textContent = metadata.unit;
  byId('claim-field').hidden = key !== 'cholesterol';
  byId('corrected-field').hidden = key !== 'protein';
  printedAmount.disabled = !metadata.hasAmountRule;
  printedDv.disabled = metadata.dailyValue === null;
  basis.disabled = metadata.dailyValue === null || !metadata.hasAmountRule || key === 'protein';
}

function render() {
  const key = nutrient.value;
  findings.replaceChildren();
  findings.hidden = true;
  status.className = 'status';
  try {
    const options = { dvBasis: basis.disabled ? 'measured' : basis.value };
    if (key === 'cholesterol') options.cholesterolClaim = byId('claim').checked;
    const corrected = byId('corrected').value.trim();
    if (key === 'protein' && corrected) options.correctedProtein = corrected;
    const declaration = {};
    if (!printedAmount.disabled && printedAmount.value.trim()) declaration.amount = printedAmount.value.trim();
    const enteredDv = printedDv.value.trim();
    if (!printedDv.disabled && enteredDv) {
      if (!/^\d+$/.test(enteredDv)) throw new RangeError('Enter the printed %DV as a whole number.');
      declaration.percentDailyValue = Number(enteredDv);
    }
    const validation = Object.keys(declaration).length > 0
      ? validateDeclaration(key, measured.value, declaration, options) : null;
    const result = validation?.expected ?? roundNutrient(key, measured.value, options);
    byId('output-amount').textContent = result.amount === null ? '—' : `${result.amount} ${result.unit}`;
    byId('output-dv').textContent = result.percentDailyValue === null ? '—' : `${result.percentDailyValue}%`;
    const basisLabels = { measured: 'Measured amount', declared: 'Declared amount', correctedProtein: 'Quality-corrected amount' };
    byId('basis-note').textContent = result.percentBasis
      ? `${basisLabels[result.percentBasis]} / Daily Value reference ${result.dailyValue} ${result.unit}`
      : 'No %DV result for this nutrient and basis.';
    if (!validation) {
      status.textContent = 'Enter a printed value to check it against this result.';
    } else if (validation.ok) {
      status.textContent = 'The printed values match.';
      status.classList.add('success');
    } else {
      status.textContent = 'Review the printed values.';
      status.classList.add('error');
      findings.hidden = false;
      for (const issue of validation.issues) {
        const item = document.createElement('li');
        const label = issue.field === 'amount' ? 'Amount' : '%DV';
        item.textContent = issue.expected === null
          ? `${label} is unavailable for this calculation.`
          : `${label} was ${issue.actual}. Expected ${issue.expected}.`;
        findings.append(item);
      }
    }
  } catch (error) {
    byId('output-amount').textContent = '—';
    byId('output-dv').textContent = '—';
    byId('basis-note').textContent = '';
    status.textContent = error.message;
    status.classList.add('error');
  }
}

function loadSample() {
  nutrient.value = 'addedSugars';
  measured.value = '1.49';
  basis.value = 'measured';
  printedAmount.value = '1';
  printedDv.value = '3';
  byId('corrected').value = '';
  byId('claim').checked = false;
  syncFields();
  render();
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  render();
});
function markEdited() {
  status.textContent = 'Run the check to update the expected declaration.';
  status.className = 'status';
  byId('output-amount').textContent = '—';
  byId('output-dv').textContent = '—';
  byId('basis-note').textContent = '';
  findings.replaceChildren();
  findings.hidden = true;
}

form.addEventListener('input', markEdited);
nutrient.addEventListener('change', () => {
  printedAmount.value = '';
  printedDv.value = '';
  syncFields();
  markEdited();
});
byId('sample').addEventListener('click', loadSample);
loadSample();
