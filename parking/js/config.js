// config.js — the car park's pricing and parking policy in one place.
// Every other module reads these constants, so a policy change is a one-line edit.

export const GRACE_MINUTES = 15;      // stays up to this long are free
export const DAILY_CAP = 60;          // most a parking fee can be for one stay (AED)
export const OVERSTAY_FINE = 100;     // fine for staying past the zone's time limit (AED)
export const WRONG_ZONE_FINE = 1000;  // fine for parking in a zone the vehicle may not use (AED)
export const TOW_AFTER_MINUTES = 120; // a parked vehicle this far past its limit may be towed
export const DEFAULT_CLOCK = '18:00'; // the demo clock used for vehicles still parked

// Paid hours, as on Dubai's public parking: 8 AM to 10 PM. Time before 08:00
// or after 22:00 is free and does not count toward a zone's time limit.
export const PAID_FROM = 8 * 60;      // 08:00, in minutes since midnight
export const PAID_UNTIL = 22 * 60;    // 22:00

// The campus permit: a semester permit for students, or a staff permit.
// Permit holders park free and may use the reserved zone. A semester runs
// 15 weeks; the price matches Parkin's 3-month plots subscription in Dubai.
export const SEMESTER_PERMIT_PRICE = 700; // AED
export const SEMESTER_WEEKS = 15;

// Each zone has a number of spaces, an hourly rate, a time limit and who may use it.
export const ZONES = Object.freeze({
  A: Object.freeze({ name: 'Short stay', capacity: 40, rate: 5, maxMinutes: 240, evOnly: false, permitOnly: false }),
  B: Object.freeze({ name: 'Long stay', capacity: 60, rate: 3, maxMinutes: 720, evOnly: false, permitOnly: false }),
  EV: Object.freeze({ name: 'EV charging', capacity: 8, rate: 6, maxMinutes: 180, evOnly: true, permitOnly: false }),
  VIP: Object.freeze({ name: 'Reserved', capacity: 6, rate: 10, maxMinutes: 720, evOnly: false, permitOnly: true }),
});

export const ZONE_CODES = Object.freeze(Object.keys(ZONES));

// Price factor for each vehicle type (a motorbike pays half, an SUV a quarter more).
export const VEHICLES = Object.freeze({
  Car: 1,
  SUV: 1.25,
  Motorbike: 0.5,
  Electric: 1,
});

export const VEHICLE_TYPES = Object.freeze(Object.keys(VEHICLES));

export const STORAGE_KEY = 'parkwise.tickets.v1';
export const SEEDED_KEY = 'parkwise.seeded.v1';
export const CLOCK_KEY = 'parkwise.clock.v1';
