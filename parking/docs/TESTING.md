# Testing results – ParkWise

Two kinds of testing:

1. **Automated tests** – `npm test` runs 32 tests with Node's built-in test runner (`node:test`).
2. **Feature tests** – the interpreter was run with the inputs below through the same `Interpreter.run()` the
   page uses, with the sample tickets at the demo clock 18:00. The pages were checked on the live site
   (section 3).

All results below were copied from the test runs on 13 December 2026.

## 1. Automated tests

```
$ npm test
ok 1 - the lexer reads times as minutes since midnight
ok 2 - the parser builds a tree with the right precedence
ok 3 - parking commands give the documented results
ok 4 - commands that read the car park data
ok 5 - variables, logic and comparisons of times
ok 6 - invalid input gives a clear error and a position
ok 7 - user input is never run as JavaScript
ok 8 - parseTime and formatTime
ok 9 - validation lists every problem at once
ok 10 - exit must be after entry
ok 11 - a Ticket tidies its data and is frozen
ok 12 - repository gives out ticket numbers and saves to storage
ok 13 - one vehicle cannot be parked twice, and duplicate numbers are refused
ok 14 - a full zone refuses new vehicles
ok 15 - check-out sets the exit time once
ok 16 - import checks every record first, so a bad file changes nothing
ok 17 - damaged storage and invalid saved records
ok 18 - the demo clock keeps a valid time
ok 19 - the first 15 minutes are free, then every started hour counts
ok 20 - fee uses zone rate, vehicle factor, permit and the daily cap
ok 21 - minutes over the limit and fines from facts
ok 22 - occupancy counts only vehicles still parked
ok 23 - summary of the sample data at 18:00
ok 24 - filterAndSort filters by every criterion and does not change its input
ok 25 - pipe, allOf and round2 helpers
ok 26 - a normal stay gets the standard fee and no special facts
ok 27 - grace period and permit both lead to free parking (two rules, one conclusion = OR)
ok 28 - wrong zone: EV zone needs an electric vehicle, VIP needs a permit
ok 29 - a permit holder is not fined for an overstay
ok 30 - tow risk needs a vehicle still parked far past its limit
ok 31 - every derived fact has a proof line
ok 32 - negation is only allowed on base facts
# tests 32
# pass 32
# fail 0
```

| File | What it covers |
|---|---|
| `tests/pricing.test.js` | grace period, started hours, zone rate × vehicle factor, permit, AED 60 cap, overstay minutes, fines, occupancy, summary of the sample data, search/filter/sort, helpers |
| `tests/rules.test.js` | free parking (two rules = OR), wrong zone, permits, tow risk, a proof for every fact, negation only on base facts |
| `tests/models.test.js` | time parsing, validation of every field, frozen tickets, ticket numbers, double parking (including the plate-spacing bug), full zone, check-out, all-or-nothing import, damaged storage, demo clock |
| `tests/interpreter.test.js` | time tokens, precedence, every parking command, saved-data commands, variables and logic, error messages with positions, no `eval` |

## 2. Interpreter: valid and invalid input

