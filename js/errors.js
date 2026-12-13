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

export class DuplicateStudentError extends AppError {
  constructor(id) {
    super(`A student with ID ${id} already exists. Use Edit to change their record.`);
    this.id = id;
  }
}

export class StudentNotFoundError extends AppError {
  constructor(id) {
    super(`No student with ID ${id} was found.`);
    this.id = id;
  }
}

export class StorageError extends AppError {}
