// builtins.js — the commands ParkScript understands.
// The commands are DATA: one table entry per command with its name, how many
// arguments it takes, the type of each argument and the function to run.
// To add a command we add one entry; the evaluator does not change.

import { InterpreterError } from './errors.js?v=6';
import { ZONES, ZONE_CODES, VEHICLE_TYPES, GRACE_MINUTES, PAID_FROM, PUBLIC_HOLIDAYS, OVERSTAY_FINE, WRONG_ZONE_FINE, SEMESTER_PERMIT_PRICE, SEMESTER_WEEKS } from '../config.js?v=6';
import { sum, round2, billableHours, parkingFee, minutesBetween, paidMinutesBetween, minutesOver, occupancy, summarise, permitSaving, isPeak, dayInfo } from '../pricing.js?v=6';
import { decide } from '../rules.js?v=6';
import { formatTime, parseDate } from '../validation.js?v=6';

// Argument types:
//   number   any number
//   minutes  a whole number of minutes from 0 to 1440 (one day)
//   time     a time of day: 08:30, or minutes since midnight from 0 to 1439
//   zone     zone code in quotes: "A", "B", "EV" or "VIP"
//   vehicle  vehicle type in quotes: "Car", "SUV", "Motorbike" or "Electric"
//   boolean  TRUE or FALSE
//   text     anything in quotes
//   date     a date in quotes: "2026-12-24" or "24/12/2026"
const typeOf = (value) =>
  typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'boolean' : 'text';

const BASE_TYPE = { number: 'number', minutes: 'number', time: 'number', zone: 'text', vehicle: 'text', boolean: 'boolean', text: 'text', date: 'text' };

function checkArg(command, value, expected, position) {
  const actual = typeOf(value);
  const wanted = BASE_TYPE[expected];
  if (actual !== wanted) {
    const what = expected === 'zone' ? 'zone in quotes, such as "A"' : expected === 'vehicle' ? 'vehicle type in quotes, such as "Car"' : expected === 'date' ? 'date in quotes, such as "2026-12-24"' : wanted;
    throw new InterpreterError(`${command}: argument ${position} must be a ${what}, but got a ${actual}.`);
  }
  if (expected === 'minutes' && (!Number.isInteger(value) || value < 0 || value > 1440)) {
    throw new InterpreterError(`${command}: argument ${position} must be whole minutes from 0 to 1440, but got ${value}.`);
  }
  if (expected === 'time' && (!Number.isInteger(value) || value < 0 || value > 1439)) {
    throw new InterpreterError(`${command}: argument ${position} must be a time of day such as 08:30.`);
  }
  if (expected === 'date' && parseDate(value) === null) {
    throw new InterpreterError(`${command}: "${value}" is not a real date. Write it as "2026-12-24" or "24/12/2026".`);
  }
  if (expected === 'zone' && !ZONE_CODES.includes(value.toUpperCase())) {
    throw new InterpreterError(`${command}: "${value}" is not a zone. Zones are ${ZONE_CODES.map((z) => `"${z}"`).join(', ')}.`);
  }
  if (expected === 'vehicle' && !VEHICLE_TYPES.some((v) => v.toLowerCase() === value.toLowerCase())) {
    throw new InterpreterError(`${command}: "${value}" is not a vehicle type. Use ${VEHICLE_TYPES.map((v) => `"${v}"`).join(', ')}.`);
  }
}

// Zone and vehicle names are not case-sensitive: "ev" means "EV".
const zoneOf = (text) => text.toUpperCase();
const vehicleOf = (text) => VEHICLE_TYPES.find((v) => v.toLowerCase() === text.toLowerCase());

// A made-up stay, so FINE() and ALLOWED() reuse the same rule engine as the app.
const stayFor = (zone, minutes, vehicle = 'Car', permit = false) =>
  ({ zone: zoneOf(zone), minutes, vehicle: vehicleOf(vehicle), permit, parked: false });

