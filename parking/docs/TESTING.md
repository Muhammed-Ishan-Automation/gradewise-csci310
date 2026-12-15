# Testing results – ParkWise

Two kinds of testing:

1. **Automated tests** – `npm test` runs 60 tests with Node's built-in test runner (`node:test`). 14 of them
   were added on 14 December 2026 for the bugs in section 4, 6 more on 15 December 2026 (B13 to B17 and the
   new `PERMIT` command), 7 more the same day for free days and peak prices (section 6), and 1 for clearer parse errors (B18).
2. **Feature tests** – the interpreter was run with the inputs below through the same `Interpreter.run()` the
   page uses, with the sample tickets at the demo clock 18:00. The pages were checked on the live site
   (section 3).

Sections 1, 2 and 3 were run again on 15 December 2026, after the Dubai rules (sections 5 and 6) changed the
fines, paid hours and prices. The demo day is Thursday 24 December 2026 at 18:00, a paid day. Section 4 is from 14 and 15 December 2026.

## 1. Automated tests

```
$ npm test
ok 1 - B1: the clock cannot go back before a vehicle that is still parked came in
ok 2 - B1: a vehicle that is still parked cannot come in after the clock
ok 3 - B2: an imported file cannot park the same plate twice
ok 4 - B2: an imported file cannot put more vehicles in a zone than it has spaces
ok 5 - B2: an imported file cannot hold a parked vehicle that came in after the clock
ok 6 - B3: when saving fails, the data in memory stays as it was
ok 7 - B4: ticket numbers keep working after PK9999
ok 8 - B5: very long or very deeply nested input gives a clear error, not an internal error
ok 9 - B6: the clock always shows two-digit hours
ok 10 - B7: "capped" only when the cap actually lowered the fee
ok 11 - B8: tow-risk advice matches the rule that fired
ok 12 - B10: looking up an empty ticket number says that no number was given
ok 13 - B11: a ticket number saved twice keeps the first copy and counts the second as skipped
ok 14 - the sample data is consistent with the default clock
ok 15 - B13: every page and module asks for the same version, so phones do not mix old and new code
ok 16 - B14: only time inside paid hours (08:00 to 22:00) is charged and counted
ok 17 - B15: the wrong-zone fine is the RTA amount for a reserved or EV space (AED 1,000)
ok 18 - B16: plates follow UAE codes: 1 or 2 letters (Dubai) or a 1 or 2 digit code
ok 19 - B17: curly quotes typed on a phone work in ParkScript
ok 20 - B18: a parse error names the real mistake, not a missing bracket
ok 21 - dates: ISO from a phone date picker and day-first UAE dates, real dates only
ok 22 - free days: Sundays and the public holidays, every other day is paid
ok 23 - on a free day a stay costs nothing and is never an overstay, but a wrong-zone fine stays
ok 24 - peak hours: 08:00 to 10:00 and 16:00 to 20:00 cost the peak rate
ok 25 - the demo clock keeps a day: default Thursday 24 December, rejects a date that does not exist
ok 26 - the sample data on the demo day, on a Sunday and on New Year's Day
ok 27 - ParkScript: DAY, PEAK and FEE with an entry time
ok 28 - the lexer reads times as minutes since midnight
ok 29 - the parser builds a tree with the right precedence
ok 30 - parking commands give the documented results
ok 31 - commands that read the car park data
ok 32 - variables, logic and comparisons of times
ok 33 - invalid input gives a clear error and a position
ok 34 - user input is never run as JavaScript
ok 35 - PERMIT compares the student semester permit with paying by the hour
ok 36 - parseTime and formatTime
ok 37 - validation lists every problem at once
ok 38 - exit must be after entry
ok 39 - a Ticket tidies its data and is frozen
ok 40 - repository gives out ticket numbers and saves to storage
ok 41 - one vehicle cannot be parked twice, and duplicate numbers are refused
ok 42 - a full zone refuses new vehicles
ok 43 - check-out sets the exit time once
ok 44 - import checks every record first, so a bad file changes nothing
ok 45 - damaged storage and invalid saved records
ok 46 - the demo clock keeps a valid time
ok 47 - the first 15 minutes are free, then every started hour counts
ok 48 - fee uses zone rate, vehicle factor, permit and the daily cap
ok 49 - minutes over the limit and fines from facts
ok 50 - occupancy counts only vehicles still parked
ok 51 - summary of the sample data at 18:00
ok 52 - filterAndSort filters by every criterion and does not change its input
ok 53 - pipe, allOf and round2 helpers
ok 54 - a normal stay gets the standard fee and no special facts
ok 55 - grace period and permit both lead to free parking (two rules, one conclusion = OR)
ok 56 - wrong zone: EV zone needs an electric vehicle, VIP needs a permit
ok 57 - a permit holder is not fined for an overstay
ok 58 - tow risk needs a vehicle still parked far past its limit
ok 59 - every derived fact has a proof line
ok 60 - negation is only allowed on base facts
# tests 60
# suites 0
# pass 60
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

| File | What it covers |
|---|---|
| `tests/pricing.test.js` | grace period, started hours, paid hours, zone rate × vehicle factor, permit, AED 60 cap, overstay minutes, fines, occupancy, summary of the sample data, search/filter/sort, helpers |
| `tests/rules.test.js` | free parking (two rules = OR), wrong zone, permits, tow risk, a proof for every fact, negation only on base facts |
| `tests/models.test.js` | time parsing, validation of every field, frozen tickets, ticket numbers, double parking (including the plate-spacing bug), full zone, check-out, all-or-nothing import, damaged storage, demo clock |
| `tests/interpreter.test.js` | time tokens, precedence, every parking command (including `PERMIT`), saved-data commands, variables and logic, error messages with positions, no `eval` |
| `tests/bugfixes.test.js` | one test per bug in sections 4 and 5 (B1–B11, B13–B17), plus a check that the sample data fits the default clock |
| `tests/dubai.test.js` | dates (ISO and day-first), free Sundays and public holidays, free-day pricing and fines, peak hours, the demo day, the sample data on three days, and the `DAY`, `PEAK` and `FEE` with entry time commands |

## 2. Interpreter: valid and invalid input

| Input | Expected | Actual |
|---|---|---|
| `DURATION(08:30, 11:05)` | 155 | 155 |
| `PAIDTIME(07:30, 16:45)` | 08:00 to 16:45 = 525 | 525 |
| `PAIDTIME(22:10, 23:55)` | all outside paid hours: 0 | 0 |
| `HOURS(95)` | 2 (15 free, then 2 started hours) | 2 |
| `FREE(12)` | True | True |
| `FEE("A", 95)` | 2 h × AED 5 = 10 | 10 |
| `FEE("A", 95, "SUV")` | 10 × 1.25 = 12.5 | 12.5 |
| `FEE("a", 95, "motorbike")` | names are case-insensitive: 10 × 0.5 = 5 | 5 |
| `FEE("B", 600)` | 10 h × AED 3 = 30 | 30 |
| `FINE("EV", 200, "Car")` | wrong zone 1,000 + overstay 100 = 1100 | 1100 |
| `FINE("VIP", 60, "Car", TRUE)` | permit holder in VIP, no fine: 0 | 0 |
| `ALLOWED("EV", "Car")` | False | False |
| `SPACES("EV")` | 8 spaces, 1 used: 7 | 7 |
| `DUE("PK1006")` | fee 12 + wrong-zone fine 1,000 = 1012 | 1012 |
| `STATUS("PK1003")` | Tow risk | Tow risk |
| `REVENUE()` | 1371.5 | 1371.5 |
| `TIME(CLOCK() - 90)` | 16:30 | 16:30 |
| `DAY()` | demo day Thursday 24 December 2026 | Thursday: paid day |
| `DAY("2027-01-01")` | New Year's Day holiday | Friday: free all day (New Year's Day) |
| `DAY("02/12/2026")` | day-first UAE date, Eid Al Etihad | Wednesday: free all day (Eid Al Etihad) |
| `DAY("2026-12-26")` | Saturday is a paid day | Saturday: paid day |
| `PEAK(09:00)`, `PEAK(13:00)` | True, False | True, False |
| `FEE("A", 95, "Car", 08:30)` | 2 h starting 08:30 and 09:30, both peak: 2 × AED 6 = 12 | 12 |
| `FEE("A", 95, "Car", 11:00)` | 2 off-peak hours × AED 5 = 10 | 10 |
| `FEE("B", 600, "Car", 08:00)` | 4 peak hours × AED 4 + 6 off-peak × AED 3 = 34 | 34 |
| `PERMIT(6, 4, "B")` | 15 weeks × 4 days × AED 18 = 1,080, minus the AED 700 permit = 380 | 380 |
| `PERMIT(2, 2, "A")` | 15 × 2 × AED 10 = 300 − 700 = −400 (paying by the hour is cheaper) | -400 |
| `PERMIT(6, 4, “B”)` (curly quotes, as an iPhone types them) | 380 | 380 |
| `LET stay = DURATION(09:15, 13:40)` then `stay` | 265 | 265, 265 |
| `11:30 > 09:00 AND FREE(10)` | True | True |
| `FEE(A, 90)` | error at position 4 | `Unknown name "A". Define it first with LET A = ... Zones are text, so put it in double quotes: "A".` |
| `FEE("Z", 90)` | error | `FEE: "Z" is not a zone. Zones are "A", "B", "EV", "VIP".` |
| `DURATION(11:00, 08:30)` | error | `DURATION: the exit time is before the entry time.` |
| `25:00` | error | `"25:00" is not a real time of day (00:00 to 23:59).` |
| `FINE("A",` | error at position 9 | `The expression ended too early. Something is missing at the end.` |
| `PARK(5)` | error | `Unknown command "PARK". Type HELP() to see the supported commands.` |
| `PERMIT(6, 4, "EV")` | error | `PERMIT: compare zone "A" or "B"; the EV and VIP zones are not paid by the hour by students.` |
| `PERMIT(6, 7)` | error | `PERMIT: days a week must be a whole number from 1 to 6.` |
| `FEE("A")` | error | `FEE expects 2 to 4 arguments but got 1. Usage: FEE(zone, minutes, [vehicle], [entry time])` |
| `DAY("2026-02-30")` | error | `DAY: "2026-02-30" is not a real date. Write it as "2026-12-24" or "24/12/2026".` |
| `FEE` | error | `FEE is a command, so it needs brackets, for example FEE("A", 95, "SUV").` |
| `STATUS("PK9999")` | error | `STATUS: No ticket with number PK9999 was found.` |
| (empty) | error | `Please type an expression, for example FEE("A", 90).` |

## 3. Pages on the live site

Checked on https://muhammed-ishan-automation.github.io/gradewise-csci310/parking/ in a desktop browser
(1420 × 848) on 13 December 2026, with the sample data and the demo clock at 18:00. The amounts below are
the ones after the Dubai rules and peak prices of 15 December 2026, on the demo day Thursday 24 December,
checked again on that day.

| # | Page | Steps | Expected | Actual |
|---|---|---|---|---|
| P1 | Dashboard | Open the page | 4 parked, AED 1,371.5 taken, AED 1,200 fines, AED 1,188 owed, EV 1/8 | As expected |
| P2 | Dashboard | Look at "Parked and needing attention" | F 30551 (Tow risk) and B 21468 (Fined) | As expected |
| P3 | Check In | Plate `12345`, no vehicle, zone EV, in 09:00, out 08:00, press Check in | "Please fix 3 problems", one message under each wrong field | As expected (`screenshots/checkin-errors.png`) |
| P4 | Check In | Plate `k 7720`, Car, EV, in 16:10, exit empty | Live price: 1 h 50 min, fee AED 12 + fines AED 1,000 = AED 1,012, Fined | As expected |
| P5 | Check In | Press Check in for P4 | Saved as PK1013 with plate `K 7720`; next number PK1014 | Saved; the success message was hidden by the form reset. **Fixed** (see below) |
| P6 | Tickets | Press Check out on PK1013 | Exit set to 18:00, "Amount paid: AED 1,012 (Fined)" | As expected |
| P7 | Tickets | State "Still parked", sort "Amount (high to low)" (now labelled "Highest amount") | 4 of 13 tickets: PK1006, PK1003, PK1009, PK1011 | As expected |
| P8 | Analyzer | Open `analyzer.html?id=PK1003` | Tow risk, AED 48 (3 peak hours) + AED 100 = AED 148, seven facts with their rules | As expected |
| P9 | Interpreter | Run `LET stay = DURATION(09:00, 13:45)` then `FEE("B", stay, "SUV") + FINE("B", stay)` | 285, then 18.75; variable `stay = 285` shown | As expected |
| P10 | Interpreter | Run `FEE(A, 90)` | Error with a caret under `A` and the hint about quotes | As expected |

### Problems found on the live site, and fixes

| Problem | Fix |
|---|---|
| After a successful check-in, the "Checked in …" message disappeared at once, because clearing the form also cleared the message. | The page now keeps the message when it clears the form itself after a save. |
| An error message stayed under a field after the user corrected it, until the next save. | Changing a field now removes its own error message. |
| Long plates wrapped onto two lines in the attention list; "1 tickets" in a chart label; the filters used two rows; the command reference table ran off the card. | Layout and wording fixes in `css/style.css` and `js/pages/dashboard.js`. |

## 4. Engineering review and bug fixes (14 December 2026)

We reviewed every module for edge cases: fees and fines, the EV and VIP rules, times around the clock,
zero-length and reversed stays, duplicate plates and ticket numbers, full zones, form validation, saved data
(damaged, duplicated or refused by the browser), the interpreter with bad and extreme input, and the pages at
desktop and phone widths. Each bug below was reproduced on the old code first, then fixed. Every fix except B9
has a test in `tests/bugfixes.test.js`; B9 is in page code, so it was checked by reading the code.

| # | Bug | Example before the fix | Fix |
|---|---|---|---|
| B1 | The demo clock could be set earlier than a parked vehicle's entry, and a parked vehicle could be checked in after the clock. Its stay then counted as 0 minutes. | Clock 10:00: PK1011 (in at 17:40, still parked) showed "Free, 0 min". | `Clock.set` refuses a time before the latest parked entry; the repository refuses a parked ticket whose entry is after the clock. Both give a clear message. |
| B2 | Import (Replace all) skipped the car park rules, so a file could park one plate twice or overfill a zone. | A file with 9 electric vehicles in zone EV (8 spaces) was accepted. | `replaceAll` checks every record with the same rules as check-in and names the record that breaks them. |
| B3 | If the browser refused to save (storage full), the page still showed the change, so the screen and the saved data disagreed. | After a failed save the list had 2 tickets but storage had 1. | All changes are prepared, saved, and only then made current (`#commit`). |
| B4 | Ticket numbers stopped at PK9999: the next number, PK10000, failed validation. | Check-in after PK9999 failed. | Ticket numbers are PK and 4 to 6 digits. |
| B5 | Very long or deeply nested interpreter input crashed with "Internal error: Maximum call stack size exceeded". | `1+1+…` 6,000 times. | Input is limited to 500 characters, with a clear message. |
| B6 | A clock saved as `9:05` was shown as `9:05`, not `09:05`. | | The clock always formats its time. |
| B7 | The Analyzer said "capped" for any fee of exactly AED 60, even when the cap did not apply. | VIP, Car, 6 h = 6 × 10 = 60 showed "capped". | New pure function `isCapped` in `pricing.js`. |
| B8 | Tow-risk advice always said "far past its time limit", even when the reason was the wrong zone plus a short overstay. | Car in EV for 3 h 10 min. | The advice names the rule that fired. |
| B9 | Deleting a ticket already deleted in another tab threw an uncaught error in the console. | | The Tickets page shows the error as a message. |
| B10 | An empty ticket number gave "No ticket with number  was found." | `STATUS("")` | "No ticket number was given." |
| B11 | Saved data with the same ticket number twice silently kept the second copy. | | The first copy is kept and the second is counted as skipped, with the usual warning. |

Also changed: the Tickets page sort labels are shorter ("Earliest in", "Highest amount") so they are not cut
off, and the filters wrap on narrow screens.

Checked again on the live site after the fixes (14 December 2026, desktop width and 500 px wide): setting
the clock to 10:00 gives "The clock cannot be earlier than 17:40, because G 3307 (PK1011) is still parked";
checking in a parked car at 19:30 with the clock at 18:00 shows the error under Entry time and saves nothing;
a 655-character expression gives the "too long" message; the Analyzer shows "capped" for PK1012 (12 h × 5 ×
1.25 = 75) but not for a 6-hour car stay in VIP (exactly 60).

### Found later on a phone (15 December 2026)

| # | Bug | Example before the fix | Fix |
|---|---|---|---|
| B12 | On an iPhone the time fields open a number pad with no ":" key, so no valid time could be typed on the Dashboard clock or the Check In form. | Typing `1830` gave "The clock must be a 24-hour time such as 18:00." | `parseTime` also reads 3 or 4 digits with no separator (`930` = 09:30, `1830` = 18:30) and a dot as the separator (`18.30`). Hours over 23 and minutes over 59 are still refused (`1280`, `2400`). Times are still stored and shown as HH:MM. Tested in `tests/models.test.js` (time parsing, the demo clock and the Ticket class). |

Checked on the live site (15 December 2026, 500 px wide): `1280` on the Dashboard clock shows the error,
`1830` sets the clock to 18:30, and entry `0915` with exit `1340` for an SUV in zone A shows the live price
"Stay 4 h 25 min: fee AED 31.25 + fines AED 100 = AED 131.25".

Not changed, on purpose:

- **Stays across midnight** are still refused ("stays must start and end on the same day"). This is a stated
  limit of the design (times are minutes since midnight), not a bug.
- **Exit at the same minute as entry** is refused, because a stay must last at least one minute.
- **The console history** scrolls sideways for a very long line instead of wrapping, so the error caret stays
  under the right character.

## 5. Matching Dubai's parking rules (15 December 2026)

The app is meant to model a university car park in Dubai, so we compared its rules with Dubai's public
parking rules and fixed what did not match. Sources: the RTA fines page (rta.ae), Gulf News quoting the RTA
on EV bays, Khaleej Times on paid hours and Parkin subscriptions, The National on the tariffs, and the UAE
plate formats. The README lists each source next to the rule it supports.

| # | Problem | Example before the fix | Fix |
|---|---|---|---|
| B13 | Phones kept old copies of the JavaScript files after an update, so a fixed message still showed the old text (seen in the Instagram in-app browser). | `0512` on the clock still gave the old error after B12 was live. | Every page and every import asks for the same version (`?v=5`), raised on each release. A test checks that all files use one version. |
| B14 | Every minute was charged, including the night. In Dubai, public parking is paid from 08:00 to 22:00 only. | PK1002, in 07:30, out 16:45: charged 10 h (AED 37.5). | Only minutes inside 08:00 to 22:00 are charged and count toward the time limit (`paidMinutesBetween`, `chargedMinutes`). PK1002 now pays 9 h = AED 33.75; a stay from 22:10 to 23:55 is free. New command `PAIDTIME(entry, exit)`. |
| B15 | The wrong-zone fine was AED 150. The RTA fine for using a reserved space without a permit, and the fine for a non-electric car in an EV bay, is AED 1,000. | Car in EV: fine 150. | `WRONG_ZONE_FINE = 1000`. The overstay fine stays AED 100, the RTA amount for staying past the paid time. |
| B16 | Plates allowed 1–3 letters and no numeric codes. Dubai plates have a code of 1 or 2 letters (A to Z, AA to EE); other emirates use a 1 or 2 digit code. | `ABC 123` was accepted; `1 23456` was refused. | Plate rule: 1–2 letters, or 1–2 digits, then up to 5 digits. `aa123` becomes `AA 123`. |
| B17 | iPhones type curly quotes (“A”) by default, which the lexer did not accept. | `FEE(“A”, 95)` gave "Unexpected character". | The lexer straightens curly double quotes before reading. The input box also turns off autocorrect. |
| B18 | Some ParkScript typing mistakes were reported as a different mistake, so the message pointed the user the wrong way. | `FEE("A" 90)` (missing comma) and `FEE("A", stay = 90)` both said `Missing ")" to close FEE(.`; `FEE "A"` said `Unexpected ""A""` with doubled quotes; `+5` said only `Unexpected "+".` | The parser checks what follows each command argument and names the real problem: a missing `,`, `=` used instead of `==`, a trailing `,`, a command written without brackets, a unary `+`, or `LET x == 5`. Text tokens are no longer wrapped in a second pair of quotes. |

Added for university students: a **campus permit** (student semester permit, AED 700 for 15 weeks, priced like
Parkin's 3-month subscription; or a staff permit). Permit holders park free and may use the VIP zone. The new
command `PERMIT(hours a day, days a week, [zone])` tells a student how much the permit saves compared with
paying by the hour, using the same pure pricing functions.

Checked on the live site (15 December 2026, 500 px wide and desktop, before the peak prices of section 6): the Dashboard shows AED 1,366.75 taken,
AED 1,200 fines and AED 1,182.5 owed; `0512` on the clock says "The clock cannot be earlier than 17:40,
because G 3307 (PK1011) is still parked and came in at 17:40."; the Analyzer shows PK1002 as "9 h 15 min (8 h
45 min in paid hours)" and AED 33.75; `PERMIT(6, 4, “B”)` typed with curly quotes gives 380; plate `aa123`
in zone A from `2130` to `2300` shows a fee of AED 5 (30 minutes in paid hours).

Not modelled, on purpose:

- **The 15-minute grace period** is a campus drop-off rule of our own; Dubai's public parking has none.
- **The Tickets table** scrolls sideways when it is wider than the card, so the last button can be off screen
  on a narrow window. This is the usual behaviour for wide tables.

## 6. Free days and peak prices (15 December 2026)

Dubai's public parking is free on Sundays and public holidays, and since 4 April 2025 costs more at peak hours
(08:00 to 10:00 and 16:00 to 20:00): AED 6 an hour for premium spaces and AED 4 for standard ones. Sources: the
Dubai Media Office (26 March 2025), The National (4 April 2025, 13 December 2026), Khaleej Times (Eid Al Etihad
2026 free parking). These were added after section 5 listed them as not modelled.

| Change | Example |
|---|---|
| A **demo day** (default Thursday 24 December 2026) is set with the clock on the Dashboard. The date box accepts the phone's date picker (`2026-12-24`) or a day-first date (`24/12/2026`, `24.12.2026`), and refuses dates that do not exist (`2026-02-30`). The whole car park is shown for that day. | Clock chip: "Demo Thu 24 Dec, 18:00". |
| **Free days**: Sundays and the dates in `PUBLIC_HOLIDAYS` (Eid Al Etihad 2 to 4 December 2026, New Year's Day 1 January 2027). New base fact `free_day` and rule `free_parking IF free_day`. No fee and no overstay fine; a wrong-zone fine still applies. | Sunday 27 December: AED 1,000 taken, AED 1,000 owed, 10 tickets Free and 2 Fined (wrong zone). |
| **Peak prices**: each started hour costs the rate in force when it starts. Zone A AED 6 (premium), zone B AED 4 (standard); EV and VIP keep one rate. New fact `peak_hours`. | PK1002 (SUV, zone B, 07:30 to 16:45): 3 peak hours, AED 37.5. PK1003: AED 48. |
| New commands `DAY([date])` and `PEAK(time)`; `FEE` takes an optional entry time. | `FEE("A", 95, "Car", 08:30)` → 12. |

On the demo day the sample data gives AED 1,371.5 taken, AED 1,200 fines and AED 1,188 owed (Tow risk 1, Fined
4, Standard fee 5, Free 2). `PERMIT` and `FEE` without an entry time use the normal rate, so `PERMIT` gives the
smallest saving.

Checked on the live site (15 December 2026, 500 px wide): the Dashboard shows the numbers above; setting the day
to `2026-12-27` shows "Sun 27 Dec, 18:00", a "Free day" badge and AED 1,000; the Analyzer shows PK1006 on that
Sunday as "Sunday: free all day AED 0" plus the AED 1,000 wrong-zone fine; the Interpreter gives
`DAY("2027-01-01")` → "Friday: free all day (New Year's Day)" and `FEE("A", 95, "Car", 08:30)` → 12.

Not modelled, on purpose: Parkin's multi-storey car parks (paid 24 hours a day, every day) and event zones,
and holidays after 1 January 2027, which are announced each year and can be added to `PUBLIC_HOLIDAYS`.
