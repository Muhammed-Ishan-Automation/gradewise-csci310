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

| Zone | Spaces | Rate per hour | Peak rate | Time limit | Who may park |
|---|---|---|---|---|---|
| A · Short stay | 40 | AED 5 | AED 6 | 4 h | any vehicle |
| B · Long stay | 60 | AED 3 | AED 4 | 12 h | any vehicle |
| EV · EV charging | 8 | AED 6 | AED 6 | 3 h | electric vehicles only |
| VIP · Reserved | 6 | AED 10 | AED 10 | 12 h | permit holders only |

- Paid hours are 08:00 to 22:00, as on Dubai's public parking. Time before 08:00 or after 22:00 is free and does
  not count toward a zone's time limit.
- Parking is free all day on **Sundays and public holidays** (in `PUBLIC_HOLIDAYS`: Eid Al Etihad, 2 to 4 December
  2026, and New Year's Day, 1 January 2027). On a free day there is no fee and no overstay fine; a wrong-zone fine
  still applies.
- **Peak hours** are 08:00 to 10:00 and 16:00 to 20:00. Each started hour is charged at the rate in force when
  that hour starts.
- The first 15 minutes are free; after that every started hour (inside paid hours) is charged.
- Vehicle factor: Car 1, Electric 1, SUV 1.25, Motorbike 0.5. Fees for one stay are capped at AED 60.
- Campus permit holders pay no fee and are not fined for an overstay. The campus permit is a student semester
  permit (AED 700 for 15 weeks, the price of Parkin's 3-month plots subscription) or a staff permit.
  ParkScript's `PERMIT` command shows whether the semester permit pays off for a student's timetable.
- Fines follow the RTA's amounts: AED 100 for staying past the time limit, AED 1,000 for a reserved or EV space
  used without the right permit or vehicle.
- Plates follow UAE codes: 1–2 letters (Dubai, for example `D 48213` or `AA 123`) or a 1–2 digit code (Abu Dhabi
  and Sharjah, for example `1 23456`), then up to 5 digits.
- A vehicle still parked more than 2 hours past its limit (or past its limit in the wrong zone) can be towed.
- Stays start and end on the same day, and the whole car park is shown for one **demo day** (default Thursday
  24 December 2026). Vehicles still parked are priced up to the **demo clock** (default 18:00). Both can be
  changed on the Dashboard; the date accepts `2026-12-24` or `24/12/2026`. This keeps the sample data and the demo the same at any time of day.
  The clock cannot be set earlier than a vehicle that is still parked came in, and a vehicle that is still
  parked cannot be checked in after the clock.

### How this matches Dubai's parking rules

| Dubai rule (source) | ParkWise |
|---|---|
| Paid parking 8 AM to 10 PM; free outside these hours, on Sundays and on public holidays ([Khaleej Times](https://www.khaleejtimes.com/uae/transport/dubai-free-parking-shifted-to-sundays-instead-of-fridays-what-you-need-to-know)) | Paid hours 08:00 to 22:00; free all day on Sundays and on the listed public holidays. |
| Free public parking for the Eid Al Etihad holiday, Wednesday 2 to Friday 4 December 2026 ([Khaleej Times](https://www.khaleejtimes.com/uae/dubai-announces-free-public-parking-eid-al-etihad-holidays-2026)); New Year's Day holiday on Friday 1 January 2027 ([The National](https://www.thenationalnews.com/news/uae/2026/12/13/new-years-day-holiday-confirmed-for-uae-public-and-private-sector/)) | These four dates are in `PUBLIC_HOLIDAYS` in `js/config.js`. |
| Roadside parking at most 4 hours, parking lots 24 hours (same source) | Zone A (short stay) 4 hours, zone B (long stay) 12 hours. |
| Hourly tariffs about AED 2 to 6, with a day rate of AED 20 to 40 in some zones ([The National](https://www.thenationalnews.com/news/uae/2025/04/04/dubai-variable-parking/)) | AED 3 to 10 an hour, at most AED 60 in fees a day. |
| Variable tariff since 4 April 2025: peak hours 8–10 AM and 4–8 PM, not on Sundays and public holidays; AED 6 an hour for premium spaces and AED 4 for standard ones at peak ([Dubai Media Office](https://www.mediaoffice.ae/en/news/2025/march/26-03/variable-parking-tariff-policy-to-take-effect-on-4-april-2025), [The National](https://www.thenationalnews.com/news/uae/2025/04/04/dubai-variable-parking/)) | Peak 08:00–10:00 and 16:00–20:00: zone A AED 6 (premium), zone B AED 4 (standard); EV and VIP keep one rate. |
| Fines: AED 100 for exceeding the time, AED 150 for not paying, AED 1,000 for a reserved space without a permit ([RTA fines](https://rta.ae/wps/portal/rta/ae/home/about-rta/fines)); AED 1,000 for misusing an EV space ([Gulf News, quoting the RTA](https://gulfnews.com/news/uae/transport/dh1-000-fine-for-drivers-doing-this-in-dubai-1.2184411)) | AED 100 overstay, AED 1,000 wrong zone (EV or reserved). |
| Parkin subscriptions: plots only AED 700 for 3 months ([Khaleej Times](https://www.khaleejtimes.com/uae/dubai-variable-parking-fees-subscriptions-tariffs-zones)) | Student semester permit AED 700. |
| Dubai plates: a letter code (one letter or a double letter such as AA) and up to 5 digits ([Wikipedia](https://en.wikipedia.org/wiki/Vehicle_registration_plates_of_the_United_Arab_Emirates)) | Plate check: 1–2 letters or a 1–2 digit code, then up to 5 digits. |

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
| `PAIDTIME(entry, exit)` | minutes inside paid hours (08:00–22:00) | `PAIDTIME(07:30, 16:45)` → 525 |
| `HOURS(minutes)` | hours charged | `HOURS(95)` → 2 |
| `FREE(minutes)` | inside the 15-minute grace period? | `FREE(12)` → True |
| `RATE(zone)` | hourly rate | `RATE("EV")` → 6 |
| `FEE(zone, minutes, [vehicle], [entry])` | parking fee; with an entry time, peak hours cost the peak rate | `FEE("A", 95)` → 10, `FEE("A", 95, "SUV")` → 12.5, `FEE("A", 95, "Car", 08:30)` → 12 |
| `PEAK(time)` | is this a peak hour? | `PEAK(09:00)` → True |
| `DAY([date])` | is the day paid or free? (no date: the demo day) | `DAY("2027-01-01")` → Friday: free all day (New Year's Day) |
| `OVERSTAY(zone, minutes)` | minutes past the limit | `OVERSTAY("A", 300)` → 60 |
| `FINE(zone, minutes, [vehicle], [permit])` | fines from the rule engine | `FINE("EV", 200, "Car")` → 1100 |
| `ALLOWED(zone, vehicle, [permit])` | may this vehicle use the zone? | `ALLOWED("VIP", "Car", TRUE)` → True |
| `PERMIT(hours a day, days a week, [zone])` | AED a student saves with the semester permit | `PERMIT(6, 4, "B")` → 380 |
| `SPACES(zone)` | free spaces now | `SPACES("EV")` → 7 |
| `DUE("ticket")` | owed by a saved ticket | `DUE("PK1006")` → 1012 |
| `STATUS("ticket")` | rule-engine decision | `STATUS("PK1003")` → Tow risk |
| `REVENUE()` | money taken from vehicles that left | `REVENUE()` → 1371.5 |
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

### Publishing a change

Every page and every `import` asks for its file with the same version, such as `js/config.js?v=5`, so a phone
never mixes an old cached file with a new one (bug B13). When you change any file, raise the number everywhere
(for example `?v=5` to `?v=6`) in one commit; a test fails if two versions are in use. Wait about two minutes for
GitHub Pages to publish before opening the site.

### Tests

Node.js 20 or newer, inside `parking/`:

```bash
npm test
```

60 automated tests cover pricing, the rule engine, the models and validation, the interpreter, the 11 bugs
fixed after our engineering review, the phone and Dubai-rules fixes (B12 to B17), clearer parse errors (B18), and free days and peak prices
(`tests/dubai.test.js`). Results and the bug list are in [`docs/TESTING.md`](docs/TESTING.md).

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
