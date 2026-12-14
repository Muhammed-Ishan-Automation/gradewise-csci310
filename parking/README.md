# ParkWise – Smart Parking System

CSCI 310 Principles of Programming Languages · Group Project · Fall 2026

| Member | ID | Role |
|---|---|---|
| Muhammed Ishan (team leader) | AUD30330 | Requirements and design, ParkScript interpreter, deployment and GitHub |
| Mohammed Mutaz | AUD30274 | Functional pricing module, Dashboard and Tickets pages, automated tests |
| Neerav | AUD30772 | OOP models and repository, Check In form and validation, rule engine and Analyzer |

The split of work above is a proposal for the team to confirm.

**Live app:** https://muhammed-ishan-automation.github.io/gradewise-csci310/parking/
**Repository:** https://github.com/Muhammed-Ishan-Automation/gradewise-csci310 (folder `parking/`)

---

## 1. Problem and users

A car park attendant has to know at a glance how many spaces are free in each zone, how much each driver owes,
and which vehicles break the rules: cars left in the EV charging bays, cars without a permit in reserved bays, and
vehicles left long past the time limit. Doing this by hand is slow and mistakes cost money.

ParkWise is a small web application for a **car park attendant or supervisor** who runs one car park with four
zones. It records vehicles as they arrive and leave, prices every stay, applies the parking rules with a rule
engine, explains each decision, and includes **ParkScript**, a mini-language with its own interpreter for quick
fee and fine calculations.

### Objectives

1. Check vehicles in and out, edit and remove tickets, with clear validation messages.
2. Price every stay correctly: grace period, hourly rate per zone, vehicle factor, daily cap and permits.
3. Decide fines and tow risk with explainable rules (wrong zone, overstay).
4. Show free spaces, money taken and vehicles that need attention.
5. Provide a documented mini-language that handles valid and invalid input safely.

### Functional requirements

| # | Requirement | Page |
|---|---|---|
| FR1 | Check a vehicle in: plate, vehicle type, zone, entry time, optional exit time, permit | Check In |
| FR2 | Edit a ticket; the ticket number cannot change | Check In |
| FR3 | Refuse a vehicle that is already parked, and a zone that is full | Check In |
| FR4 | Save tickets in the browser so they stay after a refresh | all |
| FR5 | Search by plate or ticket; filter by zone, state and status; sort | Tickets |
| FR6 | Check a vehicle out at the demo clock time; delete; export and import JSON | Tickets |
| FR7 | Price each stay and add fines from the rule engine | all |
| FR8 | Show spaces per zone, money taken, owed now, average stay, vehicles needing attention | Dashboard |
| FR9 | Set the demo clock that prices vehicles still parked | Dashboard |
| FR10 | Explain a ticket's decision with the facts and rules behind it; what-if price check | Analyzer |
| FR11 | Evaluate ParkScript expressions and show tokens, syntax tree, variables and errors | Interpreter |

### Parking policy (in `js/config.js`)

| Zone | Spaces | Rate per hour | Time limit | Who may park |
|---|---|---|---|---|
| A · Short stay | 40 | AED 5 | 4 h | any vehicle |
| B · Long stay | 60 | AED 3 | 12 h | any vehicle |
| EV · EV charging | 8 | AED 6 | 3 h | electric vehicles only |
| VIP · Reserved | 6 | AED 10 | 12 h | permit holders only |

- The first 15 minutes are free; after that every started hour is charged.
- Vehicle factor: Car 1, Electric 1, SUV 1.25, Motorbike 0.5. Fees for one stay are capped at AED 60.
- Permit holders pay no fee and are not fined for an overstay.
- Fines: AED 100 for staying past the time limit, AED 150 for the wrong zone.
- A vehicle still parked more than 2 hours past its limit (or past its limit in the wrong zone) can be towed.
- Stays start and end on the same day. Vehicles still parked are priced up to the **demo clock** (default 18:00),
  which can be changed on the Dashboard. This keeps the sample data and the demo the same at any time of day.
  The clock cannot be set earlier than a vehicle that is still parked came in, and a vehicle that is still
  parked cannot be checked in after the clock.

## 2. Pages

| Page | File | What it does |
|---|---|---|
| Dashboard | `index.html` | Five summary cards, spaces per zone, tickets by status, vehicles needing attention, demo clock, price table |
| Check In | `checkin.html` | Form with validation and a live price preview; `checkin.html?id=PK1003` edits a ticket |
| Tickets | `tickets.html` | Search, filters, sort, Check out, Edit, Why?, Delete, Export/Import JSON, Reset sample data |
| Analyzer | `analyzer.html` | Price breakdown, decision and every fact with its rule; what-if price calculator |
| Interpreter | `interpreter.html` | ParkScript console with examples, tokens, syntax tree, variables and a command reference |

## 3. Programming paradigms

| Paradigm | Where | Why it fits |
|---|---|---|
| Imperative | `js/validation.js` (`parseTime`, `validateTicket`), `js/interpreter/lexer.js` | Checks and character scanning are clearest as ordered steps that change local state |
| Functional | `js/pricing.js` | Fees, fines, statistics and filters are pure functions built with `map`, `filter`, `reduce`, `pipe` and `allOf`, easy to test |
| Object-oriented | `js/models.js` (`Ticket`, `TicketRepository`, `Clock`), `js/errors.js`, parser and interpreter classes | A ticket owns its behaviour; the repository hides storage and enforces "no double parking" and "zone full"; error classes give one clear message per problem |
| Logic (rule-based) | `js/rules.js` | Parking rules are written as facts and rules (like Prolog); forward chaining derives fines and tow risk and keeps a proof |

