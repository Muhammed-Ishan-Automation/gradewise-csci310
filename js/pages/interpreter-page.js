// interpreter-page.js — connects the GradeScript interpreter to the page.

import { getRepository, startPage, escapeHtml } from './common.js';
import { Interpreter, astToText, formatValue } from '../interpreter/interpreter.js';
import { BUILTINS } from '../interpreter/builtins.js';

const EXAMPLES = [
  'AVERAGE(80,70,90)',
  'PASS(65)',
  'ELIGIBLE(45,TRUE)',
  'GRADE(WEIGHTED(80, 70, 60))',
  'LET cw = 72',
  'WEIGHTED(cw, 65, 58) >= 50 AND ATTENDANCE(24, 30) >= 75',
  'TOTAL("STU1001")',
  'STATUS("STU1003")',
  'CLASSAVG()',
  'HELP()',
];
const BAD_EXAMPLES = ['UNKNOWN(5)', 'AVERAGE(80,', 'PASS(120)', '10 / 0', 'AVERAGE()'];

startPage(() => {
  const repo = getRepository();
  const interpreter = new Interpreter({
    getStudent: (id) => repo.get(id),
    allStudents: () => repo.all(),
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
      : 'No variables yet. Try LET x = 80.';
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
