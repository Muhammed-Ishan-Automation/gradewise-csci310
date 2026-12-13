// rules.js — LOGIC (rule-based) style.
// Instead of writing if/else code for every decision, we state FACTS about a
// student and RULES of the form "conclusion IF condition1 AND condition2".
// A small inference engine applies the rules until nothing new can be derived
// (forward chaining), and it remembers which rule proved each conclusion.
// This mirrors a Prolog program such as:
//     exam_eligible(S) :- attendance_met(S).
//     honours(S)       :- excellent_mark(S), high_attendance(S).

import {
  PASS_MARK,
  EXCELLENT_MARK,
  RESIT_MIN_MARK,
  MIN_ATTENDANCE,
  HONOURS_ATTENDANCE,
} from './config.js';

// Base facts are read directly from a student's data.
export const BASE_FACTS = Object.freeze([
  { fact: 'passed', test: (s) => s.total >= PASS_MARK, because: `Course total is at least ${PASS_MARK}.` },
  { fact: 'excellent_mark', test: (s) => s.total >= EXCELLENT_MARK, because: `Course total is at least ${EXCELLENT_MARK}.` },
  { fact: 'resit_range', test: (s) => s.total >= RESIT_MIN_MARK && s.total < PASS_MARK, because: `Course total is between ${RESIT_MIN_MARK} and ${PASS_MARK - 1}.99.` },
  { fact: 'attendance_met', test: (s) => s.attendance >= MIN_ATTENDANCE, because: `Attendance is at least ${MIN_ATTENDANCE}%.` },
  { fact: 'high_attendance', test: (s) => s.attendance >= HONOURS_ATTENDANCE, because: `Attendance is at least ${HONOURS_ATTENDANCE}%.` },
  { fact: 'final_failed', test: (s) => s.final < PASS_MARK, because: `Final exam mark is below ${PASS_MARK}.` },
]);

// Rules derive new facts. "not:x" means "x is not a base fact" (negation as
// failure). Negation is allowed on base facts only, so the order in which the
// rules fire can never change the result.
// Two rules with the same conclusion work like OR (like two Prolog clauses).
export const RULES = Object.freeze([
  { then: 'exam_eligible', if: ['attendance_met'] },
  { then: 'good_standing', if: ['passed', 'attendance_met'] },
  { then: 'honours', if: ['excellent_mark', 'high_attendance'] },
  { then: 'resit_eligible', if: ['resit_range', 'exam_eligible'] },
  { then: 'at_risk', if: ['not:passed'] },
  { then: 'at_risk', if: ['not:attendance_met'] },
  { then: 'needs_advising', if: ['at_risk', 'final_failed'] },
]);

export const FACT_LABELS = Object.freeze({
  passed: 'Passed the course',
  excellent_mark: 'Excellent course total',
  resit_range: 'Total is in the resit range',
  attendance_met: 'Attendance requirement met',
  high_attendance: 'High attendance',
  final_failed: 'Failed the final exam component',
  exam_eligible: 'Eligible to sit the final exam',
  good_standing: 'In good standing',
  honours: 'On the honours list',
  resit_eligible: 'Eligible for a resit',
  at_risk: 'At risk',
  needs_advising: 'Should meet an academic advisor',
});

const BASE_NAMES = new Set(BASE_FACTS.map((b) => b.fact));

const holds = (condition, facts) =>
  condition.startsWith('not:') ? !facts.has(condition.slice(4)) : facts.has(condition);

export function checkRules(rules = RULES) {
  for (const rule of rules) {
    for (const condition of rule.if) {
      if (condition.startsWith('not:') && !BASE_NAMES.has(condition.slice(4))) {
        throw new Error(`Rule for "${rule.then}" negates "${condition.slice(4)}", which is not a base fact.`);
      }
    }
  }
  return true;
}

// Forward chaining: keep applying rules until no rule adds a new fact.
export function infer(student, rules = RULES, baseFacts = BASE_FACTS) {
  const facts = new Set();
  const proof = new Map(); // fact -> explanation

  for (const base of baseFacts) {
    if (base.test(student)) {
      facts.add(base.fact);
      proof.set(base.fact, base.because);
    }
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const rule of rules) {
      if (facts.has(rule.then)) continue;
      if (rule.if.every((condition) => holds(condition, facts))) {
        facts.add(rule.then);
        proof.set(rule.then, `Rule: ${rule.then} IF ${rule.if.join(' AND ')}`);
        changed = true;
      }
    }
  }
  return { facts, proof };
}

// Ask one question, like a Prolog query ?- honours(student).
export const query = (student, goal) => infer(student).facts.has(goal);

// Turn the derived facts into one decision and a piece of advice.
export function decide(student) {
  const { facts, proof } = infer(student);
  let status;
  let advice;
  if (facts.has('honours')) {
    status = 'Honours';
    advice = 'Outstanding result. Recommend for the honours list.';
  } else if (facts.has('good_standing')) {
    status = 'Good standing';
    advice = 'On track. No action needed.';
  } else if (facts.has('resit_eligible')) {
    status = 'Resit';
    advice = 'Below the pass mark but close enough for a resit. Book a resit exam.';
  } else if (facts.has('passed')) {
    status = 'Passed, attendance low';
    advice = 'Marks are passing but attendance is below the minimum. Contact the student about attendance.';
  } else if (facts.has('resit_range')) {
    status = 'Fail';
    advice = 'Close to the pass mark, but attendance is below the minimum, so a resit is not allowed.';
  } else {
    status = 'Fail';
    advice = 'Below the resit range. The student needs to retake the course.';
  }
  if (facts.has('needs_advising')) advice += ' Refer to an academic advisor.';

  return {
    status,
    advice,
    atRisk: facts.has('at_risk'),
    examEligible: facts.has('exam_eligible'),
    facts: [...facts],
    reasons: [...proof.entries()].map(([fact, why]) => ({ fact, label: FACT_LABELS[fact] ?? fact, why })),
  };
}
