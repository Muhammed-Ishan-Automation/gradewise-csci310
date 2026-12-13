// lexer.js — step 1 of the interpreter: turn text into TOKENS.
// Written in IMPERATIVE style: a position counter walks through the input one
// character at a time, and a loop decides what kind of token starts there.
//
//   "AVERAGE(80, 70)"  ->  IDENT(AVERAGE) LPAREN NUMBER(80) COMMA NUMBER(70) RPAREN EOF

import { InterpreterError } from './errors.js';

export const TokenType = Object.freeze({
  NUMBER: 'NUMBER',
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

export function tokenize(text) {
  const tokens = [];
  let pos = 0;

  while (pos < text.length) {
    const ch = text[pos];

    // 1. skip spaces
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      pos += 1;
      continue;
    }

    // 2. numbers: 80, 72.5, .5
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

    // 3. names: commands (AVERAGE), keywords (TRUE, LET) and variables (x)
    if (isLetter(ch)) {
      const start = pos;
      while (pos < text.length && (isLetter(text[pos]) || isDigit(text[pos]))) pos += 1;
      const raw = text.slice(start, pos);
      tokens.push({ type: TokenType.IDENT, value: raw, text: raw, pos: start });
      continue;
    }

    // 4. text in double quotes: "AUD30330"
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

    // 5. two-character comparison operators
    const two = text.slice(pos, pos + 2);
    if (two === '>=' || two === '<=' || two === '==' || two === '!=') {
      tokens.push({ type: TokenType.COMPARE, value: two, text: two, pos });
      pos += 2;
      continue;
    }

    // 6. single-character symbols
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
