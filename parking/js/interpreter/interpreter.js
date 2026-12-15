// interpreter.js — step 3: walk the syntax tree and compute a value.
// The Interpreter object keeps an ENVIRONMENT (a map from variable names to
// values) so that "LET x = 80" binds x, and later expressions can use it.
// User input is never passed to JavaScript's eval(); only the operations
// written below can run.
//
//   text --tokenize--> tokens --parse--> AST --evaluate--> value --format--> output

import { tokenize } from './lexer.js?v=7';
import { parse, KEYWORDS } from './parser.js?v=7';
import { callBuiltin, BUILTINS } from './builtins.js?v=7';
import { InterpreterError } from './errors.js?v=7';
import { ZONE_CODES, DEFAULT_DATE } from '../config.js?v=7';
import { TICKET_PATTERN } from '../validation.js?v=7';

// The console takes one line at a time. A limit keeps very long or very deeply
// nested input from overflowing the call stack (fix for bug B5).
export const MAX_INPUT_LENGTH = 500;

const typeOf = (v) => (typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'boolean' : 'text');

// Turn a value into the text shown to the user.
export function formatValue(value) {
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value === 'number') {
    return Number.isInteger(value) ? String(value) : String(Math.round((value + Number.EPSILON) * 100) / 100);
  }
  return String(value);
}

const noData = {
  getStay() {
    throw new InterpreterError('No tickets are available here.');
  },
  allStays: () => [],
  clockMinutes: () => 18 * 60,
  demoDate: () => DEFAULT_DATE,
};

export class Interpreter {
  #env = new Map();
  #data;

  // data: an object with getStay(id), allStays(), clockMinutes() and
  // demoDate(), used by DUE, STATUS, SPACES, REVENUE, CLOCK and DAY. The app
  // passes in its tickets and its demo clock.
  constructor(data = noData) {
    this.#data = data;
  }

