// lexer.js — step 1 of the interpreter: turn text into TOKENS.
// Written in IMPERATIVE style: a position counter walks through the input one
// character at a time, and a loop decides what kind of token starts there.
//
//   'FEE("A", 90)'      ->  IDENT(FEE) LPAREN STRING(A) COMMA NUMBER(90) RPAREN EOF
//   "DURATION(08:30, 11:00)" -> ... TIME(08:30) ... TIME(11:00) ...
//
// ParkScript adds one token that GradeWise's language did not have: a TIME
// such as 08:30. Its value is the number of minutes since midnight (510), so
// times can be subtracted and compared like numbers.

import { InterpreterError } from './errors.js?v=6';

export const TokenType = Object.freeze({
  NUMBER: 'NUMBER',
  TIME: 'TIME',       // 08:30 (value: minutes since midnight)
  STRING: 'STRING',
  IDENT: 'IDENT',
  LPAREN: 'LPAREN',
  RPAREN: 'RPAREN',
  COMMA: 'COMMA',
  OP: 'OP',           // + - * /
  COMPARE: 'COMPARE', // >= <= > < == !=
  ASSIGN: 'ASSIGN',   // =
  EOF: 'EOF',
});

const isDigit = (ch) => ch >= '0' && ch <= '9';
const isLetter = (ch) => (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z') || ch === '_';

// Phones type curly quotes (“EV”) when the user types a straight one, so treat
// them as straight double quotes. (Fix for bug B17.)
export const straightenQuotes = (text) => text.replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"');

export function tokenize(input) {
  const text = straightenQuotes(input);
  const tokens = [];
  let pos = 0;

  while (pos < text.length) {
    const ch = text[pos];

    // 1. skip spaces
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      pos += 1;
      continue;
    }

    // 2. times: 8:30 or 08:30 (one or two digits, a colon, two digits)
    if (isDigit(ch)) {
      let end = pos;
      while (end < text.length && isDigit(text[end])) end += 1;
      if (text[end] === ':') {
        const start = pos;
        const hoursText = text.slice(start, end);
        const minutesText = text.slice(end + 1, end + 3);
        const after = text[end + 3] ?? '';
        if (hoursText.length > 2 || minutesText.length !== 2 || !isDigit(minutesText[0]) || !isDigit(minutesText[1]) || isDigit(after)) {
          throw new InterpreterError(`"${text.slice(start, end + 3)}" is not a valid time. Write times as HH:MM, for example 08:30.`, start);
        }
        const hours = Number(hoursText);
        const minutes = Number(minutesText);
        if (hours > 23 || minutes > 59) {
          throw new InterpreterError(`"${hoursText}:${minutesText}" is not a real time of day (00:00 to 23:59).`, start);
        }
        const raw = `${hoursText.padStart(2, '0')}:${minutesText}`;
        tokens.push({ type: TokenType.TIME, value: hours * 60 + minutes, text: raw, pos: start });
        pos = end + 3;
        continue;
      }
    }

    // 3. numbers: 80, 72.5, .5
    if (isDigit(ch) || (ch === '.' && isDigit(text[pos + 1] ?? ''))) {
      const start = pos;
      let dots = 0;
      while (pos < text.length && (isDigit(text[pos]) || text[pos] === '.')) {
        if (text[pos] === '.') dots += 1;
        pos += 1;
      }
      const raw = text.slice(start, pos);
      if (dots > 1 || raw.endsWith('.')) {
        throw new InterpreterError(`"${raw}" is not a valid number.`, start);
      }
      if (!Number.isFinite(Number(raw))) {
        throw new InterpreterError(`"${raw.slice(0, 12)}..." is too large a number.`, start);
      }
      tokens.push({ type: TokenType.NUMBER, value: Number(raw), text: raw, pos: start });
      continue;
    }

    // 4. names: commands (FEE), keywords (TRUE, LET) and variables (x)
    if (isLetter(ch)) {
      const start = pos;
      while (pos < text.length && (isLetter(text[pos]) || isDigit(text[pos]))) pos += 1;
      const raw = text.slice(start, pos);
      tokens.push({ type: TokenType.IDENT, value: raw, text: raw, pos: start });
      continue;
    }

    // 5. text in double quotes: "EV", "PK1003"
    if (ch === '"') {
      const start = pos;
      pos += 1;
      while (pos < text.length && text[pos] !== '"') pos += 1;
      if (pos >= text.length) {
        throw new InterpreterError('Text started with " but was never closed.', start);
      }
      const value = text.slice(start + 1, pos);
      pos += 1; // skip the closing quote
      tokens.push({ type: TokenType.STRING, value, text: `"${value}"`, pos: start });
      continue;
    }

    // 6. two-character comparison operators
    const two = text.slice(pos, pos + 2);
    if (two === '>=' || two === '<=' || two === '==' || two === '!=') {
      tokens.push({ type: TokenType.COMPARE, value: two, text: two, pos });
      pos += 2;
      continue;
    }

    // 7. single-character symbols
    if (ch === '>' || ch === '<') {
      tokens.push({ type: TokenType.COMPARE, value: ch, text: ch, pos });
    } else if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: TokenType.OP, value: ch, text: ch, pos });
    } else if (ch === '(') {
      tokens.push({ type: TokenType.LPAREN, value: ch, text: ch, pos });
    } else if (ch === ')') {
      tokens.push({ type: TokenType.RPAREN, value: ch, text: ch, pos });
    } else if (ch === ',') {
      tokens.push({ type: TokenType.COMMA, value: ch, text: ch, pos });
    } else if (ch === '=') {
      tokens.push({ type: TokenType.ASSIGN, value: ch, text: ch, pos });
    } else {
      throw new InterpreterError(`Unexpected character "${ch}".`, pos);
    }
    pos += 1;
  }

  tokens.push({ type: TokenType.EOF, value: null, text: 'end of input', pos: text.length });
  return tokens;
}
