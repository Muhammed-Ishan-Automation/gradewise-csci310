// Tests for the ParkScript interpreter: lexer, parser and evaluator.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenize } from '../js/interpreter/lexer.js?v=4';
import { parse } from '../js/interpreter/parser.js?v=4';
import { Interpreter, astToText } from '../js/interpreter/interpreter.js?v=4';
import { Ticket } from '../js/models.js?v=4';
import { SAMPLE_TICKETS } from '../js/seed.js?v=4';

const stays = SAMPLE_TICKETS.map((t) => new Ticket(t).at('18:00'));
const data = {
  getStay: (id) => {
    const s = stays.find((x) => x.id === id.toUpperCase());
    if (!s) throw new Error(`no ticket ${id}`);
    return s;
  },
  allStays: () => stays,
  clockMinutes: () => 1080,
};
const run = (text, it = new Interpreter(data)) => it.run(text);
const out = (text) => {
  const r = run(text);
  assert.equal(r.ok, true, `${text}: ${r.error}`);
  return r.output;
};
const err = (text) => {
  const r = run(text);
  assert.equal(r.ok, false, `${text} should fail`);
  return r;
};

test('the lexer reads times as minutes since midnight', () => {
  const tokens = tokenize('DURATION(08:30, 9:05)');
  assert.deepEqual(tokens.map((t) => t.type), ['IDENT', 'LPAREN', 'TIME', 'COMMA', 'TIME', 'RPAREN', 'EOF']);
  assert.equal(tokens[2].value, 510);
  assert.equal(tokens[4].text, '09:05');
});

test('the parser builds a tree with the right precedence', () => {
  const ast = parse(tokenize('FEE("A", 95) + 2 * 3 > 10'));
  assert.equal(ast.op, '>');
  assert.equal(ast.left.op, '+');
  assert.equal(ast.left.right.op, '*');
  assert.match(astToText(parse(tokenize('DURATION(08:30, 11:00)'))), /Time 08:30 \(510 min\)/);
});

test('parking commands give the documented results', () => {
  assert.equal(out('FEE("A", 95)'), '10');
  assert.equal(out('FEE("A", 95, "SUV")'), '12.5');
  assert.equal(out('fee("ev", 60, "electric")'), '6');
  assert.equal(out('FREE(12)'), 'True');
  assert.equal(out('FREE(16)'), 'False');
  assert.equal(out('HOURS(95)'), '2');
  assert.equal(out('RATE("VIP")'), '10');
  assert.equal(out('DURATION(08:30, 11:05)'), '155');
  assert.equal(out('OVERSTAY("A", 300)'), '60');
  assert.equal(out('FINE("EV", 200, "Car")'), '1100');
  assert.equal(out('FINE("A", 300, "Car", TRUE)'), '0');
  assert.equal(out('ALLOWED("VIP", "Car", TRUE)'), 'True');
  assert.equal(out('ALLOWED("EV", "Car")'), 'False');
});

test('commands that read the car park data', () => {
  assert.equal(out('STATUS("PK1003")'), 'Tow risk');
  assert.equal(out('DUE("PK1006")'), '1012');
  assert.equal(out('SPACES("EV")'), '7');
  assert.equal(out('REVENUE()'), '1366.75');
  assert.equal(out('TIME(CLOCK() - 90)'), '16:30');
});

test('variables, logic and comparisons of times', () => {
  const it = new Interpreter(data);
  assert.equal(run('LET stay = DURATION(09:00, 13:45)', it).output, '285');
  assert.equal(run('FEE("B", stay, "SUV") + FINE("B", stay)', it).output, '18.75');
  assert.equal(out('12:30 > 09:00'), 'True');
  assert.equal(out('SPACES("EV") > 0 AND NOT FREE(40)'), 'True');
});

test('invalid input gives a clear error and a position', () => {
  assert.match(err('FEE(A, 90)').error, /Zones are text, so put it in double quotes: "A"/);
  assert.match(err('STATUS(PK1003)').error, /Ticket numbers are text/);
  assert.match(err('FEE("Z", 90)').error, /"Z" is not a zone/);
  assert.match(err('FEE("A", 90, "Bus")').error, /not a vehicle type/);
  assert.match(err('DURATION(11:00, 08:30)').error, /exit time is before the entry time/);
  assert.match(err('25:00').error, /not a real time of day/);
  assert.match(err('8:5').error, /HH:MM/);
  assert.match(err('FEE("A")').error, /expects 2 to 3 arguments but got 1/);
  assert.match(err('HOURS(-5)').error, /whole minutes from 0 to 1440/);
  assert.match(err('FEE').error, /needs brackets/);
  assert.match(err('PARK(5)').error, /Unknown command "PARK"/);
  assert.match(err('DUE("PK9999")').error, /DUE: no ticket PK9999/);
  const r = err('FINE("A",');
  assert.equal(r.pos, 9);
  assert.match(r.error, /ended too early/);
  assert.match(err('10 / 0').error, /Division by zero/);
  assert.match(err('').error, /Please type an expression/);
});

test('user input is never run as JavaScript', () => {
  assert.match(err('alert(1)').error, /Unknown command "ALERT"/);
  assert.match(err('FEE("A", 90); 1').error, /Unexpected character ";"/);
});

test('PERMIT compares the student semester permit with paying by the hour', () => {
  // zone B, 6 hours a day, 4 days a week: 6 h × AED 3 × 4 × 15 weeks = 1080, minus the AED 700 permit
  assert.equal(out('PERMIT(6, 4, "B")'), '380');
  // zone A, 2 hours a day, 2 days a week: 2 h × AED 5 × 2 × 15 = 300, so the permit costs 400 more
  assert.equal(out('PERMIT(2, 2, "A")'), '-400');
  // the daily cap still applies: 14 h in zone A is AED 60 a day, not 70
  assert.equal(out('PERMIT(14, 5, "A")'), '3800');
  assert.match(err('PERMIT(6, 4, "EV")').error, /zone "A" or "B"/);
  assert.match(err('PERMIT(20, 4)').error, /at most 14/);
  assert.match(err('PERMIT(6, 7)').error, /from 1 to 6/);
});
