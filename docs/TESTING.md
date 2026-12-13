# Testing results

Two kinds of testing:

1. **Automated tests** – `npm test` runs 35 tests with Node's built-in test runner (`node:test`).
2. **Feature tests** – each page was driven with the inputs below and the actual output was recorded.
   Page tests were run by loading every page and its real scripts in a simulated browser (jsdom) and filling
   in the forms; interpreter tests were run through the same `Interpreter.run()` the page uses.

All actual results below were copied from the test runs on 12 December 2026.

## 1. Automated tests

```
$ npm test
ok 1 - the four examples from the project brief
ok 2 - lexer produces the expected tokens
ok 3 - lexer rejects bad characters, numbers and strings
ok 4 - parser respects operator precedence and brackets
ok 5 - commands are case-insensitive and can be nested
ok 6 - grading commands follow the course policy
ok 7 - comparisons and logic operators
ok 8 - LET binds variables in the environment
ok 9 - commands that read saved student data
ok 10 - invalid expressions give clear error messages and positions
ok 11 - regression: bugs found during exploratory testing
ok 12 - run() never throws, even for strange input
ok 13 - formatValue shows booleans as True/False and rounds to 2 places
ok 14 - isValidMark matches the brief's valid_mark rule
ok 15 - validation lists every problem with its field
ok 16 - Student normalises input and computes its results
ok 17 - repository add, get, update, remove
ok 18 - data is saved to storage and read back by a new repository
ok 19 - all() returns a copy that cannot change the repository
ok 20 - replaceAll is all-or-nothing
ok 21 - damaged or invalid saved data is handled
ok 22 - a storage failure becomes a friendly StorageError
ok 23 - the rule set is well formed
ok 24 - one expected decision for each sample student
ok 25 - forward chaining derives facts from other derived facts
ok 26 - two rules with the same conclusion act as OR
ok 27 - boundary values of the policy
ok 28 - every decision lists its reasons
ok 29 - basic helpers
ok 30 - weighted total and grade bands
ok 31 - final exam mark needed for a target
ok 32 - class summary of the sample data
ok 33 - grade distribution counts every student once
ok 34 - search, filter and sort pipeline
ok 35 - pipeline functions never change their input
# tests 35
# pass 35
# fail 0
```

## 2. Interpreter (Task 5)

| Feature | Test input | Expected | Actual |
|---|---|---|---|
| Average (brief) | `AVERAGE(80,70,90)` | 80 | 80 |
| Pass check (brief) | `PASS(65)` | True | True |
| Eligibility (brief) | `ELIGIBLE(45,TRUE)` | True | True |
| Unknown command (brief) | `UNKNOWN(5)` | Error | Error: Unknown command "UNKNOWN". Type HELP() to see the supported commands. |
| Assignment marks | `AVERAGE(85,42,73,91,55,38,67)` | 64.43 (same as our assignment) | 64.43 |
| Nested commands | `GRADE(WEIGHTED(80, 70, 60))` | Pass | Pass |
| Precedence | `2 + 3 * 4` | 14 | 14 |
| Brackets | `(2 + 3) * 4` | 20 | 20 |
| Variables | `LET cw = 72` | 72 | 72 |
| Variables + logic | `WEIGHTED(cw, 65, 58) >= 50 AND ATTENDANCE(24, 30) >= 75` | True | True |
| Saved data | `TOTAL("STU1001")` | 90.4 | 90.4 |
| Rule engine | `STATUS("STU1003")` | Resit | Resit |
| Class data | `CLASSAVG()` | 62.78 | 62.78 |
| Rounding | `ROUND(-2.5)` | -3 | -3 |
| Missing argument | `AVERAGE(80,` | Error | Error: The expression ended too early. Something is missing at the end. |
| Out of range | `PASS(120)` | Error | Error: PASS: argument 1 must be a mark from 0 to 100, but got 120. |
| Division by zero | `10 / 0` | Error | Error: Division by zero is not allowed. |
| No arguments | `AVERAGE()` | Error | Error: AVERAGE expects at least 1 argument but got 0. Usage: AVERAGE(n1, n2, ...) |
| Too many arguments | `PASS(65, 70)` | Error | Error: PASS expects 1 argument but got 2. Usage: PASS(mark) |
| ID without quotes | `TOTAL(STU1001)` | Error with hint | Error: Unknown name "STU1001". Define it first with LET STU1001 = ... If this is a student ID, put it in double quotes: "STU1001". |
| Unknown student | `TOTAL("XYZ999")` | Error | Error: TOTAL: No student with ID XYZ999 was found. |
| Chained comparison | `50 >= 40 >= 30` | Error | Error: Comparisons cannot be chained. Use AND, for example x >= 50 AND x < 85. |
| Unclosed text | `"abc` | Error | Error: Text started with " but was never closed. |
| Impossible attendance | `ATTENDANCE(31, 30)` | Error | Error: ATTENDANCE: attended must be between 0 and the total number of classes. |
| Huge number | 1 followed by 400 zeros | Error | Error: "100000000000..." is too large a number. |
| Huge result | 1e200 × 1e200 written out | Error | Error: The result is too large to calculate. |
| Error position | `AVERAGE(80, 70) + UNKNOWN(5)` | caret under UNKNOWN (position 18) | position 18 |