export const BUILTINS = Object.freeze({
  DURATION: {
    args: { min: 2, max: 2, types: ['time', 'time'] },
    usage: 'DURATION(entry, exit)',
    help: 'Minutes between two times of the same day.',
    example: 'DURATION(08:30, 11:05)',
    run: ([entry, exit]) => {
      if (exit < entry) throw new InterpreterError('DURATION: the exit time is before the entry time.');
      return minutesBetween(entry, exit);
    },
  },
  PAIDTIME: {
    args: { min: 2, max: 2, types: ['time', 'time'] },
    usage: 'PAIDTIME(entry, exit)',
    help: 'Minutes of a stay inside paid hours (08:00 to 22:00), the minutes that are charged.',
    example: 'PAIDTIME(07:30, 16:45)',
    run: ([entry, exit]) => {
      if (exit < entry) throw new InterpreterError('PAIDTIME: the exit time is before the entry time.');
      return paidMinutesBetween(entry, exit);
    },
  },
  HOURS: {
    args: { min: 1, max: 1, types: ['minutes'] },
    usage: 'HOURS(minutes)',
    help: `Hours that are charged: 0 inside the ${GRACE_MINUTES}-minute grace period, otherwise every started hour.`,
    example: 'HOURS(95)',
    run: ([minutes]) => billableHours(minutes),
  },
  FREE: {
    args: { min: 1, max: 1, types: ['minutes'] },
    usage: 'FREE(minutes)',
    help: `True if a stay this long is inside the free ${GRACE_MINUTES}-minute grace period.`,
    example: 'FREE(12)',
    run: ([minutes]) => minutes <= GRACE_MINUTES,
  },
  RATE: {
    args: { min: 1, max: 1, types: ['zone'] },
    usage: 'RATE(zone)',
    help: 'Hourly rate of a zone in AED.',
    example: 'RATE("EV")',
    run: ([zone]) => ZONES[zoneOf(zone)].rate,
  },
  FEE: {
    args: { min: 2, max: 4, types: ['zone', 'minutes', 'vehicle', 'time'] },
    usage: 'FEE(zone, minutes, [vehicle], [entry time])',
    help: 'Parking fee in AED on a paid day: charged hours × rate × vehicle factor, capped at 60 a day. With an entry time, hours that start in peak time (08:00 to 10:00, 16:00 to 20:00) cost the peak rate; without one, the normal rate is used.',
    example: 'FEE("A", 95, "Car", 08:30)',
    run: ([zone, minutes, vehicle = 'Car', entry]) => {
      if (entry === undefined) return parkingFee({ zone: zoneOf(zone), vehicle: vehicleOf(vehicle), minutes });
      // the same as a saved ticket: only the minutes inside paid hours count
      const paidFrom = Math.max(entry, PAID_FROM);
      const paidMinutes = paidMinutesBetween(entry, entry + minutes);
      return parkingFee({ zone: zoneOf(zone), vehicle: vehicleOf(vehicle), minutes, paidMinutes, paidFrom });
    },
  },
  PEAK: {
    args: { min: 1, max: 1, types: ['time'] },
    usage: 'PEAK(time)',
    help: 'True if an hour starting at this time costs the peak rate (08:00 to 10:00 and 16:00 to 20:00, as on Dubai public parking).',
    example: 'PEAK(16:30)',
    run: ([time]) => isPeak(time),
  },
  DAY: {
    args: { min: 0, max: 1, types: ['date'] },
    usage: 'DAY([date])',
    help: 'The weekday of a date and whether parking is paid or free that day (free on Sundays and public holidays). With no date, the demo day.',
    example: 'DAY("2027-01-01")',
    run: ([date], data) => {
      const day = date === undefined ? data.demoDate() : parseDate(date);
      const info = dayInfo(day);
      if (info.freeReason === null) return `${info.weekday}: paid day`;
      return Object.hasOwn(PUBLIC_HOLIDAYS, day) ? `${info.weekday}: free all day (${PUBLIC_HOLIDAYS[day]})` : `${info.weekday}: free all day`;
    },
  },
  OVERSTAY: {
    args: { min: 2, max: 2, types: ['zone', 'minutes'] },
    usage: 'OVERSTAY(zone, minutes)',
    help: 'Minutes past the zone\'s time limit (0 if within it).',
    example: 'OVERSTAY("A", 300)',
    run: ([zone, minutes]) => minutesOver(zoneOf(zone), minutes),
  },
  FINE: {
    args: { min: 2, max: 4, types: ['zone', 'minutes', 'vehicle', 'boolean'] },
    usage: 'FINE(zone, minutes, [vehicle], [permit])',
    help: `Total fines in AED from the rule engine: ${OVERSTAY_FINE} for an overstay, ${WRONG_ZONE_FINE} for the wrong zone.`,
    example: 'FINE("EV", 200, "Car")',
    run: ([zone, minutes, vehicle, permit]) => decide(stayFor(zone, minutes, vehicle, permit)).fines,
  },
  ALLOWED: {
    args: { min: 2, max: 3, types: ['zone', 'vehicle', 'boolean'] },
    usage: 'ALLOWED(zone, vehicle, [permit])',
    help: 'True if this vehicle may use the zone (EV is electric only, VIP is permit only).',
    example: 'ALLOWED("VIP", "Car", TRUE)',
    run: ([zone, vehicle, permit]) => !decide(stayFor(zone, 0, vehicle, permit)).facts.includes('wrong_zone'),
  },
  PERMIT: {
    args: { min: 2, max: 3, types: ['number', 'number', 'zone'] },
    usage: 'PERMIT(hours a day, days a week, [zone])',
    help: `AED a student saves with the AED ${SEMESTER_PERMIT_PRICE} semester permit (${SEMESTER_WEEKS} weeks) instead of paying by the hour. Below 0 means paying by the hour is cheaper.`,
    example: 'PERMIT(6, 4, "B")',
    run: ([hours, days, zone = 'B']) => {
      if (!['A', 'B'].includes(zoneOf(zone))) throw new InterpreterError('PERMIT: compare zone "A" or "B"; the EV and VIP zones are not paid by the hour by students.');
      if (hours <= 0 || hours > 14) throw new InterpreterError('PERMIT: hours a day must be more than 0 and at most 14 (paid hours are 08:00 to 22:00).');
      if (!Number.isInteger(days) || days < 1 || days > 6) throw new InterpreterError('PERMIT: days a week must be a whole number from 1 to 6.');
      return permitSaving(hours, days, zoneOf(zone));
    },
  },
  SPACES: {
    args: { min: 1, max: 1, types: ['zone'] },
    usage: 'SPACES(zone)',
    help: 'Free spaces in a zone right now.',
    example: 'SPACES("EV")',
    run: ([zone], data) => occupancy(data.allStays()).find((z) => z.code === zoneOf(zone)).free,
  },
  DUE: {
    args: { min: 1, max: 1, types: ['text'] },
    usage: 'DUE("ticket")',
    help: 'Total owed for a saved ticket (fee plus fines) at the demo clock time.',
    example: 'DUE("PK1003")',
    run: ([id], data) => data.getStay(id).totalDue,
  },
  STATUS: {
    args: { min: 1, max: 1, types: ['text'] },
    usage: 'STATUS("ticket")',
    help: 'Decision for a saved ticket from the rule engine.',
    example: 'STATUS("PK1006")',
    run: ([id], data) => data.getStay(id).status,
  },
  REVENUE: {
    args: { min: 0, max: 0, types: [] },
    usage: 'REVENUE()',
    help: 'Money taken so far from vehicles that have left (fees and fines).',
    example: 'REVENUE()',
    run: (_, data) => summarise(data.allStays()).revenue,
  },
  CLOCK: {
    args: { min: 0, max: 0, types: [] },
    usage: 'CLOCK()',
    help: 'The demo clock time, as minutes since midnight (use TIME() to show it).',
    example: 'TIME(CLOCK())',
    run: (_, data) => data.clockMinutes(),
  },
  TIME: {
    args: { min: 1, max: 1, types: ['time'] },
    usage: 'TIME(minutes)',
    help: 'Shows minutes since midnight as a clock time.',
    example: 'TIME(CLOCK() - 90)',
    run: ([minutes]) => formatTime(minutes),
  },
  SUM: {
    args: { min: 1, max: Infinity, type: 'number' },
    usage: 'SUM(n1, n2, ...)',
    help: 'Total of the numbers.',
    example: 'SUM(FEE("A", 95), FINE("A", 300))',
    run: (xs) => round2(sum(xs)),
  },
  MAX: {
    args: { min: 1, max: Infinity, type: 'number' },
    usage: 'MAX(n1, n2, ...)',
    help: 'Largest of the numbers.',
    example: 'MAX(RATE("A"), RATE("EV"))',
    run: (xs) => Math.max(...xs),
  },
  MIN: {
    args: { min: 1, max: Infinity, type: 'number' },
    usage: 'MIN(n1, n2, ...)',
    help: 'Smallest of the numbers.',
    example: 'MIN(SPACES("A"), SPACES("B"))',
    run: (xs) => Math.min(...xs),
  },
  ROUND: {
    args: { min: 1, max: 2, types: ['number', 'number'] },
    usage: 'ROUND(n, [places])',
    help: 'Rounds n to 0–4 decimal places (default 0).',
    example: 'ROUND(DURATION(08:10, 11:00) / 60, 1)',
    run: ([n, places = 0]) => {
      if (!Number.isInteger(places) || places < 0 || places > 4) {
        throw new InterpreterError('ROUND: places must be a whole number from 0 to 4.');
      }
      const factor = 10 ** places;
      return (Math.sign(n) * Math.round((Math.abs(n) + Number.EPSILON) * factor)) / factor;
    },
  },
  HELP: {
    args: { min: 0, max: 0, types: [] },
    usage: 'HELP()',
    help: 'Lists every command.',
    example: 'HELP()',
    run: () => Object.keys(BUILTINS).join(', '),
  },
});

// Check the number and type of arguments, then run the command.
export function callBuiltin(name, args, data, pos) {
  const command = BUILTINS[name];
  if (!command) {
    throw new InterpreterError(`Unknown command "${name}". Type HELP() to see the supported commands.`, pos);
  }
  const { min, max } = command.args;
  if (args.length < min || args.length > max) {
    const expected = min === max ? `${min}` : max === Infinity ? `at least ${min}` : `${min} to ${max}`;
    const plural = !(expected === '1' || (min === 1 && max === Infinity));
    throw new InterpreterError(
      `${name} expects ${expected} argument${plural ? 's' : ''} but got ${args.length}. Usage: ${command.usage}`,
      pos,
    );
  }
  try {
    args.forEach((value, i) => checkArg(name, value, command.args.type ?? command.args.types[i], i + 1));
    return command.run(args, data);
  } catch (err) {
    if (err instanceof InterpreterError && err.pos === null) err.pos = pos;
    if (!(err instanceof InterpreterError)) throw new InterpreterError(`${name}: ${err.message}`, pos);
    throw err;
  }
}
