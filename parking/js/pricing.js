// pricing.js — FUNCTIONAL style.
// Every function here is pure: it only reads its arguments and returns a new
// value. Nothing is changed in place, and there are no counter loops;
// map, filter and reduce do the iteration.

import { ZONES, VEHICLES, GRACE_MINUTES, DAILY_CAP, OVERSTAY_FINE, WRONG_ZONE_FINE, PAID_FROM, PAID_UNTIL, PEAK_PERIODS, FREE_WEEKDAY, PUBLIC_HOLIDAYS, SEMESTER_PERMIT_PRICE, SEMESTER_WEEKS } from './config.js?v=6';

// ---- small building blocks -------------------------------------------------

export const round2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

export const sum = (xs) => xs.reduce((acc, x) => acc + x, 0);

export const average = (xs) => (xs.length === 0 ? null : sum(xs) / xs.length);

export const pluck = (key) => (obj) => obj[key];

// pipe(f, g, h)(x) === h(g(f(x)))
export const pipe = (...fns) => (input) => fns.reduce((value, fn) => fn(value), input);

// Combine several predicates into one that is true only if all are true.
export const allOf = (...predicates) => (item) => predicates.every((p) => p(item));

// ---- time and money --------------------------------------------------------

// Minutes between two times of the same day (both in minutes since midnight).
export const minutesBetween = (entry, exit) => Math.max(0, exit - entry);

// The part of a stay that falls inside paid hours (08:00 to 22:00).
export const paidMinutesBetween = (entry, exit) =>
  Math.max(0, Math.min(exit, PAID_UNTIL) - Math.max(entry, PAID_FROM));

// Minutes that are charged and checked against the time limit. A stay made
// only from a length (no entry time) counts every minute as paid.
export const chargedMinutes = (stay) => stay.paidMinutes ?? stay.minutes;

// The first 15 minutes are free; after that every started hour is charged.
export const billableHours = (minutes) => (minutes <= GRACE_MINUTES ? 0 : Math.ceil(minutes / 60));

// Hours charged for a stay: the grace period and the hour rule are applied to
// the minutes inside paid hours.
export const chargedHours = (stay) => billableHours(chargedMinutes(stay));

// ---- peak hours and free days ---------------------------------------------

// True if a time of day (minutes since midnight) is in peak hours.
export const isPeak = (minute) => PEAK_PERIODS.some(([from, until]) => minute >= from && minute < until);

// The rate for an hour that starts at `minute`. With no time of day (a stay
// made only from a length) the normal, off-peak rate is used.
export const rateAt = (zone, minute) =>
  (minute !== null && minute !== undefined && isPeak(minute) ? ZONES[zone].peakRate : ZONES[zone].rate);

// When each charged hour starts. The paid part of a stay begins at
// stay.paidFrom, and the hours follow one another from there.
export const hourStarts = (stay) =>
  Array.from({ length: chargedHours(stay) }, (_, i) => (stay.paidFrom === undefined || stay.paidFrom === null ? null : stay.paidFrom + 60 * i));

// Each started hour is charged at the rate in force when it starts.
export const hourRates = (stay) => hourStarts(stay).map((start) => rateAt(stay.zone, start));

export const peakHours = (stay) => hourStarts(stay).filter((start) => start !== null && isPeak(start)).length;

// Fee before the daily cap: the hour rates added up, times the vehicle factor.
const uncappedFee = (stay) => round2(sum(hourRates(stay)) * VEHICLES[stay.vehicle ?? 'Car']);

// Fee = charged hours at their rates × vehicle factor, never more than the
// daily cap. Permit holders park free.
export const parkingFee = (stay) => (stay.permit ? 0 : Math.min(DAILY_CAP, uncappedFee(stay)));

// True when the daily cap made the fee lower than the hours added up.
// (Fix for bug B7: the Analyzer said "capped" for any fee of exactly AED 60.)
export const isCapped = (stay) => !stay.permit && uncappedFee(stay) > DAILY_CAP;

const WEEKDAYS = Object.freeze(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);

// "2026-12-24" -> "Thursday". The date is read as a calendar day (UTC), so the
// answer is the same in every time zone.
export const weekdayOf = (date) => {
  const [year, month, day] = date.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
};

// Why parking is free all day on this date, or null on a paid day.
export const freeDayReason = (date) =>
  (Object.hasOwn(PUBLIC_HOLIDAYS, date)
    ? `Public holiday (${PUBLIC_HOLIDAYS[date]})`
    : weekdayOf(date) === FREE_WEEKDAY ? FREE_WEEKDAY : null);

