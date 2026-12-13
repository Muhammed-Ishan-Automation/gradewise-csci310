// errors.js — every interpreter error carries the character position where
// the problem was found, so the page can point at it with a caret (^).

export class InterpreterError extends Error {
  constructor(message, pos = null) {
    super(message);
    this.name = 'InterpreterError';
    this.pos = pos;
  }
}
