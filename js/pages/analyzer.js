// analyzer.js — Analyzer page: rule-engine decision, reasons and the what-if calculator.

import { getRepository, startPage, showMessage, hideMessage, escapeHtml, fmt, gradeBadge, statusBadge } from './common.js';
import { WEIGHTS, PASS_MARK, EXCELLENT_MARK } from '../config.js';
import { requiredFinalMark } from '../stats.js';
import { decide } from '../rules.js';
import { isValidMark } from '../validation.js';

function renderReport(student) {
  const report = document.getElementById('report');
  if (!student) {
    report.innerHTML = '';
    return;
  }
  const decision = decide(student);
  const parts = Object.entries(WEIGHTS)
    .map(([part, w]) => `<li><span>${part[0].toUpperCase() + part.slice(1)} ${fmt(student[part])} × ${w}</span><span>${fmt(student[part] * w)}</span></li>`)
    .join('');

  report.innerHTML = `
    <section class="card">
      <h2>${escapeHtml(student.name)} <span class="muted">(${escapeHtml(student.id)})</span></h2>
      <p class="muted" style="margin-top:-0.5rem">${escapeHtml(student.programme)} · attendance ${fmt(student.attendance)}%</p>
      <ul class="plain-list">
        ${parts}
        <li><strong>Course total</strong><strong>${fmt(student.total)} ${gradeBadge(student.grade)}</strong></li>
      </ul>
      <p style="margin-bottom:0.2rem">Decision</p>
      <p class="decision">${statusBadge(decision.status)}</p>
      <p>${escapeHtml(decision.advice)}</p>
      <p class="muted">Eligible to sit the final exam: <strong>${decision.examEligible ? 'Yes' : 'No'}</strong> · At risk: <strong>${decision.atRisk ? 'Yes' : 'No'}</strong></p>
      <div class="actions"><a class="button small secondary" href="students.html?id=${encodeURIComponent(student.id)}">Edit marks</a></div>
    </section>
    <section class="card">
      <h2>Why? Facts the rule engine found</h2>
      <ul class="reason-list">
        ${decision.reasons
          .map((r) => `<li><strong>${escapeHtml(r.label)}</strong><br><span class="why">${escapeHtml(r.why)}</span></li>`)
          .join('')}
      </ul>
    </section>`;
}

function renderWhatIf(coursework, midterm) {
  const out = document.getElementById('whatif-result');
  if (!isValidMark(coursework) || !isValidMark(midterm)) {
    out.innerHTML = '<p class="message message-error">Enter coursework and midterm marks between 0 and 100.</p>';
    return;
  }
  const cw = Number(coursework);
  const mid = Number(midterm);
  const line = (target, label) => {
    const needed = requiredFinalMark(cw, mid, target);
    if (needed === null) return `<li><span>${label} (${target})</span><span class="badge badge-fail">Not reachable, even with 100</span></li>`;
    if (needed === 0) return `<li><span>${label} (${target})</span><span class="badge badge-excellent">Already reached</span></li>`;
    return `<li><span>${label} (${target})</span><strong>${fmt(needed)} or more in the final</strong></li>`;
  };
  out.innerHTML = `<ul class="plain-list">${line(PASS_MARK, 'Pass')}${line(EXCELLENT_MARK, 'Excellent')}</ul>`;
}

startPage(() => {
  const repo = getRepository();
  const select = document.getElementById('student-select');
  const students = [...repo.all()].sort((a, b) => a.name.localeCompare(b.name));

  if (students.length === 0) {
    select.innerHTML = '<option>No students saved</option>';
    select.disabled = true;
    showMessage('There are no students to analyse yet. Add one on the Add Student page.', 'info');
  } else {
    select.innerHTML = students
      .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} (${escapeHtml(s.id)})</option>`)
      .join('');

    const requested = new URLSearchParams(window.location.search).get('id');
    let current = students[0];
    if (requested) {
      if (repo.has(requested)) current = repo.get(requested);
      else showMessage(`No student with ID ${requested} was found, so the first student is shown instead.`, 'error');
    }
    select.value = current.id;
    renderReport(current);

    select.addEventListener('change', () => {
      hideMessage();
      const student = repo.get(select.value);
      renderReport(student);
      document.getElementById('wi-coursework').value = student.coursework;
      document.getElementById('wi-midterm').value = student.midterm;
      renderWhatIf(student.coursework, student.midterm);
    });

    document.getElementById('wi-coursework').value = current.coursework;
    document.getElementById('wi-midterm').value = current.midterm;
    renderWhatIf(current.coursework, current.midterm);
  }

  document.getElementById('whatif-form').addEventListener('submit', (event) => {
    event.preventDefault();
    renderWhatIf(document.getElementById('wi-coursework').value, document.getElementById('wi-midterm').value);
  });
});
