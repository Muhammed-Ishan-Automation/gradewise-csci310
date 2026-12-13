// Tests for the rule-based (logic) decision engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { infer, decide, query, checkRules, RULES } from '../js/rules.js';
import { Student } from '../js/models.js';
import { SAMPLE_STUDENTS } from '../js/seed.js';

const byId = Object.fromEntries(SAMPLE_STUDENTS.map((s) => [s.id, new Student(s)]));
const make = (over) => new Student({ id: 'TST100', name: 'Test Student', programme: 'Other', coursework: 70, midterm: 70, final: 70, attendance: 80, ...over });

test('the rule set is well formed', () => {
  assert.equal(checkRules(RULES), true);
  assert.throws(() => checkRules([{ then: 'x', if: ['not:honours'] }]), /not a base fact/);
});

test('one expected decision for each sample student', () => {
  const expected = {
    STU1001: 'Honours',
    STU1002: 'Good standing',
    STU1003: 'Resit',
    STU1004: 'Fail',
    STU1005: 'Good standing',
    STU1006: 'Passed, attendance low',
    STU1007: 'Fail',
    STU1008: 'Good standing',
  };
  for (const [id, status] of Object.entries(expected)) {
    assert.equal(decide(byId[id]).status, status, id);
  }
});

test('forward chaining derives facts from other derived facts', () => {
  // resit_eligible needs exam_eligible, which itself comes from a rule
  const { facts, proof } = infer(byId.STU1003);
  assert.ok(facts.has('exam_eligible'));
  assert.ok(facts.has('resit_eligible'));
  assert.ok(facts.has('at_risk'));
  assert.ok(facts.has('needs_advising'));
  assert.match(proof.get('resit_eligible'), /resit_range AND exam_eligible/);
});

test('two rules with the same conclusion act as OR', () => {
  assert.equal(query(make({ attendance: 60 }), 'at_risk'), true);   // passing, low attendance
  assert.equal(query(make({ final: 20, coursework: 20, midterm: 20 }), 'at_risk'), true); // failing
  assert.equal(query(make({}), 'at_risk'), false);
});

test('boundary values of the policy', () => {
  assert.equal(query(make({ attendance: 75 }), 'exam_eligible'), true);
  assert.equal(query(make({ attendance: 74.9 }), 'exam_eligible'), false);
  const honours = make({ coursework: 85, midterm: 85, final: 85, attendance: 90 });
  assert.equal(decide(honours).status, 'Honours');
  assert.equal(decide(make({ coursework: 85, midterm: 85, final: 85, attendance: 89 })).status, 'Good standing');
  const resitButLowAttendance = byId.STU1007;
  assert.equal(query(resitButLowAttendance, 'resit_eligible'), false);
  assert.match(decide(resitButLowAttendance).advice, /resit is not allowed/);
});

test('every decision lists its reasons', () => {
  const d = decide(byId.STU1001);
  assert.ok(d.reasons.length >= 4);
  assert.ok(d.reasons.some((r) => r.fact === 'honours'));
});
