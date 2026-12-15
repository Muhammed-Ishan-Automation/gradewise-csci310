// pricing.js — FUNCTIONAL style.
// Every function here is pure: it only reads its arguments and returns a new
// value. Nothing is changed in place, and there are no counter loops;
// map, filter and reduce do the iteration.

import { ZONES, VEHICLES, GRACE_MINUTES, DAILY_CAP, OVERSTAY_FINE, WRONG_ZONE_FINE } from './config.js?v=3';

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

// The first 15 minutes are free; after that every started hour is charged.
export const billableHours = (minutes) => (minutes <= GRACE_MINUTES ? 0 : Math.ceil(minutes / 60));

// Fee = billable hours × zone rate × vehicle factor, never more than the daily cap.
// Permit holders park free.
export const parkingFee = ({ zone, vehicle = 'Car', minutes, permit = false }) =>
  permit ? 0 : Math.min(DAILY_CAP, round2(billableHours(minutes) * ZONES[zone].rate * VEHICLES[vehicle]));

// True when the daily cap made the fee lower than hours × rate × factor.
// (Fix for bug B7: the Analyzer said "capped" for any fee of exactly AED 60.)
export const isCapped = ({ zone, vehicle = 'Car', minutes, permit = false }) =>
  !permit && round2(billableHours(minutes) * ZONES[zone].rate * VEHICLES[vehicle]) > DAILY_CAP;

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