| Input | Expected | Actual |
|---|---|---|
| `DURATION(08:30, 11:05)` | 155 | 155 |
| `HOURS(95)` | 2 (15 free, then 2 started hours) | 2 |
| `FREE(12)` | True | True |
| `FEE("A", 95)` | 2 h × AED 5 = 10 | 10 |
| `FEE("A", 95, "SUV")` | 10 × 1.25 = 12.5 | 12.5 |
| `FEE("a", 95, "motorbike")` | names are case-insensitive: 10 × 0.5 = 5 | 5 |
| `FEE("B", 600)` | 10 h × AED 3 = 30 | 30 |
| `FINE("EV", 200, "Car")` | wrong zone 150 + overstay 100 = 250 | 250 |
| `FINE("VIP", 60, "Car", TRUE)` | permit holder in VIP, no fine: 0 | 0 |
| `ALLOWED("EV", "Car")` | False | False |
| `SPACES("EV")` | 8 spaces, 1 used: 7 | 7 |
| `DUE("PK1006")` | 162 | 162 |
| `STATUS("PK1003")` | Tow risk | Tow risk |
| `REVENUE()` | 520.5 | 520.5 |
| `TIME(CLOCK() - 90)` | 16:30 | 16:30 |
| `LET stay = DURATION(09:15, 13:40)` then `stay` | 265 | 265, 265 |
| `11:30 > 09:00 AND FREE(10)` | True | True |
| `FEE(A, 90)` | error at position 4 | `Unknown name "A". Define it first with LET A = ... Zones are text, so put it in double quotes: "A".` |
| `FEE("Z", 90)` | error | `FEE: "Z" is not a zone. Zones are "A", "B", "EV", "VIP".` |
| `DURATION(11:00, 08:30)` | error | `DURATION: the exit time is before the entry time.` |
| `25:00` | error | `"25:00" is not a real time of day (00:00 to 23:59).` |
| `FINE("A",` | error at position 9 | `The expression ended too early. Something is missing at the end.` |
| `PARK(5)` | error | `Unknown command "PARK". Type HELP() to see the supported commands.` |
| `FEE("A")` | error | `FEE expects 2 to 3 arguments but got 1. Usage: FEE(zone, minutes, [vehicle])` |
| `FEE` | error | `FEE is a command, so it needs brackets, for example FEE("A", 95, "SUV").` |
| `STATUS("PK9999")` | error | `STATUS: No ticket with number PK9999 was found.` |
| (empty) | error | `Please type an expression, for example FEE("A", 90).` |

## 3. Pages on the live site

Checked on https://muhammed-ishan-automation.github.io/gradewise-csci310/parking/ in a desktop browser
(1440 × 860) on 13 December 2026, with the sample data and the demo clock at 18:00.

| # | Page | Steps | Expected | Actual |
|---|---|---|---|---|
| P1 | Dashboard | Open the page | 4 parked, AED 520.5 taken, AED 350 fines, AED 332.5 owed, EV 1/8 | As expected |
| P2 | Dashboard | Look at "Parked and needing attention" | F 30551 (Tow risk) and B 21468 (Fined) | As expected |
| P3 | Check In | Plate `12345`, no vehicle, zone EV, in 09:00, out 08:00, press Check in | "Please fix 3 problems", one message under each wrong field | As expected (`screenshots/checkin-errors.png`) |
| P4 | Check In | Plate `k 7720`, Car, EV, in 16:10, exit empty | Live price: 1 h 50 min, fee AED 12 + fines AED 150 = AED 162, Fined | As expected |
| P5 | Check In | Press Check in for P4 | Saved as PK1013 with plate `K 7720`; next number PK1014 | Saved; the success message was hidden by the form reset. **Fixed** (see below) |
| P6 | Tickets | Press Check out on PK1013 | Exit set to 18:00, "Amount paid: AED 162 (Fined)" | As expected |
| P7 | Tickets | State "Still parked", sort "Amount (high to low)" | 4 of 13 tickets: PK1006, PK1003, PK1009, PK1011 | As expected |
| P8 | Analyzer | Open `analyzer.html?id=PK1003` | Tow risk, AED 45 + AED 100 = AED 145, six facts with their rules | As expected |
| P9 | Interpreter | Run `LET stay = DURATION(09:00, 13:45)` then `FEE("B", stay, "SUV") + FINE("B", stay)` | 285, then 18.75; variable `stay = 285` shown | As expected |
| P10 | Interpreter | Run `FEE(A, 90)` | Error with a caret under `A` and the hint about quotes | As expected |

### Problems found on the live site, and fixes

| Problem | Fix |
|---|---|
| After a successful check-in, the "Checked in …" message disappeared at once, because clearing the form also cleared the message. | The page now keeps the message when it clears the form itself after a save. |
| An error message stayed under a field after the user corrected it, until the next save. | Changing a field now removes its own error message. |
| Long plates wrapped onto two lines in the attention list; "1 tickets" in a chart label; the filters used two rows; the command reference table ran off the card. | Layout and wording fixes in `css/style.css` and `js/pages/dashboard.js`. |
