# GradeWise – Student Performance Analyzer

CSCI 310 Principles of Programming Languages · Group Project · Fall 2026

| Member | ID | Role |
|---|---|---|
| Muhammed Ishan (team leader) | AUD30330 | Requirements and design, GradeScript interpreter, deployment and GitHub |
| Mohammed Mutaz | AUD30274 | Functional statistics module, Dashboard and Records pages, automated tests |
| Neerav | AUD30772 | OOP models and repository, Add/Edit form and validation, rule engine and Analyzer |

**Live app:** https://muhammed-ishan-automation.github.io/gradewise-csci310/
**Repository:** https://github.com/Muhammed-Ishan-Automation/gradewise-csci310

> **Two versions of the project live in this repository.** The team will submit one of them.
>
> | Version | Topic | Live app | Code and documents |
> |---|---|---|---|
> | GradeWise | Student performance analyzer, GradeScript language | https://muhammed-ishan-automation.github.io/gradewise-csci310/ | this folder |
> | ParkWise | Smart parking system, ParkScript language | https://muhammed-ishan-automation.github.io/gradewise-csci310/parking/ | [`parking/`](parking/README.md) |

---

## 1. Problem and users

Our group assignment analysed a fixed list of marks in Python (`[85, 42, 73, 91, 55, 38, 67]`). Instructors and
academic advisors need more than that: they keep marks for several assessments, have to apply the course's
weighting and attendance rules, and must spot students who are at risk early enough to help them.

GradeWise is a small web application for an **instructor or academic advisor** who manages one course section.
It stores student records, calculates weighted course totals, applies the grading and attendance policy with a
rule engine, explains every decision, and includes **GradeScript**, a mini-language with its own interpreter for
quick grading calculations.

### Objectives

1. Store, edit, search and remove student records with clear validation messages.
2. Calculate weighted totals, grade bands and class statistics correctly.
3. Decide each student's status (Honours, Good standing, Resit, Fail…) from explicit rules and show why.
4. Let a user type grading expressions such as `AVERAGE(80,70,90)` and get a result or a clear error.
5. Show four programming paradigms working together in one application.

### Functional requirements

| # | Requirement | Where |
|---|---|---|
| FR1 | Add a student with ID, name, programme, three marks and attendance; reject invalid input with a message per field. | Add Student |
| FR2 | Edit an existing student's record; the ID cannot change. | Add Student (`?id=`) |
| FR3 | Save records in the browser so they are still there after a reload. | all pages (localStorage) |
| FR4 | Search by name or ID, filter by grade and programme, sort by any key. | Records |
| FR5 | Delete a record after confirmation; export all records to JSON and import them back (all-or-nothing). | Records |
| FR6 | Compute total = 40% coursework + 20% midterm + 40% final, grade band and class statistics. | Dashboard, Records |
| FR7 | Decide a status with a rule engine and list the facts and rules behind it. | Analyzer |
| FR8 | Calculate the final-exam mark needed to pass (50) and to reach Excellent (85). | Analyzer |
| FR9 | Interpret GradeScript expressions, show tokens, syntax tree and variables, and report errors with their position. | Interpreter |
| FR10 | Navigate between all pages from a menu; show a friendly page for unknown addresses. | all pages, 404 |

## 2. Pages

| Page | File | What it does |
|---|---|---|
| Dashboard | `index.html` | Class average, pass rate, highest/lowest, at-risk count, grade distribution bars, at-risk list, top three. |
| Add / Edit Student | `students.html` | Form with live total preview, inline field errors, duplicate-ID check, edit mode via `?id=`. |
| Records | `records.html` | Search, grade and programme filters, sorting, delete, export and import JSON, reset sample data. |
| Analyzer | `analyzer.html` | Weighted breakdown, rule-engine decision and reasons, what-if final mark calculator. |
| Interpreter | `interpreter.html` | GradeScript console with history, examples (valid and invalid), tokens, AST, variables, command reference. |

The app starts with eight **made-up** sample students (STU1001–STU1008). No real student data is used.

## 3. Programming paradigms

| Paradigm | File(s) | What to look at |
|---|---|---|
| **Imperative** | `js/validation.js`, `js/interpreter/lexer.js` | Step-by-step checks that push errors onto a list; a position counter that walks the input one character at a time. |
| **Functional** | `js/stats.js` | Pure functions only: `map`, `filter`, `reduce`, `pipe`, `allOf`, curried predicates such as `matchesQuery(q)`; nothing is changed in place. |
| **Object-oriented** | `js/models.js`, `js/errors.js`, `js/interpreter/parser.js`, `js/interpreter/interpreter.js` | `Student` (frozen, getters for `total`/`grade`), `StudentRepository` with private `#` fields (encapsulation), an error class hierarchy (inheritance), `Parser` and `Interpreter` classes. |
| **Logic / rule-based** | `js/rules.js` | Facts and rules (`honours IF excellent_mark AND high_attendance`), forward chaining, negation as failure, a proof trace for every conclusion – the same idea as a Prolog program. |

