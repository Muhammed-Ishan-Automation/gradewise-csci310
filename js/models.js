// models.js — OBJECT-ORIENTED style.
// A Student object keeps its data together with the behaviour that belongs to
// it (total, grade, passed). A StudentRepository object hides how records are
// stored: the pages only call add(), update(), remove() and all().

import { PASS_MARK, STORAGE_KEY } from './config.js';
import { weightedTotal, gradeFor } from './stats.js';
import { validateStudent } from './validation.js';
import {
  ValidationError,
  DuplicateStudentError,
  StudentNotFoundError,
  StorageError,
} from './errors.js';

export class Student {
  constructor(data) {
    const errors = validateStudent(data);
    if (errors.length > 0) throw new ValidationError(errors);

    this.id = String(data.id).trim().toUpperCase();
    this.name = String(data.name).trim().replace(/\s+/g, ' ');
    this.programme = data.programme;
    this.coursework = Number(data.coursework);
    this.midterm = Number(data.midterm);
    this.final = Number(data.final);
    this.attendance = Number(data.attendance);
    Object.freeze(this); // a Student cannot be changed after it is created
  }

  get total() {
    return weightedTotal(this);
  }

  get grade() {
    return gradeFor(this.total);
  }

  get passed() {
    return this.total >= PASS_MARK;
  }

  // A new Student with some fields changed (the original is left untouched).
  with(changes) {
    return new Student({ ...this.toJSON(), ...changes });
  }

  toJSON() {
    return {
      id: this.id,
      name: this.name,
      programme: this.programme,
      coursework: this.coursework,
      midterm: this.midterm,
      final: this.final,
      attendance: this.attendance,
    };
  }

  static fromJSON(obj) {
    return new Student(obj);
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

export class StudentRepository {
  #storage;
  #key;
  #students = new Map(); // id -> Student
  #skipped = 0;          // records found in storage that failed validation

  constructor(storage, key = STORAGE_KEY) {
    this.#storage = storage;
    this.#key = key;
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
        const student = Student.fromJSON(item);
        this.#students.set(student.id, student);
      } catch {
        this.#skipped += 1;
      }
    }
  }

  #save() {
    const json = JSON.stringify(this.all());
    try {
      this.#storage.setItem(this.#key, json);
    } catch {
      throw new StorageError('The browser refused to save the data (storage may be full or blocked).');
    }
  }

  get size() {
    return this.#students.size;
  }

  get skippedOnLoad() {
    return this.#skipped;
  }

  all() {
    return [...this.#students.values()]; // a copy, so callers cannot change the map
  }

  has(id) {
    return this.#students.has(String(id).trim().toUpperCase());
  }

  get(id) {
    const key = String(id).trim().toUpperCase();
    const student = this.#students.get(key);
    if (!student) throw new StudentNotFoundError(key);
    return student;
  }

  add(student) {
    if (!(student instanceof Student)) student = new Student(student);
    if (this.#students.has(student.id)) throw new DuplicateStudentError(student.id);
    this.#students.set(student.id, student);
    this.#save();
    return student;
  }

  update(id, changes) {
    const current = this.get(id);
    const updated = current.with({ ...changes, id: current.id }); // the ID never changes
    this.#students.set(updated.id, updated);
    this.#save();
    return updated;
  }

  remove(id) {
    const student = this.get(id);
    this.#students.delete(student.id);
    this.#save();
    return student;
  }

  // Replace every record (used by Import and Reset). All records are checked
  // first, so a bad file changes nothing.
  replaceAll(items) {
    if (!Array.isArray(items)) {
      throw new ValidationError([{ field: 'file', message: 'The file must contain a list of students.' }]);
    }
    const next = new Map();
    items.forEach((item, index) => {
      let student;
      try {
        student = item instanceof Student ? item : Student.fromJSON(item);
      } catch (err) {
        const detail = err instanceof ValidationError ? err.message : 'It is not a valid student record.';
        throw new ValidationError([{ field: 'file', message: `Record ${index + 1}: ${detail}` }]);
      }
      if (next.has(student.id)) {
        throw new ValidationError([{ field: 'file', message: `Record ${index + 1}: ID ${student.id} appears twice.` }]);
      }
      next.set(student.id, student);
    });
    this.#students = next;
    this.#save();
  }
}
