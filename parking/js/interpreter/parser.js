// parser.js — step 2 of the interpreter: turn TOKENS into a syntax tree (AST).
// It is a recursive-descent parser: one method per grammar rule, and each
// method calls the method for the rule with the next-higher precedence.
//
// Grammar of ParkScript (lowest precedence first):
//   statement  := "LET" NAME "=" expression | expression
//   expression := and ( "OR" and )*
//   and        := not ( "AND" not )*
//   not        := "NOT" not | comparison
//   comparison := sum ( (">=" | "<=" | ">" | "<" | "==" | "!=") sum )?
//   sum        := product ( ("+" | "-") product )*
//   product    := unary ( ("*" | "/") unary )*
//   unary      := "-" unary | primary
//   primary    := NUMBER | TIME | STRING | "TRUE" | "FALSE"
//               | NAME "(" [ expression ( "," expression )* ] ")"   -- a command call
//               | NAME                                               -- a variable
//               | "(" expression ")"
//
// Example: 'FEE("A", DURATION(08:30, 11:00)) > 10' becomes
//   Binary >
//     Call FEE
//       Text "A"
//       Call DURATION
//         Time 08:30
//         Time 11:00
//     Number 10

import { TokenType } from './lexer.js?v=3';
import { InterpreterError } from './errors.js?v=3';

export const KEYWORDS = new Set(['LET', 'TRUE', 'FALSE', 'AND', 'OR', 'NOT']);

const isKeyword = (token, word) =>
  token.type === TokenType.IDENT && token.value.toUpperCase() === word;

export class Parser {
  #tokens;
  #index = 0;

  constructor(tokens) {
    this.#tokens = tokens;
  }

  // ---- helpers ------------------------------------------------------------
  #peek(offset = 0) {
    return this.#tokens[Math.min(this.#index + offset, this.#tokens.length - 1)];
  }

  #next() {
    const token = this.#peek();
    if (token.type !== TokenType.EOF) this.#index += 1;
    return token;
  }

  #expect(type, message) {
    const token = this.#peek();
    if (token.type !== type) throw new InterpreterError(message, token.pos);
    return this.#next();
  }

  // ---- grammar rules --------------------------------------------------------
  parse() {
    if (this.#peek().type === TokenType.EOF) {
      throw new InterpreterError('Please type an expression, for example FEE("A", 90).', 0);
    }
    const node = this.#statement();
    const extra = this.#peek();
    if (extra.type !== TokenType.EOF) {
      throw new InterpreterError(`Unexpected "${extra.text}" after the end of the expression.`, extra.pos);
    }
    return node;
  }

  #statement() {
    if (isKeyword(this.#peek(), 'LET')) {
      const letToken = this.#next();
      const name = this.#expect(TokenType.IDENT, 'LET must be followed by a variable name, for example LET x = 5.');
      if (KEYWORDS.has(name.value.toUpperCase())) {
        throw new InterpreterError(`"${name.value}" is a reserved word and cannot be used as a variable name.`, name.pos);
      }
      this.#expect(TokenType.ASSIGN, `Expected "=" after LET ${name.value}.`);
      const value = this.#expression();
      return { type: 'Let', name: name.value, value, pos: letToken.pos };
    }
    return this.#expression();
  }

  #expression() {
    let left = this.#and();
    while (isKeyword(this.#peek(), 'OR')) {
      const op = this.#next();
      left = { type: 'Logical', op: 'OR', left, right: this.#and(), pos: op.pos };
    }
    return left;
  }

  #and() {
    let left = this.#not();
    while (isKeyword(this.#peek(), 'AND')) {
      const op = this.#next();
      left = { type: 'Logical', op: 'AND', left, right: this.#not(), pos: op.pos };
    }
    return left;
  }

  #not() {
    if (isKeyword(this.#peek(), 'NOT')) {
      const op = this.#next();
      return { type: 'Not', operand: this.#not(), pos: op.pos };
    }
    return this.#comparison();
  }

  #comparison() {
    const left = this.#sum();
    if (this.#peek().type === TokenType.COMPARE) {
      const op = this.#next();
      const right = this.#sum();
      if (this.#peek().type === TokenType.COMPARE) {
        throw new InterpreterError('Comparisons cannot be chained. Use AND, for example x >= 50 AND x < 85.', this.#peek().pos);
      }
      return { type: 'Binary', op: op.value, left, right, pos: op.pos };
    }
    return left;
  }

  #sum() {
    let left = this.#product();
    while (this.#peek().type === TokenType.OP && (this.#peek().value === '+' || this.#peek().value === '-')) {
      const op = this.#next();
      left = { type: 'Binary', op: op.value, left, right: this.#product(), pos: op.pos };
    }
    return left;
  }

  #product() {
    let left = this.#unary();
    while (this.#peek().type === TokenType.OP && (this.#peek().value === '*' || this.#peek().value === '/')) {
      const op = this.#next();
      left = { type: 'Binary', op: op.value, left, right: this.#unary(), pos: op.pos };
    }
    return left;
  }

  #unary() {
    if (this.#peek().type === TokenType.OP && this.#peek().value === '-') {
      const op = this.#next();
      return { type: 'Negate', operand: this.#unary(), pos: op.pos };
    }
    return this.#primary();
  }

  #primary() {
    const token = this.#peek();

    if (token.type === TokenType.NUMBER) {
      this.#next();
      return { type: 'Number', value: token.value, pos: token.pos };
    }

    if (token.type === TokenType.TIME) {
      this.#next();
      return { type: 'Time', value: token.value, text: token.text, pos: token.pos };
    }

    if (token.type === TokenType.STRING) {
      this.#next();
      return { type: 'String', value: token.value, pos: token.pos };
    }

    if (token.type === TokenType.IDENT) {
      const upper = token.value.toUpperCase();
      if (upper === 'TRUE' || upper === 'FALSE') {
        this.#next();
        return { type: 'Boolean', value: upper === 'TRUE', pos: token.pos };
      }
      if (KEYWORDS.has(upper)) {
        throw new InterpreterError(`"${token.value}" cannot be used here.`, token.pos);
      }
      this.#next();
      if (this.#peek().type === TokenType.LPAREN) return this.#call(token);
      return { type: 'Variable', name: token.value, pos: token.pos };
    }

    if (token.type === TokenType.LPAREN) {
      this.#next();
      const inner = this.#expression();
      this.#expect(TokenType.RPAREN, 'Missing closing bracket ")".');
      return inner;
    }

    if (token.type === TokenType.EOF) {
      throw new InterpreterError('The expression ended too early. Something is missing at the end.', token.pos);
    }
    throw new InterpreterError(`Unexpected "${token.text}".`, token.pos);
  }

  #call(nameToken) {
    this.#next(); // skip "("
    const args = [];
    if (this.#peek().type !== TokenType.RPAREN) {
      args.push(this.#expression());
      while (this.#peek().type === TokenType.COMMA) {
        this.#next();
        args.push(this.#expression());
      }
    }
    this.#expect(TokenType.RPAREN, `Missing ")" to close ${nameToken.value.toUpperCase()}(.`);
    return { type: 'Call', name: nameToken.value.toUpperCase(), args, pos: nameToken.pos };
  }
}

export const parse = (tokens) => new Parser(tokens).parse();
