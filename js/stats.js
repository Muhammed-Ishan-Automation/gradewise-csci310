// stats.js — FUNCTIONAL style.
// Every function here is pure: it only reads its arguments and returns a new
// value. Nothing is changed in place, and there are no loops with counters;
// map, filter and reduce do the iteration.

import { WEIGHTS, PASS_MARK, EXCELLENT_MARK } from './config.js';

// ---- small building blocks -------------------------------------------------

export const round2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

export const sum = (xs) => xs.reduce((acc, x) => acc + x, 0);

export const average = (xs) => (xs.length === 0 ? null : sum(xs) / xs.length);

export const pluck = (key) => (obj) => obj[key];

// pipe(f, g, h)(x) === h(g(f(x)))
export const pipe = (...fns) => (input) => fns.reduce((value, fn) => fn(value), input);

// Combine several predicates into one that is true only if all are true.
export const allOf = (...predicates) => (item) => predicates.every((p) => p(item));

// ---- grading ---------------------------------------------------------------

// Weighted course total, e.g. 0.4 × coursework + 0.2 × midterm + 0.4 × final.
export const weightedTotal = (marks, weights = WEIGHTS) =>
  round2(Object.entries(weights).reduce((acc, [part, w]) => acc + Number(marks[part]) * w, 0));

// Same three bands as the modified calculate_result() in our assignment.
export const gradeFor = (mark) =>
  mark >= EXCELLENT_MARK ? 'Excellent' : mark >= PASS_MARK ? 'Pass' : 'Fail';

// Final-exam mark needed to reach `target`, given the other two components.
// Returns null when the target cannot be reached even with 100 in the final.
export const requiredFinalMark = (coursework, midterm, target, weights = WEIGHTS) => {
  const needed = (target - coursework * weights.coursework - midterm * weights.midterm) / weights.final;
  if (needed > 100) return null;
  return round2(Math.max(0, needed));
};

// ---- class statistics ------------------------------------------------------

export const summarise = (students) => {
  const totals = students.map(pluck('total'));
  const passed = totals.filter((t) => t >= PASS_MARK);
  return {
    count: totals.length,
    average: totals.length ? round2(average(totals)) : null,
    highest: totals.length ? Math.max(...totals) : null,
    lowest: totals.length ? Math.min(...totals) : null,
    passCount: passed.length,
    passRate: totals.length ? round2((passed.length / totals.length) * 100) : null,
    averageAttendance: totals.length ? round2(average(students.map(pluck('attendance')))) : null,
  };
};

export const gradeDistribution = (students) =>
  students.reduce(
    (counts, s) => ({ ...counts, [s.grade]: counts[s.grade] + 1 }),
    { Excellent: 0, Pass: 0, Fail: 0 },
  );

export const topStudents = (students, n = 3) =>
  [...students].sort((a, b) => b.total - a.total).slice(0, n);

// ---- search, filter and sort ----------------------------------------------

export const matchesQuery = (query) => {
  const q = String(query ?? '').trim().toLowerCase();
  return (s) => q === '' || s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q);
};

export const hasGrade = (grade) => (s) => !grade || grade === 'all' || s.grade === grade;

export const inProgramme = (programme) => (s) =>
  !programme || programme === 'all' || s.programme === programme;

export const byKey = (key, direction = 'asc') => (a, b) => {
  const x = a[key];
  const y = b[key];
  const order = typeof x === 'string' ? x.localeCompare(y) : x - y;
  return direction === 'desc' ? -order : order;
};

// One pipeline for the Records page: filter by every criterion, then sort.
// Returns a new array; the input list is never changed.
export const filterAndSort = (students, { query, grade, programme, sortKey = 'name', sortDir = 'asc' } = {}) =>
  students
    .filter(allOf(matchesQuery(query), hasGrade(grade), inProgramme(programme)))
    .sort(byKey(sortKey, sortDir));
