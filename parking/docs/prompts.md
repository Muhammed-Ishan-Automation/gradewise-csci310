# AI-assisted development (Task 3) – ParkWise

AI tool: **Claude** (Anthropic), used as a coding assistant. Every generated file was read by the team, run, and
checked with the automated suite in `tests/` and the checks in `TESTING.md`.

## 3a. Five prompts we used

**Prompt 1 – idea and requirements**

> We are a group of three in CSCI 310. Propose a smart parking web app for one car park attendant. It needs at
> least four pages with forms, saved data, search or filter, calculations and decisions, navigation and clear
> error messages, at least two programming paradigms in real code, and a mini-interpreter with its own small
> language. Give the problem, the users, the objectives, functional requirements and a parking policy with zones,
> rates, a grace period, a daily cap, permits and fines. Use fictional data only.

*Used for:* the ParkWise idea, the policy table and requirements FR1–FR11 in the README.

**Prompt 2 – models, validation and errors (OOP + imperative)**

> Write JavaScript ES modules for a `Ticket` class (id PK0000, plate, vehicle, zone, entry, optional exit,
> permit) that validates its input, tidies the plate and times, cannot be changed after creation, and can price
> itself at a given clock time. Add a `TicketRepository` that keeps tickets in a private field, saves them to
> localStorage, gives out the next ticket number, refuses a vehicle that is already parked and a zone that is
> full, checks vehicles out, and imports a file all-or-nothing. Write validation as one imperative function that
> returns every problem with its field, and a time parser for "8:30" and "08:30". Use custom error classes.

*Used for:* `js/models.js`, `js/validation.js`, `js/errors.js`.

**Prompt 3 – prices and statistics in functional style**

> Write pure functions for the parking policy: minutes between two times, billable hours after a 15-minute grace
> period, the fee (zone rate × vehicle factor, capped at AED 60, free with a permit), minutes over the limit,
> fines from a list of facts, occupancy per zone, a summary (revenue, fines, owed now, average and longest stay),
> and one search/filter/sort function. Use map, filter and reduce with no counter loops, never change the input,
> and include `pipe` and a way to combine predicates.

*Used for:* `js/pricing.js`.

**Prompt 4 – parking rules (logic paradigm)**

> Write a small Prolog-style rule engine. Base facts come from a stay: within_grace, permit_holder,
> electric_vehicle, ev_zone, vip_zone, overstayed, long_overstay, still_parked. Rules derive free_parking,
> wrong_zone, wrong_zone_fine, overstay_fine, tow_risk and needs_attention. Use forward chaining, allow negation
> only on base facts, write OR as two rules with the same conclusion, and keep a proof of which rule produced each
> fact so the Analyzer page can explain the decision.

*Used for:* `js/rules.js` and the Analyzer page.

**Prompt 5 – the ParkScript interpreter**

> Build an interpreter for a parking mini-language called ParkScript without using eval(). Write a lexer
> (imperative, with positions) that also reads times like 08:30 as minutes since midnight and rejects 25:00, a
> recursive-descent parser that builds an AST (OR, AND, NOT, comparison, + -, * /, unary minus, calls, brackets),
> and an evaluator with `LET x = …`. Commands come from a table with typed arguments: DURATION, HOURS, FREE, RATE,
> FEE, OVERSTAY, FINE, ALLOWED, SPACES, DUE, STATUS, REVENUE, CLOCK, TIME, SUM, MAX, MIN, ROUND, HELP. Check
> argument counts and types; zone and vehicle names are case-insensitive. Every error needs a clear message and a
> position. `FEE("A", 95)` → 10, `FINE("EV", 200, "Car")` → 250, `DURATION(11:00, 08:30)` → an error.

*Used for:* `js/interpreter/` and the Interpreter page.

## 3b. One prompt we improved

**Before (first attempt):**

> Make a parking website with a fee calculator language.

Why it is weak: it gives no pages, no paradigms, no parking policy and no error behaviour. The AI has to invent
the rates and rules, so the results cannot be checked, and the quickest "fee calculator language" to generate is
a text box passed to `eval()`, which is unsafe and is not an interpreter (no tokens, no grammar, no positions).
It also says nothing about times, so `08:30` would be read as two numbers and a stray colon.

**After (improved):** Prompt 5 above. The improvement:

- names the pipeline (lexer → parser → AST → evaluator) and forbids `eval()`;
- adds a time token with its range, so times can be subtracted and invalid times are rejected;
- lists every command with typed arguments, and gives expected results, including an invalid one;
- asks for error messages with positions, so the page can point at the mistake.

