// validation.js — IMPERATIVE style.
// Each check runs in order and pushes a message onto the `errors` list.
// The result is a list of every problem, so the form can show them all at once.

import { ZONES, ZONE_CODES, VEHICLE_TYPES } from './config.js?v=6';

export const TICKET_PATTERN = /^PK\d{4,6}$/;     // e.g. PK1003 (up to PK999999, fix for bug B4)
// UAE plates: a code and up to 5 digits. Dubai codes are 1 or 2 letters
// (D 48213, AA 123); Abu Dhabi and Sharjah codes are 1 or 2 digits (1 23456).
const PLATE_PATTERN = /^([A-Z]{1,2}|\d{1,2}) \d{1,5}$/;

export const FIELD_LABELS = Object.freeze({
  id: 'Ticket number',
  plate: 'Plate number',
  vehicle: 'Vehicle type',
  zone: 'Zone',
  entry: 'Entry time',
  exit: 'Exit time',
});

// Read a 24-hour time and return minutes since midnight, or null if the text
// is not a valid time. Accepted forms: "08:30" or "8:30", "08.30" (a dot works
// like a colon), and "0830" or "830" with no separator at all. The last two
// exist because a phone's number pad has no ":" key (fix for bug B12).
// Written step by step on purpose: split, check each part, then combine.
export function parseTime(text) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  let hoursText;
  let minutesText;
  const separator = Math.max(trimmed.indexOf(':'), trimmed.indexOf('.'));
  if (separator !== -1) {
    if (separator < 1 || separator > 2 || trimmed.length !== separator + 3) return null;
    hoursText = trimmed.slice(0, separator);
    minutesText = trimmed.slice(separator + 1);
  } else {
    if (trimmed.length < 3 || trimmed.length > 4) return null;
    hoursText = trimmed.slice(0, -2);   // "1830" -> "18", "930" -> "9"
    minutesText = trimmed.slice(-2);    // the last two digits are the minutes
  }
  for (const ch of hoursText + minutesText) {
    if (ch < '0' || ch > '9') return null;
  }
  const hours = Number(hoursText);
  const minutes = Number(minutesText);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

// 510 -> "08:30"
export function formatTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

// Read a date and return it as "YYYY-MM-DD", or null if it is not a real
// date. Accepted forms: "2026-12-24" (what a phone's date picker gives) and
// day first, as written in the UAE: "24/12/2026", "24-12-2026" or "24.12.2026".
// Written step by step: split into three numbers, then check each one.
export function parseDate(text) {
  if (typeof text !== 'string') return null;
  const parts = text.trim().split(/[-/.]/);
  if (parts.length !== 3) return null;
  for (const part of parts) {
    if (part === '' || part.length > 4) return null;
    for (const ch of part) {
      if (ch < '0' || ch > '9') return null;
    }
  }
  let year;
  let month;
  let day;
  if (parts[0].length === 4) {
    year = Number(parts[0]); month = Number(parts[1]); day = Number(parts[2]);
  } else if (parts[2].length === 4) {
    day = Number(parts[0]); month = Number(parts[1]); year = Number(parts[2]);
  } else {
    return null; // a two-digit year is ambiguous
  }
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1) return null;
  const daysInMonth = [31, (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day > daysInMonth[month - 1]) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// One spelling per plate, so "d48213" and "D 48213" are the same vehicle:
// capital letters, then one space before the digits.
// (Fix for a bug found by our tests: the first version only trimmed spaces,
// so the same car could be checked in twice by typing the plate differently.)
export function normalisePlate(plate) {
  const text = String(plate ?? '').trim().toUpperCase();
  const lettered = /^([A-Z]{1,2})(\d{1,5})$/.exec(text.replace(/\s+/g, ''));
  if (lettered) return `${lettered[1]} ${lettered[2]}`;
  const numbered = /^(\d{1,2})\s+(\d{1,5})$/.exec(text); // a number code needs the space
  return numbered ? `${numbered[1]} ${numbered[2]}` : text;
}

export function validateTicket(input, { requireId = true } = {}) {
  const errors = [];

  const id = String(input.id ?? '').trim().toUpperCase();
  if (requireId || id !== '') {
    if (id === '') {
      errors.push({ field: 'id', message: 'Ticket number is required.' });
    } else if (!TICKET_PATTERN.test(id)) {
      errors.push({ field: 'id', message: 'Ticket number must be PK followed by 4 to 6 digits, for example PK1003.' });
    }
  }

  const plate = normalisePlate(input.plate);
  if (plate === '') {
    errors.push({ field: 'plate', message: 'Plate number is required.' });
  } else if (!PLATE_PATTERN.test(plate)) {
    errors.push({
      field: 'plate',
      message: 'Plate number must be a UAE code (1–2 letters, or 1–2 digits) and up to 5 digits, for example D 48213.',
    });
  }

  if (!VEHICLE_TYPES.includes(input.vehicle)) {
    errors.push({ field: 'vehicle', message: 'Please choose a vehicle type from the list.' });
  }

  if (!ZONE_CODES.includes(input.zone)) {
    errors.push({ field: 'zone', message: 'Please choose a zone from the list.' });
  }

  const entry = parseTime(input.entry);
  if (entry === null) {
    errors.push({ field: 'entry', message: 'Entry time must be a 24-hour time such as 08:30 (or 0830).' });
  }

  const exitText = String(input.exit ?? '').trim();
  if (exitText !== '') {
    const exit = parseTime(exitText);
    if (exit === null) {
      errors.push({ field: 'exit', message: 'Exit time must be a 24-hour time such as 17:45 (or 1745), or empty if the vehicle is still parked.' });
    } else if (entry !== null && exit <= entry) {
      errors.push({ field: 'exit', message: 'Exit time must be later than the entry time (stays must start and end on the same day).' });
    }
  }

  if (typeof input.permit !== 'boolean') {
    errors.push({ field: 'permit', message: 'Permit must be yes or no.' });
  }

  return errors;
}

// Used by the zone check on the form: true when the zone exists.
export const isZone = (code) => Object.hasOwn(ZONES, code);
