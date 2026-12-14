// errors.js — one error class per kind of problem, so the UI can show a
// clear message for each case (object-oriented: inheritance from Error).

export class AppError extends Error {
  constructor(message) {
    super(message);
    this.name = this.constructor.name;
  }
}

// Raised when a form or an imported record breaks a validation rule.
// `errors` is a list of { field, message } objects, one per broken rule.
export class ValidationError extends AppError {
  constructor(errors) {
    super(errors.map((e) => e.message).join(' '));
    this.errors = errors;
  }
}

export class DuplicateTicketError extends AppError {
  constructor(id) {
    super(`A ticket with number ${id} already exists.`);
    this.id = id;
  }
}

// One vehicle cannot be parked twice at the same time.
export class AlreadyParkedError extends AppError {
  constructor(plate, ticketId) {
    super(`Vehicle ${plate} is already parked on ticket ${ticketId}. Check it out first.`);
    this.plate = plate;
    this.ticketId = ticketId;
  }
}

export class ZoneFullError extends AppError {
  constructor(zone, capacity) {
    super(`Zone ${zone} is full (${capacity} of ${capacity} spaces taken). Choose another zone.`);
    this.zone = zone;
  }
}

export class TicketNotFoundError extends AppError {
  constructor(id) {
    super(String(id ?? '').trim() === '' ? 'No ticket number was given.' : `No ticket with number ${id} was found.`);
    this.id = id;
  }
}

export class StorageError extends AppError {}