Result: `FEE("A", 95)` → `10`, `FINE("EV", 200, "Car")` → `250`, and `DURATION(11:00, 08:30)` →
`DURATION: the exit time is before the entry time.`

On 15 December we changed the wrong-zone fine to the RTA amount (AED 1,000, bug B15), so the same `FINE` call now
gives `1100`.

## 3c. Problems found in AI-generated code, and how we fixed them

We did not accept the generated code as it was. Our tests and our own typing found these problems. Each one now
has a test.

| # | Problem in the generated code | How we found it | Fix |
|---|---|---|---|
| 1 | The same car could be **parked twice** if the plate was typed once as `D 48213` and once as `D48213`. The "already parked" check compared the plates as typed. | A test that checks in the same plate written two ways (`tests/models.test.js`, test 13). | `normalisePlate()` removes all spaces, then puts one space between the letters and the digits, so both spellings become `D 48213`. |
| 2 | Typing `FEE` with no brackets said *Define it first with LET FEE = …*, advice that cannot work because FEE is a command. | Typed the command the way a user would. | A command name without brackets now says `FEE is a command, so it needs brackets, for example FEE("A", 95, "SUV").` |
| 3 | `FEE(A, 90)` (zone without quotes) only said *Unknown name "A"*. | Read every error message in the test table. | A name that is a zone now adds `Zones are text, so put it in double quotes: "A".` (the same for ticket numbers). |

Code before and after for problem 1 (`js/validation.js`):

```js
// before: only trims and upper-cases, so "D48213" and "D 48213" stay different
export function normalisePlate(plate) {
  return String(plate ?? '').trim().toUpperCase();
}

// after: one spelling for every plate
export function normalisePlate(plate) {
  const compact = String(plate ?? '').toUpperCase().replace(/\s+/g, '');
  const match = /^([A-Z]{1,3})(\d{1,5})$/.exec(compact);
  return match ? `${match[1]} ${match[2]}` : String(plate ?? '').trim().toUpperCase();
}
```

### A second review (14 December 2026)

Before the demo we asked Claude to review the whole app again as a careful engineer and look for edge cases
(prompt: *"Act as an expert computer science engineer and check ParkWise for bugs: fees, fines, EV rules,
times, duplicate plates, validation, saved data, the interpreter and every page. Reproduce each bug, fix it,
and add a test that fails on the old code."*). It found 11 more problems in the generated code, such as a
demo clock that could be set before a parked car came in (the car then showed as free), an import that
skipped the "no double parking" and "zone full" rules, and saves that changed the screen even when the
browser refused to store them. We checked each one ourselves on the old code before accepting the fix. The
full list, with examples and fixes, is in `TESTING.md`, section 4.

**Lesson:** the generated code worked for the examples in the prompt. The problems were in what the prompt did not
say: how people type plates and command names. Writing tests for those cases ourselves was necessary.

## 3d. Review prompts on finished modules (15 December 2026)

Before the demo we gave Claude Code three review prompts, each with one finished file attached. Screenshots of
each prompt and the start of its answer are in `screenshots/` and in the report (Figures 3 to 5).

**Prompt A (parser.js):** *"Here is the parser of our ParkScript mini-language. Explain in plain words how
recursive descent gives \* higher precedence than +, and trace how FEE("A", stay, "SUV") + FINE("A", stay) becomes
a syntax tree. Point out any input that would still cause a confusing error message."*
Screenshot: `screenshots/ai-prompt-a-parser.png`.

**Prompt B (pricing.js):** *"Here is our pricing module. Check that every function is pure and never changes its
input. Explain how paidMinutesBetween keeps only the time between 08:00 and 22:00, how filterAndSort combines
allOf, matchesQuery, inZone and byKey, and suggest one more test case for parkingFee."*
Screenshot: `screenshots/ai-prompt-b-pricing.png`.

**Prompt C (rules.js):** *"Here is our rule engine. Explain how forward chaining reaches tow_risk for a car in zone
A that entered at 09:00 and is still parked at 18:00, and how a car parked only at night ends up Free. Why do we
allow negation only on base facts? Compare it with the same rules written in Prolog."*
Screenshot: `screenshots/ai-prompt-c-rules.png`.

The answers explained the code back to us. Prompt B confirmed that every pricing function is pure. Prompt C
changed no code. Prompt A's session also made parse errors name the real mistake (bug B18, with a 60th test),
which we reviewed and merged into `main` on 16 December.