Example of the rule-based style:

```
wrong_zone      IF ev_zone AND not:electric_vehicle
wrong_zone      IF vip_zone AND not:permit_holder        (two rules, one conclusion = OR)
overstay_fine   IF overstayed AND not:permit_holder
tow_risk        IF long_overstay AND still_parked AND not:permit_holder
```

Negation is only allowed on base facts (checked by `checkRules()`), so the order in which rules fire cannot change
the result.

## 4. ParkScript mini-language

ParkScript expressions go through three steps: the **lexer** turns text into tokens, a **recursive-descent
parser** builds a syntax tree, and the **interpreter** walks the tree. User input is never passed to `eval`.
ParkScript adds a **time** token to the language: `08:30` means 510 minutes since midnight, so times can be
subtracted and compared.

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
primary    := NUMBER | TIME | STRING | "TRUE" | "FALSE"
            | NAME "(" [ expression ( "," expression )* ] ")"
            | NAME
            | "(" expression ")"
TIME       := 1–2 digits ":" 2 digits, from 00:00 to 23:59
```

### Commands

| Command | Result | Example → output |
|---|---|---|
| `DURATION(entry, exit)` | minutes between two times | `DURATION(08:30, 11:05)` → 155 |
| `HOURS(minutes)` | hours charged | `HOURS(95)` → 2 |
| `FREE(minutes)` | inside the 15-minute grace period? | `FREE(12)` → True |
| `RATE(zone)` | hourly rate | `RATE("EV")` → 6 |
| `FEE(zone, minutes, [vehicle])` | parking fee | `FEE("A", 95)` → 10, `FEE("A", 95, "SUV")` → 12.5 |
| `OVERSTAY(zone, minutes)` | minutes past the limit | `OVERSTAY("A", 300)` → 60 |
| `FINE(zone, minutes, [vehicle], [permit])` | fines from the rule engine | `FINE("EV", 200, "Car")` → 250 |
| `ALLOWED(zone, vehicle, [permit])` | may this vehicle use the zone? | `ALLOWED("VIP", "Car", TRUE)` → True |
| `SPACES(zone)` | free spaces now | `SPACES("EV")` → 7 |
| `DUE("ticket")` | owed by a saved ticket | `DUE("PK1006")` → 162 |
| `STATUS("ticket")` | rule-engine decision | `STATUS("PK1003")` → Tow risk |
| `REVENUE()` | money taken from vehicles that left | `REVENUE()` → 520.5 |
| `CLOCK()`, `TIME(minutes)` | demo clock; minutes shown as a time | `TIME(CLOCK())` → 18:00 |
| `SUM`, `MAX`, `MIN`, `ROUND`, `HELP` | general helpers | `ROUND(DURATION(08:10, 11:00) / 60, 1)` → 2.8 |

Also: numbers, `"text"`, `TRUE`/`FALSE`, `+ - * /`, comparisons, `AND`, `OR`, `NOT`, and `LET name = expression`.

Invalid input gives a message and a caret under the position, for example:

```
> FEE(A, 90)
      ^
Error: Unknown name "A". Define it first with LET A = ... Zones are text, so put it in double quotes: "A".
```

## 5. Run it

No build step and no dependencies. Serve the folder over HTTP (the pages use ES modules):

```bash
python3 -m http.server 8001      # inside parking/, then open http://localhost:8001
```

### Tests

Node.js 20 or newer, inside `parking/`:

```bash
npm test
```

46 automated tests cover pricing, the rule engine, the models and validation, the interpreter, and the 11 bugs
fixed after our engineering review. Results and the bug list are in [`docs/TESTING.md`](docs/TESTING.md).

## 6. Folder layout

```
parking/
├── index.html, checkin.html, tickets.html, analyzer.html, interpreter.html, 404.html
├── css/style.css
├── js/
│   ├── config.js        parking policy constants
│   ├── validation.js    imperative validation and time parsing
│   ├── pricing.js       functional fees, fines, statistics and filters
│   ├── models.js        OOP Ticket, TicketRepository, Clock
│   ├── errors.js        error class hierarchy
│   ├── rules.js         logic / rule engine
│   ├── seed.js          sample tickets (fictional)
│   ├── interpreter/     lexer, parser, builtins, interpreter
│   └── pages/           one script per page
├── tests/               node:test suites
├── docs/
│   ├── prompts.md       AI prompts, improved prompt, AI-code problems and fixes
│   └── TESTING.md       test table and results
├── screenshots/
└── report/              five-page report (PDF)
```

## 7. Use of AI

We used Claude (Anthropic) as a coding assistant. It wrote first versions of the modules, tests and
documentation from our prompts; we set the requirements, reviewed and ran every change, and fixed the problems our
tests found. The prompts, one improved prompt and the AI mistakes we fixed are in [`docs/prompts.md`](docs/prompts.md).

## References

- Mozilla. JavaScript modules; Window.localStorage. MDN Web Docs. https://developer.mozilla.org/
- Node.js. Test runner (`node:test`). https://nodejs.org/api/test.html
- Nystrom, R. (2021). *Crafting Interpreters*. Genever Benning. https://craftinginterpreters.com/
- Sebesta, R. W. (2016). *Concepts of Programming Languages* (11th ed.). Pearson.
