// models.js — OBJECT-ORIENTED style.
// A Ticket object keeps one parking stay's data together with the behaviour
// that belongs to it (how long, how much, what the rules say). A
// TicketRepository object hides how tickets are stored and enforces the car
// park's rules (no double parking, no full zones). A Clock object holds the
// demo time used for vehicles that are still parked.

import { ZONES, STORAGE_KEY, CLOCK_KEY, DEFAULT_CLOCK, DATE_KEY, DEFAULT_DATE, PAID_FROM } from './config.js?v=7';
import { minutesBetween, paidMinutesBetween, freeDayReason } from './pricing.js?v=7';
import { validateTicket, parseTime, formatTime, parseDate, normalisePlate } from './validation.js?v=7';
import { decide } from './rules.js?v=7';
import {
  ValidationError,
  DuplicateTicketError,
  AlreadyParkedError,
  ZoneFullError,
  TicketNotFoundError,
  StorageError,
} from './errors.js?v=7';

export class Ticket {
  constructor(data) {
    const errors = validateTicket(data);
    if (errors.length > 0) throw new ValidationError(errors);

    this.id = String(data.id).trim().toUpperCase();
    this.plate = normalisePlate(data.plate);
    this.vehicle = data.vehicle;
    this.zone = data.zone;
    this.entry = formatTime(parseTime(data.entry));
    const exitText = String(data.exit ?? '').trim();
    this.exit = exitText === '' ? '' : formatTime(parseTime(exitText));
    this.permit = data.permit;
    Object.freeze(this); // a Ticket cannot be changed after it is created
  }

  get parked() {
    return this.exit === '';
  }

  // Length of the stay. A vehicle still parked is measured up to `clock`.
  minutesAt(clock) {
    const end = this.parked ? parseTime(clock) : parseTime(this.exit);
    return minutesBetween(parseTime(this.entry), end);
  }

  // Minutes of the stay inside paid hours (08:00 to 22:00).
  paidMinutesAt(clock) {
    const end = this.parked ? parseTime(clock) : parseTime(this.exit);
    return paidMinutesBetween(parseTime(this.entry), end);
  }

  // Everything about this stay at a given time on a given day, as a plain
  // object: the data, the length, and the rule engine's decision with the
  // money owed. On a free day (a Sunday or a public holiday) no minute is paid.
  at(clock, date = DEFAULT_DATE) {
    const freeDay = freeDayReason(date);
    const stay = {
      ...this.toJSON(),
      parked: this.parked,
      minutes: this.minutesAt(clock),
      paidMinutes: freeDay ? 0 : this.paidMinutesAt(clock),
      paidFrom: Math.max(parseTime(this.entry), PAID_FROM), // when the paid part of the stay starts
      date,
      freeDay,
    };
    const decision = decide(stay);
    return {
      ...stay,
      zoneName: ZONES[this.zone].name,
      fee: decision.fee,
      fines: decision.fines,
      totalDue: decision.totalDue,
      status: decision.status,
      decision,
    };
  }

  // A new Ticket with some fields changed (the original is left untouched).
  with(changes) {
    return new Ticket({ ...this.toJSON(), ...changes });
  }

  toJSON() {
    return {
      id: this.id,
      plate: this.plate,
      vehicle: this.vehicle,
      zone: this.zone,
      entry: this.entry,
      exit: this.exit,
      permit: this.permit,
    };
  }

  static fromJSON(obj) {
    return new Ticket(obj);
  }
}

// In-memory stand-in for window.localStorage, used by the tests and as a
// fallback when the browser blocks storage (for example, some private modes).
export class MemoryStorage {
  #data = new Map();
  getItem(key) {
    return this.#data.has(key) ? this.#data.get(key) : null;
  }
  setItem(key, value) {
    this.#data.set(key, String(value));
  }
  removeItem(key) {
    this.#data.delete(key);
  }
}