## 3. Pages (Task 2)

| Feature | Test input | Expected | Actual |
|---|---|---|---|
| Dashboard statistics | open Dashboard with the sample data | 8 students, average 62.78, pass rate 62.5% | 8 students, average 62.78, pass rate 62.5% (5 of 8), highest 90.4, lowest 34, at risk 4, attendance 80.5% |
| Grade distribution | open Dashboard | Excellent 2, Pass 3, Fail 3 | Excellent 2, Pass 3, Fail 3 |
| At-risk list | open Dashboard | the 4 students below 50 or with attendance under 75% | Priya Nair (Resit), Daniel Costa (Fail), Lucas Meyer (Passed, attendance low), Mei Chen (Fail) |
| Form validation | ID `12`, name `X`, coursework `150`, rest empty | one message per wrong field, nothing saved | "Please fix 7 problems before saving." with 7 field messages |
| Live preview | coursework 80, midterm 70, final 60 | Course total 70 (Pass) | Course total: 70 (Pass) |
| Add student | STU2001 Sara Ahmed, Engineering, 80/70/60, 88% | saved, 9 records | "Added Sara Ahmed (STU2001) with a total of 70 (Pass)." 9 records stored |
| Duplicate ID | add STU2001 again | error on the ID field | "A student with ID STU2001 already exists. Use Edit to change their record." |
| Edit student | `students.html?id=STU1003`, final 42 → 95 | ID read-only, new total 69.6 | ID read-only; "Saved changes for Priya Nair. New total: 69.6 (Pass)." |
| Edit unknown ID | `students.html?id=NOPE9999` | clear message | "No student with ID NOPE9999 was found. You can add them as a new student instead." |
| Search | type `aisha` | 1 result | Showing 1 of 8 students (Aisha Rahman) |
| Filter | grade = Fail | 3 results | Showing 3 of 8 students |
| Sort | Total (high to low) | Aisha Rahman first | Aisha Rahman (90.4) first |
| No match | type `zzz` | helpful message | "No students match these filters. Try a different search or choose "All"." |
| Delete | Delete STU1004, confirm | record removed | "Deleted Daniel Costa (STU1004)." Showing 7 of 7 |
| Export | Export JSON | file downloaded | "Exported 7 students to a JSON file." |
| Analyzer decision | `analyzer.html?id=STU1003` | Resit, refer to advisor | Total 48.4, decision Resit, "…Book a resit exam. Refer to an academic advisor." with the facts listed |
| What-if | Priya: coursework 55, midterm 48 | 46 needed to pass | Pass: 46 or more; Excellent: not reachable |
| What-if | coursework 40, midterm 40 | 65 needed to pass | Pass: 65 or more in the final |
| What-if error | coursework empty | error message | "Enter coursework and midterm marks between 0 and 100." |
| Analyzer unknown ID | `analyzer.html?id=NOPE9999` | message, first student shown | "No student with ID NOPE9999 was found, so the first student is shown instead." |
| Interpreter page | run the brief's 4 examples, then `AVERAGE(80,` | results, errors with caret | 80, True, True, error with ^ under UNKNOWN; "ended too early" with ^ at the end |
| Processing panels | after `AVERAGE(80,` | tokens shown, no tree | tokens IDENT, LPAREN, NUMBER 80, COMMA, EOF; "no tree: the input could not be parsed" |
| Saved after reload | add a student, open another page | record still there | record read back from localStorage (automated test 18) |

No page logged a script error in any of these runs.

## 4. Bugs found and fixed

See `docs/prompts.md`, section 3c: very large numbers shown as `Infinity`, a misleading hint for a student ID
without quotes, `ROUND(-2.5)` returning -2, and "1 arguments" in an error message. Each has a regression test.