Example – the same question in two paradigms:

```js
// Functional (stats.js): pass rate with filter, no loop counter
const passed = totals.filter((t) => t >= PASS_MARK);
const passRate = round2((passed.length / totals.length) * 100);

// Logic (rules.js): a rule, not an if-statement
{ then: 'good_standing', if: ['passed', 'attendance_met'] }
```

## 4. GradeScript mini-language

The interpreter (`js/interpreter/`) runs in three steps and never uses JavaScript's `eval()`:

```
text --lexer--> tokens --parser--> syntax tree (AST) --evaluator--> value
```

### Grammar

```
statement  := "LET" NAME "=" expression | expression
expression := and ( "OR" and )*
and        := not ( "AND" not )*
not        := "NOT" not | comparison
comparison := sum ( (">=" | "<=" | ">" | "<" | "==" | "!=") sum )?
sum        := product ( ("+" | "-") product )*
product    := unary ( ("*" | "/") unary )*
unary      := "-" unary | primary
primary    := NUMBER | STRING | TRUE | FALSE | NAME "(" args? ")" | NAME | "(" expression ")"
```

### Commands

| Command | Meaning | Example → result |
|---|---|---|
| `AVERAGE(n, …)` | mean | `AVERAGE(80,70,90)` → `80` |
| `SUM`, `MAX`, `MIN` | total, largest, smallest | `MAX(85, 42, 91)` → `91` |
| `ROUND(n, [places])` | round half away from zero, 0–4 places | `ROUND(64.4286, 2)` → `64.43` |
| `PASS(mark)` | mark ≥ 50 | `PASS(65)` → `True` |
| `GRADE(mark)` | Excellent / Pass / Fail | `GRADE(91)` → `Excellent` |
| `WEIGHTED(cw, mid, final)` | 40/20/40 course total | `WEIGHTED(80, 70, 60)` → `70` |
| `ELIGIBLE(mark, attendanceMet)` | mark ≥ 40 and attendance met | `ELIGIBLE(45,TRUE)` → `True` |
| `ATTENDANCE(attended, total)` | attendance % | `ATTENDANCE(27, 30)` → `90` |
| `TOTAL("id")`, `STATUS("id")` | data of a saved student | `STATUS("STU1003")` → `Resit` |
| `CLASSAVG()` | average total of all students | `CLASSAVG()` → `62.78` |
| `HELP()` | list commands | |

Also: arithmetic with precedence and brackets, comparisons, `AND`/`OR`/`NOT` (short-circuit), text in quotes,
and variables (`LET cw = 72`). Invalid input such as `UNKNOWN(5)` returns
`Error: Unknown command "UNKNOWN". Type HELP() to see the supported commands.` and the page marks the
position with a caret (`^`).

## 5. Run it

No build step and no dependencies. Because the pages use ES modules, serve the folder over HTTP:

```bash
python3 -m http.server 8000      # then open http://localhost:8000
# or
npx serve .
```

### Tests

Node.js 20 or newer:

```bash
npm test
```

35 automated tests cover the interpreter, statistics, models/repository and the rule engine.
Manual and automated results are in [`docs/TESTING.md`](docs/TESTING.md).

## 6. Repository layout

```
├── index.html, students.html, records.html, analyzer.html, interpreter.html, 404.html
├── css/style.css
├── js/
│   ├── config.js        grading policy constants
│   ├── validation.js    imperative validation
│   ├── stats.js         functional statistics
│   ├── models.js        OOP Student and StudentRepository
│   ├── errors.js        error class hierarchy
│   ├── rules.js         logic / rule engine
│   ├── seed.js          sample data (fictional)
│   ├── interpreter/     lexer, parser, builtins, interpreter
│   └── pages/           one script per page
├── tests/               node:test suites
├── docs/
│   ├── prompts.md       AI prompts, improved prompt, AI-code problem and fix
│   └── TESTING.md       test table and results
├── screenshots/
└── report/              five-page report (PDF)
```

## 7. Use of AI

We used **Claude** (Anthropic) as a coding assistant. The prompts we used, one prompt we improved, and the
problems we found in AI-generated code and how we fixed them are documented in
[`docs/prompts.md`](docs/prompts.md). Every part of the code was reviewed, tested and can be explained by the team.

## References

Anthropic. (2026). *Claude* [Large language model]. https://claude.ai

Mozilla. (n.d.). *JavaScript modules*. MDN Web Docs. https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules

Node.js. (n.d.). *Test runner*. https://nodejs.org/api/test.html

Sebesta, R. W. (2016). *Concepts of programming languages* (11th ed.). Pearson.