// Everything about one day: its weekday and whether parking is free.
export const dayInfo = (date) => ({ date, weekday: weekdayOf(date), freeReason: freeDayReason(date) });

// What a student or staff member pays in a semester without a permit, and how
// much the semester permit saves (a negative saving means paying by the hour is cheaper).
// Each day is charged like one stay, so the AED 60 daily cap still applies.
export const semesterCost = (hoursPerDay, daysPerWeek, zone = 'B', vehicle = 'Car') =>
  round2(parkingFee({ zone, vehicle, minutes: hoursPerDay * 60 }) * daysPerWeek * SEMESTER_WEEKS);

export const permitSaving = (hoursPerDay, daysPerWeek, zone = 'B', vehicle = 'Car') =>
  round2(semesterCost(hoursPerDay, daysPerWeek, zone, vehicle) - SEMESTER_PERMIT_PRICE);

// How many minutes past the zone's time limit (0 if within it).
export const minutesOver = (zone, minutes) => Math.max(0, minutes - ZONES[zone].maxMinutes);

// The fines that go with the facts the rule engine found.
export const FINE_FOR_FACT = Object.freeze({
  overstay_fine: OVERSTAY_FINE,
  wrong_zone_fine: WRONG_ZONE_FINE,
});

export const finesFor = (facts) =>
  [...facts]
    .filter((fact) => Object.hasOwn(FINE_FOR_FACT, fact))
    .map((fact) => ({ fact, amount: FINE_FOR_FACT[fact] }));

export const totalFines = (facts) => sum(finesFor(facts).map(pluck('amount')));

// ---- car park statistics ---------------------------------------------------
// These work on "stays": plain objects made by Ticket.at(clock), with
// minutes, parked, fee, fines, totalDue and status already worked out.

export const isParked = (stay) => stay.parked;

export const occupancy = (stays) =>
  Object.entries(ZONES).map(([code, zone]) => {
    const used = stays.filter((s) => s.parked && s.zone === code).length;
    return { code, name: zone.name, capacity: zone.capacity, used, free: zone.capacity - used, percent: round2((used / zone.capacity) * 100) };
  });

export const summarise = (stays) => {
  const exited = stays.filter((s) => !s.parked);
  const parked = stays.filter(isParked);
  return {
    count: stays.length,
    parked: parked.length,
    exited: exited.length,
    revenue: round2(sum(exited.map(pluck('totalDue')))),
    fineRevenue: round2(sum(exited.map(pluck('fines')))),
    owedNow: round2(sum(parked.map(pluck('totalDue')))),
    averageStay: stays.length ? Math.round(average(stays.map(pluck('minutes')))) : null,
    longestStay: stays.length ? Math.max(...stays.map(pluck('minutes'))) : null,
  };
};

export const statusCounts = (stays) =>
  stays.reduce(
    (counts, s) => ({ ...counts, [s.status]: (counts[s.status] ?? 0) + 1 }),
    { 'Tow risk': 0, Fined: 0, 'Standard fee': 0, Free: 0 },
  );

export const revenueByZone = (stays) =>
  Object.keys(ZONES).map((code) => ({
    code,
    revenue: round2(sum(stays.filter((s) => !s.parked && s.zone === code).map(pluck('totalDue')))),
  }));

// ---- search, filter and sort ----------------------------------------------

export const matchesQuery = (query) => {
  const q = String(query ?? '').trim().toLowerCase().replace(/\s+/g, '');
  return (s) => q === '' || s.plate.toLowerCase().replace(/\s+/g, '').includes(q) || s.id.toLowerCase().includes(q);
};

export const inZone = (zone) => (s) => !zone || zone === 'all' || s.zone === zone;

export const hasState = (state) => (s) =>
  !state || state === 'all' || (state === 'parked' ? s.parked : !s.parked);

export const hasStatus = (status) => (s) => !status || status === 'all' || s.status === status;

export const byKey = (key, direction = 'asc') => (a, b) => {
  const x = a[key];
  const y = b[key];
  const order = typeof x === 'string' ? x.localeCompare(y) : x - y;
  return direction === 'desc' ? -order : order;
};

// One pipeline for the Records page: filter by every criterion, then sort.
// Returns a new array; the input list is never changed.
export const filterAndSort = (stays, { query, zone, state, status, sortKey = 'entry', sortDir = 'asc' } = {}) =>
  stays
    .filter(allOf(matchesQuery(query), inZone(zone), hasState(state), hasStatus(status)))
    .sort(byKey(sortKey, sortDir));
