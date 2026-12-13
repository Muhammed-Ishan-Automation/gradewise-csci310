// Tests for the GradeScript mini-interpreter (lexer, parser, evaluator).
// Run with: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenize } from '../js/interpreter/lexer.js';
import { parse } from '../js/interpreter/parser.js';
import { Interpreter, formatValue } from '../js/interpreter/interpreter.js';
import { StudentRepository, MemoryStorage } from '../js/models.js';
import { SAMPLE_STUDENTS } from '../js/seed.js';

const fresh = () => {
  const repo = new StudentRepository(new MemoryStorage());
  repo.replaceAll(SAMPLE_STUDENTS);
  return new Interpreter({ getStudent: (id) => repo.get(id), allStudents: () => repo.all() });
};

const ok = (interp, text) => {
  const r = interp.run(text);
  assert.equal(r.ok, true, `expected "${text}" to succeed but got: ${r.error}`);
  return r.output;
};

const fails = (interp, text, pattern) => {
  const r = interp.run(text);
  assert.equal(r.ok, false, `expected "${text}" to fail but got ${r.output}`);
  if (pattern) assert.match(r.error, pattern);
  return r;
};

test('the four examples from the project brief', () => {
  const i = fresh();
  assert.equal(ok(i, 'AVERAGE(80,70,90)'), '80');
  assert.equal(ok(i, 'PASS(65)'), 'True');
  assert.equal(ok(i, 'ELIGIBLE(45,TRUE)'), 'True');
  fails(i, 'UNKNOWN(5)', /Unknown command "UNKNOWN"/);
});

test('lexer produces the expected tokens', () => {
  const types = tokenize('AVERAGE(80, 72.5) >= 50').map((t) => t.type);
  assert.deepEqual(types, ['IDENT', 'LPAREN', 'NUMBER', 'COMMA', 'NUMBER', 'RPAREN', 'COMPARE', 'NUMBER', 'EOF']);
  assert.equal(tokenize('.5')[0].value, 0.5);
  assert.equal(tokenize('"STU1001"')[0].value, 'STU1001');
});

test('lexer rejects bad characters, numbers and strings', () => {
  const i = fresh();
  fails(i, 'PASS(65) # comment', /Unexpected character "#"/);
  fails(i, '1.2.3', /not a valid number/);
  fails(i, '5.', /not a valid number/);
  fails(i, 'TOTAL("STU1001)', /never closed/);
});

test('parser respects operator precedence and brackets', () => {
  const i = fresh();
  assert.equal(ok(i, '2 + 3 * 4'), '14');
  assert.equal(ok(i, '(2 + 3) * 4'), '20');
  assert.equal(ok(i, '10 - 4 - 3'), '3');          // left to right
  assert.equal(ok(i, '-5 + 2'), '-3');
  assert.equal(ok(i, '100 / 8'), '12.5');
  const ast = parse(tokenize('1 + 2 * 3'));
  assert.equal(ast.op, '+');
  assert.equal(ast.right.op, '*');
});

test('commands are case-insensitive and can be nested', () => {
  const i = fresh();
  assert.equal(ok(i, 'average(50, 100)'), '75');
  assert.equal(ok(i, 'GRADE(WEIGHTED(80, 70, 60))'), 'Pass');   // 32 + 14 + 24 = 70
  assert.equal(ok(i, 'GRADE(AVERAGE(90, 88, 86))'), 'Excellent');
  assert.equal(ok(i, 'ROUND(AVERAGE(85, 42, 73, 91, 55, 38, 67), 2)'), '64.43'); // assignment dataset
  assert.equal(ok(i, 'MAX(85, 42, 73, 91, 55, 38, 67)'), '91');
});

test('grading commands follow the course policy', () => {
  const i = fresh();
  assert.equal(ok(i, 'PASS(50)'), 'True');
  assert.equal(ok(i, 'PASS(49.99)'), 'False');
  assert.equal(ok(i, 'GRADE(85)'), 'Excellent');
  assert.equal(ok(i, 'GRADE(84)'), 'Pass');
  assert.equal(ok(i, 'GRADE(49)'), 'Fail');
  assert.equal(ok(i, 'ELIGIBLE(39, TRUE)'), 'False');
  assert.equal(ok(i, 'ELIGIBLE(80, FALSE)'), 'False');
  assert.equal(ok(i, 'ATTENDANCE(27, 30)'), '90');
});

test('comparisons and logic operators', () => {
  const i = fresh();
  assert.equal(ok(i, 'WEIGHTED(80, 70, 60) >= 50 AND ATTENDANCE(24, 30) >= 75'), 'True');
  assert.equal(ok(i, 'NOT PASS(40) OR FALSE'), 'True');
  assert.equal(ok(i, 'GRADE(91) == "Excellent"'), 'True');
  assert.equal(ok(i, '3 != 3'), 'False');
  // short-circuit: the right side is never evaluated, so no division error
  assert.equal(ok(i, 'FALSE AND 1 / 0 > 1'), 'False');
});

