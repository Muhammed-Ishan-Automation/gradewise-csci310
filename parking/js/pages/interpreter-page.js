// interpreter-page.js — connects the ParkScript interpreter to the page.

import { getRepository, getClock, allStays, stayOf, startPage, escapeHtml } from './common.js?v=7';
import { parseTime } from '../validation.js?v=7';
import { Interpreter, astToText, formatValue } from '../interpreter/interpreter.js?v=7';
import { BUILTINS } from '../interpreter/builtins.js?v=7';

const EXAMPLES = [
  'FEE("A", 95)',
  'FREE(12)',
  'FINE("EV", 200, "Car")',
  'DURATION(08:30, 11:05)',
  'LET stay = DURATION(09:00, 13:45)',
  'FEE("B", stay, "SUV") + FINE("B", stay)',
  'ALLOWED("VIP", "Car", TRUE)',
  'SPACES("EV") > 0 AND NOT FREE(40)',
  'STATUS("PK1003")',
  'DUE("PK1006")',
  'REVENUE()',
  'TIME(CLOCK())',
  'DAY("2027-01-01")',
  'FEE("A", 95, "Car", 08:30)',
  'HELP()',
];
const BAD_EXAMPLES = ['FEE(A, 90)', 'FEE("Z", 90)', 'DURATION(11:00, 08:30)', '25:00', 'FINE("A",', 'PARK(5)', 'FEE("A")'];

startPage(() => {
  const repo = getRepository();
  const interpreter = new Interpreter({
    getStay: (id) => stayOf(repo.get(id)),
    allStays,
    clockMinutes: () => parseTime(getClock().time),
    demoDate: () => getClock().date,
  });

  const form = document.getElementById('console-form');
  const input = document.getElementById('expression');
  const history = document.getElementById('history');

  function showSteps(result) {
    document.getElementById('tokens').innerHTML = result.tokens.length
      ? result.tokens.map((t) => `<span class="token"><b>${t.type}</b> ${escapeHtml(t.type === 'EOF' ? '' : t.text)}</span>`).join('')
      : '<span class="muted">No tokens: the lexer stopped at an error.</span>';
    document.getElementById('ast').textContent = result.ast ? astToText(result.ast) : '– (no tree: the input could not be parsed)';
    const vars = [...interpreter.variables.entries()];
    document.getElementById('variables').innerHTML = vars.length
      ? vars.map(([k, v]) => `<span class="token"><b>${escapeHtml(k)}</b> = ${escapeHtml(formatValue(v))}</span>`).join('')
      : 'No variables yet. Try LET stay = DURATION(09:00, 13:45).';
  }

  function run(text) {
    const result = interpreter.run(text);
    const entry = document.createElement('div');
    let html = `<div class="in">&gt; ${escapeHtml(text)}</div>`;
    if (result.ok) {
      html += `<div class="out">${escapeHtml(result.output)}</div>`;
    } else {
      // a caret (^) under the character where the problem was found
      const caret = Number.isInteger(result.pos) ? `  ${' '.repeat(result.pos)}^\n` : '';
      html += `<div class="err">${caret}Error: ${escapeHtml(result.error)}</div>`;
    }
    entry.innerHTML = html;
    history.appendChild(entry);
    history.scrollTop = history.scrollHeight;
    showSteps(result);
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run(input.value);
    input.select();
  });

  document.getElementById('clear-button').addEventListener('click', () => {
    history.innerHTML = '';
    interpreter.reset();
    input.value = '';
    showSteps({ tokens: [], ast: null });
    input.focus();
  });

  const chips = document.getElementById('examples');
  chips.innerHTML =
    EXAMPLES.map((e) => `<button type="button" class="chip">${escapeHtml(e)}</button>`).join('') +
    BAD_EXAMPLES.map((e) => `<button type="button" class="chip bad" title="Invalid on purpose">${escapeHtml(e)}</button>`).join('');
  chips.addEventListener('click', (event) => {
    const chip = event.target.closest('.chip');
    if (!chip) return;
    input.value = chip.textContent;
    run(chip.textContent);
  });

  document.getElementById('reference').innerHTML = Object.entries(BUILTINS)
    .map(([, c]) => `<tr><td><code>${escapeHtml(c.usage)}</code></td><td>${escapeHtml(c.help)}</td><td><code>${escapeHtml(c.example)}</code></td></tr>`)
    .join('');

  input.focus();
});
