# AI-assisted development (Task 3)

AI tool: **Claude** (Anthropic), used as a coding assistant. Every generated file was read by the team,
run, and tested with the automated suite in `tests/` and the manual checks in `TESTING.md`.

## 3a. Five prompts we used

**Prompt 1 – requirements and idea**

> We are a group of three in CSCI 310. Our group assignment analysed student marks in Python with imperative,
> functional and OOP versions. Propose a web app idea that extends it for the course project. It needs at least
> four pages with forms, saved data, search or filter, calculations and decisions, navigation and error messages,
> at least two programming paradigms and a mini-interpreter. Give the problem, target users, objectives and
> functional requirements.

*Used for:* the GradeWise idea, the objectives and requirements FR1–FR10 in the README.

**Prompt 2 – data model and validation (OOP + imperative)**

> Write JavaScript ES modules for a `Student` class (id, name, programme, coursework, midterm, final, attendance)
> that validates its input, cannot be changed after creation, and exposes `total` (40/20/40 weighting), `grade`
> (Excellent ≥ 85, Pass ≥ 50, Fail) and `passed`. Add a `StudentRepository` class that keeps records in a
> private field and saves them to localStorage, with add, get, update, remove and an all-or-nothing replaceAll.
> Put validation in a separate function written in imperative style that returns every problem with its field.
> Use custom error classes for duplicates, missing students and storage failures.

*Used for:* `js/models.js`, `js/validation.js`, `js/errors.js`.

**Prompt 3 – statistics in functional style**

> Write a module of pure functions for class statistics: weighted total, grade band, summary (count, average,
> highest, lowest, pass rate, average attendance), grade distribution, top students, the final-exam mark needed
> to reach a target, and one search/filter/sort pipeline. Use map, filter and reduce, no loops with counters, and
> never change the input array. Include `pipe` and a way to combine predicates.

*Used for:* `js/stats.js`.

**Prompt 4 – rule engine (logic paradigm)**

> Write a small rule-based engine in JavaScript in the style of Prolog. Base facts come from a student's data
> (passed, excellent_mark, resit_range, attendance_met, high_attendance, final_failed). Rules derive
> exam_eligible, good_standing, honours, resit_eligible, at_risk and needs_advising. Use forward chaining,
> allow negation only on base facts, treat two rules with the same conclusion as OR, and keep a proof of which
> rule produced each fact so the page can explain the decision.

*Used for:* `js/rules.js` and the Analyzer page.

**Prompt 5 – the mini-interpreter**

> Build an interpreter for a grading mini-language called GradeScript without using eval(). Write a lexer
> (imperative, with character positions), a recursive-descent parser that builds an AST (precedence: OR, AND,
> NOT, comparison, + -, * /, unary minus, calls and brackets), and an evaluator with an environment for
> `LET x = …`. Commands are a table: AVERAGE, SUM, MAX, MIN, ROUND, PASS, GRADE, WEIGHTED, ELIGIBLE,
> ATTENDANCE, TOTAL, STATUS, CLASSAVG, HELP. Check argument counts and types. Every error must have a clear
> message and the position where it happened. `AVERAGE(80,70,90)` → 80, `PASS(65)` → True,
> `ELIGIBLE(45,TRUE)` → True, `UNKNOWN(5)` → an error.

*Used for:* `js/interpreter/` and the Interpreter page.

## 3b. One prompt we improved

**Before (first attempt):**

> Make our CSCI 310 project, a student grades website with an interpreter.

Why it is weak: it does not say which pages to build, which paradigms to show, what the grading policy is,
how the interpreter should work, or how errors should be reported. A prompt like this leaves every design
decision to the AI, and the easiest "interpreter" to generate for it is a calculator that hands the text to
`eval()`, which is unsafe and is not a real interpreter (no tokens, no grammar, no error positions).

**After (improved):** Prompt 5 above. The improvement:

- names the exact pipeline (lexer → parser → AST → evaluator) and forbids `eval()`;
- gives the grammar's precedence levels and the full list of commands;
- states the required behaviour with the four examples from the brief, including the invalid one;
- asks for error messages with positions, so the page can point at the mistake.

Result: an interpreter that matches the brief's examples exactly and reports `UNKNOWN(5)` as
`Unknown command "UNKNOWN". Type HELP() to see the supported commands.`

## 3c. Problems found in AI-generated code, and how we fixed them

We did not accept the generated code as it was. We ran it against unusual input ("exploratory testing") and
found four problems. Each one now has a regression test (`tests/interpreter.test.js`, test 11 and test 10).

| # | Problem in the generated code | How we found it | Fix |
|---|---|---|---|
| 1 | A number with hundreds of digits, or `1e200 * 1e200` written out, printed **`Infinity`** as if it were a real result. `LET x = …` could even store Infinity. | Typed a 400-digit number into the console. | The lexer rejects numbers that are not finite (`"100000000000..." is too large a number.`) and the evaluator checks every numeric result (`The result is too large to calculate.`). |
| 2 | `TOTAL(STU1001)` (ID without quotes) said *Define it first with LET STU1001 = …*, which sends the user the wrong way. | Tried the command the way a user would type it. | A student-ID-shaped name now adds: `If this is a student ID, put it in double quotes: "STU1001".` |
| 3 | `ROUND(-2.5)` gave **-2**, while `ROUND(2.5)` gave 3, because `Math.round` rounds halves up, not away from zero. | Boundary test with negative halves. | Round half away from zero: `sign(n) × round(|n| × 10^p) / 10^p`. Now `ROUND(-2.5)` → `-3`. |
| 4 | `AVERAGE()` said *expects at least 1 **arguments***. | Read every error message in the test table. | Plural only when the expected count is not one; the test now checks the exact wording. |

Code before and after for problem 1 (`js/interpreter/interpreter.js`):

```js
// before (simplified): any number was accepted as a result
run(text) { … const value = this.#evaluateNode(ast); return { ok: true, value, … }; }

// after: every evaluated number must be finite
evaluate(node) {
  const value = this.#evaluateNode(node);
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new InterpreterError('The result is too large to calculate.', node.pos);
  }
  return value;
}
```

**Lesson:** generated code passed the "happy path" examples straight away; the problems were all at the edges
(huge numbers, negative halves, user typos, wording). Testing edge cases ourselves was necessary.
