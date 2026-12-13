// dashboard.js — Dashboard page: class statistics, grade bars, at-risk list.

import { getRepository, startPage, escapeHtml, fmt, gradeBadge, statusBadge } from './common.js';
import { summarise, gradeDistribution, topStudents } from '../stats.js';
import { decide } from '../rules.js';

function statCard(label, value, sub = '') {
  return `<div class="stat"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></div>`;
}

startPage(() => {
  const students = getRepository().all();
  const stats = summarise(students);

  if (students.length === 0) {
    document.getElementById('stats').innerHTML = '';
    document.querySelector('.grid-2').innerHTML =
      '<div class="card empty">No students yet. <a href="students.html">Add the first student</a> or reset the sample data on the Records page.</div>';
    return;
  }

  const decisions = students.map((s) => ({ student: s, decision: decide(s) }));
  const atRisk = decisions.filter((d) => d.decision.atRisk);

  document.getElementById('stats').innerHTML = [
    statCard('Students', stats.count),
    statCard('Class average', fmt(stats.average), 'weighted course total'),
    statCard('Pass rate', `${fmt(stats.passRate, 1)}%`, `${stats.passCount} of ${stats.count} passed`),
    statCard('Highest total', fmt(stats.highest), `lowest ${fmt(stats.lowest)}`),
    statCard('At risk', atRisk.length, `average attendance ${fmt(stats.averageAttendance, 1)}%`),
  ].join('');

  const dist = gradeDistribution(students);
  document.getElementById('distribution').innerHTML = Object.entries(dist)
    .map(([grade, count]) => {
      const pct = (count / students.length) * 100;
      return `<div class="bar-row">
        <span>${grade}</span>
        <div class="bar-track" role="img" aria-label="${grade}: ${count} students"><div class="bar-fill bar-${grade.toLowerCase()}" style="width:${pct}%"></div></div>
        <strong>${count}</strong>
      </div>`;
    })
    .join('');

  document.getElementById('at-risk').innerHTML = atRisk.length
    ? atRisk
        .map(({ student, decision }) => `<li>
          <a href="analyzer.html?id=${encodeURIComponent(student.id)}">${escapeHtml(student.name)}</a>
          <span>${fmt(student.total)} · ${fmt(student.attendance, 0)}% ${statusBadge(decision.status)}</span>
        </li>`)
        .join('')
    : '<li class="muted">Nobody is at risk right now.</li>';

  document.getElementById('top').innerHTML = topStudents(students, 3)
    .map((s, i) => `<li>
      <span>${i + 1}. <a href="analyzer.html?id=${encodeURIComponent(s.id)}">${escapeHtml(s.name)}</a></span>
      <span>${fmt(s.total)} ${gradeBadge(s.grade)}</span>
    </li>`)
    .join('');
});
