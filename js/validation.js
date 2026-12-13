// validation.js — IMPERATIVE style.
// Each check runs in order and pushes a message onto the `errors` list.
// The result is a list of every problem, so the form can show them all at once.

import { COMPONENTS, PROGRAMMES } from './config.js';

const ID_PATTERN = /^[A-Z]{2,5}\d{3,6}$/;          // e.g. AUD30330
const NAME_PATTERN = /^[A-Za-z][A-Za-z .'-]*$/;    // letters, spaces, . ' -

export const FIELD_LABELS = Object.freeze({
  id: 'Student ID',
  name: 'Full name',
  programme: 'Programme',
  coursework: 'Coursework mark',
  midterm: 'Midterm mark',
  final: 'Final exam mark',
  attendance: 'Attendance',
});

// Same idea as the valid_mark example in the brief: a mark is a number 0–100.
// An empty field is NOT a valid mark (Number('') would silently give 0).
export function isValidMark(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string' && value.trim() === '') return false;
  if (typeof value === 'boolean') return false;
  const mark = Number(value);
  return Number.isFinite(mark) && mark >= 0 && mark <= 100;
}

export function validateStudent(input) {
  const errors = [];

  const id = String(input.id ?? '').trim().toUpperCase();
  if (id === '') {
    errors.push({ field: 'id', message: 'Student ID is required.' });
  } else if (!ID_PATTERN.test(id)) {
    errors.push({
      field: 'id',
      message: 'Student ID must be 2–5 letters followed by 3–6 digits, for example AUD30330.',
    });
  }

  const name = String(input.name ?? '').trim();
  if (name === '') {
    errors.push({ field: 'name', message: 'Full name is required.' });
  } else if (name.length < 2 || name.length > 60) {
    errors.push({ field: 'name', message: 'Full name must be 2 to 60 characters long.' });
  } else if (!NAME_PATTERN.test(name)) {
    errors.push({
      field: 'name',
      message: 'Full name can only contain letters, spaces, full stops, apostrophes and hyphens.',
    });
  }

  if (!PROGRAMMES.includes(input.programme)) {
    errors.push({ field: 'programme', message: 'Please choose a programme from the list.' });
  }

  for (const field of COMPONENTS) {
    if (!isValidMark(input[field])) {
      errors.push({ field, message: `${FIELD_LABELS[field]} must be a number from 0 to 100.` });
    }
  }

  if (!isValidMark(input.attendance)) {
    errors.push({ field: 'attendance', message: 'Attendance must be a percentage from 0 to 100.' });
  }

  return errors;
}