// The demo clock: the day, and the time of day used for vehicles that are still parked.
// The still-parked ticket that came in last (null when nothing is parked).
export const latestParked = (tickets) =>
  tickets
    .filter((t) => t.parked)
    .reduce((latest, t) => (latest === null || parseTime(t.entry) > parseTime(latest.entry) ? t : latest), null);

export class Clock {
  #storage;
  #key;

  #dateKey;

  constructor(storage, key = CLOCK_KEY, dateKey = DATE_KEY) {
    this.#storage = storage;
    this.#key = key;
    this.#dateKey = dateKey;
  }

  // The demo day, as "YYYY-MM-DD". Every ticket is on this day.
  get date() {
    return parseDate(this.#storage.getItem(this.#dateKey) ?? '') ?? DEFAULT_DATE;
  }

  setDate(text) {
    const date = parseDate(String(text ?? ''));
    if (date === null) {
      throw new ValidationError([{ field: 'date', message: 'The date must be a real date such as 2026-12-24 or 24/12/2026.' }]);
    }
    this.#storage.setItem(this.#dateKey, date);
    return date;
  }

  get time() {
    const minutes = parseTime(this.#storage.getItem(this.#key) ?? '');
    return minutes === null ? DEFAULT_CLOCK : formatTime(minutes); // always "09:00", never "9:00"
  }

  // Move the clock. It cannot go back before a vehicle that is still parked
  // came in, or that vehicle's stay would be negative (fix for bug B1).
  set(time, tickets = []) {
    const minutes = parseTime(String(time ?? ''));
    if (minutes === null) {
      throw new ValidationError([{ field: 'clock', message: 'The clock must be a 24-hour time such as 18:00 (or 1800).' }]);
    }
    const blocker = latestParked(tickets);
    if (blocker && parseTime(blocker.entry) > minutes) {
      throw new ValidationError([{
        field: 'clock',
        message: `The clock cannot be earlier than ${blocker.entry}, because ${blocker.plate} (${blocker.id}) is still parked and came in at ${blocker.entry}.`,
      }]);
    }
    this.#storage.setItem(this.#key, formatTime(minutes));
    return formatTime(minutes);
  }
}

export class TicketRepository {
  #storage;
  #key;
  #clock;               // optional Clock: a parked vehicle cannot come in after it
  #tickets = new Map(); // id -> Ticket
  #skipped = 0;         // records found in storage that failed validation

  constructor(storage, key = STORAGE_KEY, clock = null) {
    this.#storage = storage;
    this.#key = key;
    this.#clock = clock;
    this.#load();
  }

  #load() {
    const raw = this.#storage.getItem(this.#key);
    if (raw === null) return;
    let list;
    try {
      list = JSON.parse(raw);
    } catch {
      throw new StorageError('Saved data is damaged and could not be read. Use "Reset sample data" to start again.');
    }
    if (!Array.isArray(list)) {
      throw new StorageError('Saved data has the wrong format. Use "Reset sample data" to start again.');
    }
    for (const item of list) {
      try {
        const ticket = Ticket.fromJSON(item);
        if (this.#tickets.has(ticket.id)) throw new DuplicateTicketError(ticket.id); // keep the first copy
        this.#tickets.set(ticket.id, ticket);
      } catch {
        this.#skipped += 1;
      }
    }
  }

  // Save a new set of tickets, and only then make it the current one. If the
  // browser refuses to save, nothing changes in memory either, so the page
  // never shows data that was not saved (fix for bug B3).
  #commit(next) {
    const json = JSON.stringify([...next.values()]);
    try {
      this.#storage.setItem(this.#key, json);
    } catch {
      throw new StorageError('The browser refused to save the data (storage may be full or blocked). Nothing was changed.');
    }
    this.#tickets = next;
  }

  // The car park's rules for a ticket that is (still) parked, checked against
  // `others` (every other ticket).
  #checkSpace(ticket, others) {
    if (!ticket.parked) return;
    const other = others.find((t) => t.parked && t.plate === ticket.plate);
    if (other) throw new AlreadyParkedError(ticket.plate, other.id);
    const used = others.filter((t) => t.parked && t.zone === ticket.zone).length;
    if (used >= ZONES[ticket.zone].capacity) throw new ZoneFullError(ticket.zone, ZONES[ticket.zone].capacity);
    const now = this.#clock?.time;
    if (now && parseTime(ticket.entry) > parseTime(now)) {
      throw new ValidationError([{
        field: 'entry',
        message: `Entry time ${ticket.entry} is later than the clock (${now}). A vehicle that is still parked must have come in by then: type an exit time, or move the clock forward on the Dashboard.`,
      }]);
    }
  }