test('LET binds variables in the environment', () => {
  const i = fresh();
  assert.equal(ok(i, 'LET cw = 72'), '72');
  assert.equal(ok(i, 'LET mid = 65'), '65');
  assert.equal(ok(i, 'WEIGHTED(cw, mid, 58)'), '65');   // 28.8 + 13 + 23.2
  assert.equal(i.variables.get('cw'), 72);
  fails(i, 'CW + 1', /Unknown name "CW"/);              // variable names are case-sensitive
  fails(i, 'LET average = 3', /command name/);
  fails(i, 'LET TRUE = 3', /reserved word/);
  i.reset();
  fails(i, 'cw', /Unknown name/);
});

test('commands that read saved student data', () => {
  const i = fresh();
  assert.equal(ok(i, 'TOTAL("STU1001")'), '90.4');
  assert.equal(ok(i, 'STATUS("STU1001")'), 'Honours');
  assert.equal(ok(i, 'STATUS("STU1003")'), 'Resit');
  assert.equal(ok(i, 'CLASSAVG()'), '62.78');
  fails(i, 'TOTAL("NOPE999")', /No student with ID NOPE999/);
  const empty = new Interpreter({ getStudent: () => { throw new Error('none'); }, allStudents: () => [] });
  fails(empty, 'CLASSAVG()', /no saved students/);
});

test('invalid expressions give clear error messages and positions', () => {
  const i = fresh();
  fails(i, '', /Please type an expression/);
  fails(i, '   ', /Please type an expression/);
  fails(i, 'AVERAGE(80,', /ended too early/);
  fails(i, 'AVERAGE(80, 70', /Missing "\)" to close AVERAGE/);
  fails(i, '(2 + 3', /Missing closing bracket/);
  fails(i, 'PASS(65) 10', /Unexpected "10"/);
  fails(i, 'AVERAGE()', /expects at least 1 argument but got 0/);
  fails(i, 'PASS(60, 70)', /PASS expects 1 argument but got 2/);
  fails(i, 'PASS(120)', /mark from 0 to 100/);
  fails(i, 'PASS(TRUE)', /must be a number, but got a boolean/);
  fails(i, 'ELIGIBLE(45, 1)', /must be a boolean/);
  fails(i, '10 / 0', /Division by zero/);
  fails(i, '"a" + 1', /needs a number, but got a text/);
  fails(i, '1 < 2 < 3', /cannot be chained/);
  fails(i, 'ROUND(2.5, 9)', /0 to 4/);
  fails(i, 'WEIGHTED(1, 2)', /expects 3 arguments but got 2/);
  fails(i, 'ATTENDANCE(31, 30)', /between 0 and the total/);
  const r = fails(i, 'AVERAGE(80, 70) + UNKNOWN(5)');
  assert.equal(r.pos, 18); // points at UNKNOWN
});

test('regression: bugs found during exploratory testing', () => {
  const i = fresh();
  // Bug 1: numbers too large for JavaScript used to print "Infinity" as a result.
  fails(i, '1' + '0'.repeat(400), /too large a number/);
  fails(i, `1${'0'.repeat(200)} * 1${'0'.repeat(200)}`, /too large to calculate/);
  fails(i, `LET big = 1${'0'.repeat(200)} * 1${'0'.repeat(200)}`, /too large/);
  assert.equal(i.variables.has('big'), false);
  // Bug 2: a student ID without quotes gave a confusing "Define it with LET" hint.
  fails(i, 'TOTAL(STU1001)', /put it in double quotes: "STU1001"/);
  // Bug 3: ROUND(-2.5) gave -2 instead of -3.
  assert.equal(ok(i, 'ROUND(-2.5)'), '-3');
  assert.equal(ok(i, 'ROUND(2.5)'), '3');
  assert.equal(ok(i, 'ROUND(2.675, 2)'), '2.68');
});

test('run() never throws, even for strange input', () => {
  const i = fresh();
  for (const text of [null, undefined, ')))', '((((', ',,,', 'LET', 'LET x', 'NOT', '-', '*5']) {
    const r = i.run(text);
    assert.equal(typeof r.ok, 'boolean');
  }
});

test('formatValue shows booleans as True/False and rounds to 2 places', () => {
  assert.equal(formatValue(true), 'True');
  assert.equal(formatValue(false), 'False');
  assert.equal(formatValue(64.428571), '64.43');
  assert.equal(formatValue(80), '80');
  assert.equal(formatValue('Pass'), 'Pass');
});
