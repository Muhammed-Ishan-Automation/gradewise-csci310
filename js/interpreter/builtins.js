// builtins.js — the commands GradeScript understands.
// The commands are DATA: one table entry per command with its name, how many
// arguments it takes, the type of each argument and the function to run.
// To add a command we add one entry; the evaluator does not change.

import { InterpreterError } from './errors.js';
import { PASS_MARK, RESIT_MIN_MARK } from '../config.js';
import { average, sum, round2, weightedTotal, gradeFor } from '../stats.js';
import { decide } from '../rules.js';

// Argument types: number, mark (a number from 0 to 100), boolean, text.
const typeOf = (value) =>
  typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'boolean' : 'text';

function checkArg(command, value, expected, position) {
  const actual = typeOf(value);
  const wanted = expected === 'mark' ? 'number' : expected;
  if (actual !== wanted) {
    throw new InterpreterError(`${command}: argument ${position} must be a ${wanted}, but got a ${actual}.`);
  }
  if (expected === 'mark' && (value < 0 || value > 100)) {
    throw new InterpreterError(`${command}: argument ${position} must be a mark from 0 to 100, but got ${value}.`);
  }
}

export const BUILTINS = Object.freeze({
  AVERAGE: {
    args: { min: 1, max: Infinity, type: 'number' },
    usage: 'AVERAGE(n1, n2, ...)',
    help: 'Mean of the numbers.',
    example: 'AVERAGE(80, 70, 90)',
    run: (xs) => average(xs),
  },
  SUM: {
    args: { min: 1, max: Infinity, type: 'number' },
    usage: 'SUM(n1, n2, ...)',
    help: 'Total of the numbers.',
    example: 'SUM(40, 25, 10)',
    run: (xs) => sum(xs),
  },
  MAX: {
    args: { min: 1, max: Infinity, type: 'number' },
    usage: 'MAX(n1, n2, ...)',
    help: 'Largest of the numbers.',
    example: 'MAX(85, 42, 91)',
    run: (xs) => Math.max(...xs),
  },
  MIN: {
    args: { min: 1, max: Infinity, type: 'number' },
    usage: 'MIN(n1, n2, ...)',
    help: 'Smallest of the numbers.',
    example: 'MIN(85, 42, 91)',
    run: (xs) => Math.min(...xs),
  },
  ROUND: {
    args: { min: 1, max: 2, types: ['number', 'number'] },
    usage: 'ROUND(n, [places])',
    help: 'Rounds n to 0–4 decimal places (default 0).',
    example: 'ROUND(64.4286, 2)',
    run: ([n, places = 0]) => {
      if (!Number.isInteger(places) || places < 0 || places > 4) {
        throw new InterpreterError('ROUND: places must be a whole number from 0 to 4.');
      }
      // round half away from zero, so ROUND(-2.5) is -3 like ROUND(2.5) is 3
      const factor = 10 ** places;
      return (Math.sign(n) * Math.round((Math.abs(n) + Number.EPSILON) * factor)) / factor;
    },
  },
  PASS: {
    args: { min: 1, max: 1, types: ['mark'] },
    usage: 'PASS(mark)',
    help: `True if the mark is at least ${PASS_MARK}.`,
    example: 'PASS(65)',
    run: ([mark]) => mark >= PASS_MARK,
  },
  GRADE: {
    args: { min: 1, max: 1, types: ['mark'] },
    usage: 'GRADE(mark)',
    help: 'Excellent (85+), Pass (50–84) or Fail (below 50).',
    example: 'GRADE(91)',
    run: ([mark]) => gradeFor(mark),
  },
  WEIGHTED: {
    args: { min: 3, max: 3, types: ['mark', 'mark', 'mark'] },
    usage: 'WEIGHTED(coursework, midterm, final)',
    help: 'Course total: 40% coursework, 20% midterm, 40% final.',
    example: 'WEIGHTED(80, 70, 60)',
    run: ([coursework, midterm, final]) => weightedTotal({ coursework, midterm, final }),
  },
  ELIGIBLE: {
    args: { min: 2, max: 2, types: ['mark', 'boolean'] },
    usage: 'ELIGIBLE(mark, attendanceMet)',
    help: `True if the mark is at least ${RESIT_MIN_MARK} and attendance was met (can pass or resit).`,
    example: 'ELIGIBLE(45, TRUE)',
    run: ([mark, attendanceMet]) => mark >= RESIT_MIN_MARK && attendanceMet,
  },
  ATTENDANCE: {
    args: { min: 2, max: 2, types: ['number', 'number'] },
    usage: 'ATTENDANCE(attended, total)',
    help: 'Attendance percentage from classes attended out of total classes.',
    example: 'ATTENDANCE(27, 30)',
    run: ([attended, total]) => {
      if (total <= 0) throw new InterpreterError('ATTENDANCE: total classes must be more than 0.');
      if (attended < 0 || attended > total) {
        throw new InterpreterError('ATTENDANCE: attended must be between 0 and the total number of classes.');
      }
      return round2((attended / total) * 100);
    },
  },
  TOTAL: {
    args: { min: 1, max: 1, types: ['text'] },
    usage: 'TOTAL("studentID")',
    help: 'Course total of a saved student.',
    example: 'TOTAL("STU1001")',
    run: ([id], data) => data.getStudent(id).total,
  },
  STATUS: {
    args: { min: 1, max: 1, types: ['text'] },
    usage: 'STATUS("studentID")',
    help: 'Decision for a saved student from the rule engine.',
    example: 'STATUS("STU1003")',
    run: ([id], data) => decide(data.getStudent(id)).status,
  },
  CLASSAVG: {
    args: { min: 0, max: 0, types: [] },
    usage: 'CLASSAVG()',
    help: 'Average course total of all saved students.',
    example: 'CLASSAVG()',
    run: (_, data) => {
      const students = data.allStudents();
      if (students.length === 0) throw new InterpreterError('CLASSAVG: there are no saved students yet.');
      return round2(average(students.map((s) => s.total)));
    },
  },
  HELP: {
    args: { min: 0, max: 0, types: [] },
    usage: 'HELP()',
    help: 'Lists every command.',
    example: 'HELP()',
    run: () => Object.keys(BUILTINS).join(', '),
  },
});

// Check the number and type of arguments, then run the command.
export function callBuiltin(name, args, data, pos) {
  const command = BUILTINS[name];
  if (!command) {
    throw new InterpreterError(`Unknown command "${name}". Type HELP() to see the supported commands.`, pos);
  }
  const { min, max } = command.args;
  if (args.length < min || args.length > max) {
    const expected = min === max ? `${min}` : max === Infinity ? `at least ${min}` : `${min} to ${max}`;
    throw new InterpreterError(
      `${name} expects ${expected} argument${min === 1 && (max === 1 || max === Infinity) ? '' : 's'} but got ${args.length}. Usage: ${command.usage}`,
      pos,
    );
  }
  try {
    args.forEach((value, i) => checkArg(name, value, command.args.type ?? command.args.types[i], i + 1));
    return command.run(args, data);
  } catch (err) {
    if (err instanceof InterpreterError && err.pos === null) err.pos = pos;
    if (!(err instanceof InterpreterError)) throw new InterpreterError(`${name}: ${err.message}`, pos);
    throw err;
  }
}