  #othersThan(id) {
    return this.all().filter((t) => t.id !== id);
  }

  get size() {
    return this.#tickets.size;
  }

  get skippedOnLoad() {
    return this.#skipped;
  }

  all() {
    return [...this.#tickets.values()]; // a copy, so callers cannot change the map
  }

  has(id) {
    return this.#tickets.has(String(id).trim().toUpperCase());
  }

  get(id) {
    const key = String(id).trim().toUpperCase();
    const ticket = this.#tickets.get(key);
    if (!ticket) throw new TicketNotFoundError(key);
    return ticket;
  }

  // Next free ticket number: one more than the highest so far (PK1001 first).
  nextId() {
    const highest = this.all().reduce((max, t) => Math.max(max, Number(t.id.slice(2))), 1000);
    if (highest >= 999999) {
      throw new ValidationError([{ field: 'id', message: 'All ticket numbers up to PK999999 are used. Type a free number from PK1000 upwards.' }]);
    }
    return `PK${highest + 1}`;
  }

  // Check a vehicle in. The ticket number is given out here when it is missing.
  add(data) {
    const ticket = data instanceof Ticket ? data : new Ticket({ ...data, id: data.id || this.nextId() });
    if (this.#tickets.has(ticket.id)) throw new DuplicateTicketError(ticket.id);
    this.#checkSpace(ticket, this.all());
    this.#commit(new Map(this.#tickets).set(ticket.id, ticket));
    return ticket;
  }

  update(id, changes) {
    const current = this.get(id);
    const updated = current.with({ ...changes, id: current.id }); // the ticket number never changes
    this.#checkSpace(updated, this.#othersThan(current.id));
    this.#commit(new Map(this.#tickets).set(updated.id, updated));
    return updated;
  }

  // Check a vehicle out at a given time.
  checkOut(id, time) {
    const ticket = this.get(id);
    if (!ticket.parked) throw new ValidationError([{ field: 'exit', message: `Ticket ${ticket.id} has already been checked out at ${ticket.exit}.` }]);
    return this.update(id, { exit: time });
  }

  remove(id) {
    const ticket = this.get(id);
    const next = new Map(this.#tickets);
    next.delete(ticket.id);
    this.#commit(next);
    return ticket;
  }

  // Replace every record (used by Import and Reset). All records are checked
  // first, so a bad file changes nothing.
  replaceAll(items) {
    if (!Array.isArray(items)) {
      throw new ValidationError([{ field: 'file', message: 'The file must contain a list of tickets.' }]);
    }
    const next = new Map();
    items.forEach((item, index) => {
      let ticket;
      try {
        ticket = item instanceof Ticket ? item : Ticket.fromJSON(item);
      } catch (err) {
        const detail = err instanceof ValidationError ? err.message : 'It is not a valid ticket.';
        throw new ValidationError([{ field: 'file', message: `Record ${index + 1}: ${detail}` }]);
      }
      if (next.has(ticket.id)) {
        throw new ValidationError([{ field: 'file', message: `Record ${index + 1}: ticket ${ticket.id} appears twice.` }]);
      }
      // The same car park rules as check-in, so a file cannot park one plate
      // twice or overfill a zone (fix for bug B2).
      try {
        this.#checkSpace(ticket, [...next.values()]);
      } catch (err) {
        throw new ValidationError([{ field: 'file', message: `Record ${index + 1}: ${err.message}` }]);
      }
      next.set(ticket.id, ticket);
    });
    this.#commit(next);
  }
}
