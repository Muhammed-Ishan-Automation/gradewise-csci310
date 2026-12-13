// Tests for the functional statistics module.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  round2, sum, average, pipe, weightedTotal, gradeFor, requiredFinalMark,
  summarise, gradeDistribution, filterAndSort, topStudents,
} from '../js/stats.js';
import { Student } from '../js/models.js';
import { SAMPLE_STUDENTS } from '../js/seed.js';

const students = SAMPLE_STUDENTS.map((s) => new Student(s));

test('basic helpers', () => {
  assert.equal(sum([85, 42, 73, 91, 55, 38, 67]), 451);
  assert.equal(round2(average([85, 42, 73, 91, 55, 38, 67])), 64.43); // same result as our assignment
  assert.equal(average([]), null);
  assert.equal(round2(1.005), 1.01);
  assert.equal(pipe((x) => x + 1, (x) => x * 2)(3), 8);
});

test('weighted total and grade bands', () => {
  assert.equal(weightedTotal({ coursework: 92, midterm: 88, final: 90 }), 90.4);
  assert.equal(weightedTotal({ coursework: '80', midterm: '70', final: '60' }), 70);
  assert.equal(gradeFor(85), 'Excellent');
  assert.equal(gradeFor(84.99), 'Pass');
  assert.equal(gradeFor(50), 'Pass');
  assert.equal(gradeFor(49.99), 'Fail');
});

test('final exam mark needed for a target', () => {
  assert.equal(requiredFinalMark(60, 50, 50), 40);       // (50 - 24 - 10) / 0.4
  assert.equal(requiredFinalMark(100, 100, 50), 0);      // already reached
  assert.equal(requiredFinalMark(40, 40, 85), null);     // would need 164.5
});

test('class summary of the sample data', () => {
  const s = summarise(students);
  assert.equal(s.count, 8);
  assert.equal(s.average, 62.78);
  assert.equal(s.highest, 90.4);
  assert.equal(s.lowest, 34);
  assert.equal(s.passCount, 5);
  assert.equal(s.passRate, 62.5);
  const empty = summarise([]);
  assert.equal(empty.count, 0);
  assert.equal(empty.average, null);
});

test('grade distribution counts every student once', () => {
  assert.deepEqual(gradeDistribution(students), { Excellent: 2, Pass: 3, Fail: 3 });
});

test('search, filter and sort pipeline', () => {
  assert.deepEqual(filterAndSort(students, { query: 'aisha' }).map((s) => s.id), ['STU1001']);
  assert.deepEqual(filterAndSort(students, { query: 'stu1004' }).map((s) => s.id), ['STU1004']);
  assert.equal(filterAndSort(students, { grade: 'Fail' }).length, 3);
  assert.equal(filterAndSort(students, { programme: 'Computer Science' }).length, 3);
  assert.equal(filterAndSort(students, { grade: 'Excellent', programme: 'Computer Science' }).length, 2);
  assert.equal(filterAndSort(students, { query: 'zzz' }).length, 0);
  const byTotal = filterAndSort(students, { sortKey: 'total', sortDir: 'desc' });
  assert.equal(byTotal[0].id, 'STU1001');
  assert.equal(byTotal.at(-1).id, 'STU1004');
  assert.equal(filterAndSort(students, { sortKey: 'name' })[0].name, 'Aisha Rahman');
});

test('pipeline functions never change their input', () => {
  const before = students.map((s) => s.id);
  filterAndSort(students, { sortKey: 'total', sortDir: 'desc' });
  topStudents(students, 3);
  assert.deepEqual(students.map((s) => s.id), before);
});
