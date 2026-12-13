// config.js — the university's grading policy in one place.
// Every other module reads these constants, so a policy change is a one-line edit.

export const PASS_MARK = 50;          // total needed to pass the course
export const EXCELLENT_MARK = 85;     // total needed for the "Excellent" band
export const RESIT_MIN_MARK = 40;     // lowest total that still allows a resit
export const MIN_ATTENDANCE = 75;     // % attendance needed to sit the final exam
export const HONOURS_ATTENDANCE = 90; // % attendance needed for the honours list

// Weight of each assessment component in the course total (they add up to 1).
export const WEIGHTS = Object.freeze({
  coursework: 0.4,
  midterm: 0.2,
  final: 0.4,
});

export const COMPONENTS = Object.freeze(['coursework', 'midterm', 'final']);

export const PROGRAMMES = Object.freeze([
  'Computer Science',
  'Information Technology',
  'Engineering',
  'Business',
  'Architecture',
  'Other',
]);

export const STORAGE_KEY = 'gradewise.students.v1';
export const SEEDED_KEY = 'gradewise.seeded.v1';