  get variables() {
    return new Map(this.#env);
  }

  reset() {
    this.#env.clear();
  }

  // Run one line of ParkScript. Never throws: returns a result object.
  run(text) {
    let tokens = [];
    let ast = null;
    try {
      const source = String(text ?? '');
      if (source.length > MAX_INPUT_LENGTH) {
        throw new InterpreterError(`The expression is too long (${source.length} characters). Please keep it to ${MAX_INPUT_LENGTH} characters or fewer.`, null);
      }
      tokens = tokenize(source);
      ast = parse(tokens);
      const value = this.evaluate(ast);
      return { ok: true, value, output: formatValue(value), tokens, ast };
    } catch (err) {
      if (err instanceof InterpreterError) {
        return { ok: false, error: err.message, pos: err.pos, tokens, ast };
      }
      return { ok: false, error: `Internal error: ${err.message}`, pos: null, tokens, ast };
    }
  }

  // Evaluate a node, then make sure a number result is a real, finite number.
  // (Fix for a bug found in testing: very large numbers used to show "Infinity".)
  evaluate(node) {
    const value = this.#evaluateNode(node);
    if (typeof value === 'number' && !Number.isFinite(value)) {
      throw new InterpreterError('The result is too large to calculate.', node.pos);
    }
    return value;
  }

  #evaluateNode(node) {
    switch (node.type) {
      case 'Number':
      case 'Time': // a time literal is already minutes since midnight
      case 'String':
      case 'Boolean':
        return node.value;

      case 'Variable': {
        if (!this.#env.has(node.name)) {
          // Hints for three common mistakes: a command without brackets, and a
          // zone or ticket number without quotes (fix for a confusing message
          // found in testing).
          const upper = node.name.toUpperCase();
          if (BUILTINS[upper]) {
            throw new InterpreterError(`${upper} is a command, so it needs brackets, for example ${BUILTINS[upper].example}.`, node.pos);
          }
          let hint = '';
          if (ZONE_CODES.includes(upper)) hint = ` Zones are text, so put it in double quotes: "${upper}".`;
          else if (TICKET_PATTERN.test(upper)) hint = ` Ticket numbers are text, so put it in double quotes: "${upper}".`;
          throw new InterpreterError(`Unknown name "${node.name}". Define it first with LET ${node.name} = ...${hint}`, node.pos);
        }
        return this.#env.get(node.name);
      }

      case 'Let': {
        if (BUILTINS[node.name.toUpperCase()] || KEYWORDS.has(node.name.toUpperCase())) {
          throw new InterpreterError(`"${node.name}" is a command name and cannot be used as a variable.`, node.pos);
        }
        const value = this.evaluate(node.value);
        this.#env.set(node.name, value);
        return value;
      }

      case 'Negate': {
        const value = this.evaluate(node.operand);
        this.#require('number', value, 'The minus sign', node.pos);
        return -value;
      }

      case 'Not': {
        const value = this.evaluate(node.operand);
        this.#require('boolean', value, 'NOT', node.pos);
        return !value;
      }

      case 'Logical': {
        const left = this.evaluate(node.left);
        this.#require('boolean', left, node.op, node.pos);
        // short-circuit, like most languages: the right side may not run
        if (node.op === 'AND' && !left) return false;
        if (node.op === 'OR' && left) return true;
        const right = this.evaluate(node.right);
        this.#require('boolean', right, node.op, node.pos);
        return right;
      }

      case 'Binary':
        return this.#binary(node);

      case 'Call': {
        const args = node.args.map((arg) => this.evaluate(arg));
        return callBuiltin(node.name, args, this.#data, node.pos);
      }

      default:
        throw new InterpreterError(`Unknown syntax node "${node.type}".`, node.pos);
    }
  }

  #binary(node) {
    const left = this.evaluate(node.left);
    const right = this.evaluate(node.right);

    if (node.op === '==' || node.op === '!=') {
      if (typeOf(left) !== typeOf(right)) {
        throw new InterpreterError(`Cannot compare a ${typeOf(left)} with a ${typeOf(right)}.`, node.pos);
      }
      return node.op === '==' ? left === right : left !== right;
    }

    this.#require('number', left, `"${node.op}"`, node.pos);
    this.#require('number', right, `"${node.op}"`, node.pos);

    switch (node.op) {
      case '+': return left + right;
      case '-': return left - right;
      case '*': return left * right;
      case '/':
        if (right === 0) throw new InterpreterError('Division by zero is not allowed.', node.pos);
        return left / right;
      case '>=': return left >= right;
      case '<=': return left <= right;
      case '>': return left > right;
      case '<': return left < right;
      default:
        throw new InterpreterError(`Unknown operator "${node.op}".`, node.pos);
    }
  }

  #require(type, value, what, pos) {
    if (typeOf(value) !== type) {
      throw new InterpreterError(`${what} needs a ${type}, but got a ${typeOf(value)}.`, pos);
    }
  }
}

// Pretty-print an AST as an indented tree (shown on the interpreter page).
export function astToText(node, indent = '') {
  if (!node) return '';
  const pad = `${indent}  `;
  switch (node.type) {
    case 'Number': return `${indent}Number ${node.value}`;
    case 'Time': return `${indent}Time ${node.text} (${node.value} min)`;
    case 'String': return `${indent}Text "${node.value}"`;
    case 'Boolean': return `${indent}Boolean ${node.value ? 'TRUE' : 'FALSE'}`;
    case 'Variable': return `${indent}Variable ${node.name}`;
    case 'Let': return `${indent}Let ${node.name}\n${astToText(node.value, pad)}`;
    case 'Negate': return `${indent}Negate\n${astToText(node.operand, pad)}`;
    case 'Not': return `${indent}Not\n${astToText(node.operand, pad)}`;
    case 'Logical':
    case 'Binary':
      return `${indent}${node.type === 'Logical' ? 'Logical' : 'Binary'} ${node.op}\n${astToText(node.left, pad)}\n${astToText(node.right, pad)}`;
    case 'Call':
      return [`${indent}Call ${node.name}`, ...node.args.map((a) => astToText(a, pad))].join('\n');
    default: return `${indent}${node.type}`;
  }
}
