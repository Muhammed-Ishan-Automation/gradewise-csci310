// Tests for validation, the Student class and the StudentRepository.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Student, StudentRepository, MemoryStorage } from '../js/models.js';
import { validateStudent, isValidMark } from '../js/validation.js';
import { ValidationError, DuplicateStudentError, StudentNotFoundError, StorageError } from '../js/errors.js';
import { STORAGE_KEY } from '../js/config.js';

const valid = { id: 'aud30330', name: '  Muhammed   Ishan ', programme: 'Computer Science', coursework: '80', midterm: '70', final: '60', attendance: '90' };

test('isValidMark matches the brief\'s valid_mark rule', () => {
  assert.equal(isValidMark('75'), true);
  assert.equal(isValidMark(0), true);
  assert.equal(isValidMark(100), true);
  assert.equal(isValidMark(-1), false);
  assert.equal(isValidMark('101'), false);
  assert.equal(isValidMark('abc'), false);
  assert.equal(isValidMark(''), false);     // empty is not 0
  assert.equal(isValidMark('   '), false);
  assert.equal(isValidMark(null), false);
  assert.equal(isValidMark(true), false);
});

test('validation lists every problem with its field', () => {
  assert.deepEqual(validateStudent(valid), []);
  const errors = validateStudent({ id: '12', name: 'X', programme: 'Magic', coursework: '', midterm: '150', final: 'abc', attendance: '-5' });
  assert.deepEqual(errors.map((e) => e.field), ['id', 'name', 'programme', 'coursework', 'midterm', 'final', 'attendance']);
  assert.equal(validateStudent({ ...valid, name: 'R2-D2' })[0].field, 'name');
  assert.equal(validateStudent({ ...valid, id: '' })[0].message, 'Student ID is required.');
});

test('Student normalises input and computes its results', () => {
  const s = new Student(valid);
  assert.equal(s.id, 'AUD30330');
  assert.equal(s.name, 'Muhammed Ishan');
  assert.equal(s.total, 70);
  assert.equal(s.grade, 'Pass');
  assert.equal(s.passed, true);
  assert.throws(() => { s.final = 100; }, TypeError);   // frozen object
  const better = s.with({ final: 100 });
  assert.equal(better.total, 86);
  assert.equal(s.total, 70);                             // original unchanged
  assert.throws(() => new Student({ ...valid, coursework: 'x' }), ValidationError);
});

test('repository add, get, update, remove', () => {
  const repo = new StudentRepository(new MemoryStorage());
  repo.add(valid);
  assert.equal(repo.size, 1);
  assert.equal(repo.get('aud30330').name, 'Muhammed Ishan');
  assert.throws(() => repo.add(valid), DuplicateStudentError);
  const updated = repo.update('AUD30330', { final: 90, id: 'CHANGED1' });
  assert.equal(updated.id, 'AUD30330');                 // ID cannot change
  assert.equal(updated.total, 82);
  repo.remove('AUD30330');
  assert.equal(repo.size, 0);
  assert.throws(() => repo.get('AUD30330'), StudentNotFoundError);
  assert.throws(() => repo.remove('AUD30330'), StudentNotFoundError);
});

test('data is saved to storage and read back by a new repository', () => {
  const storage = new MemoryStorage();
  new StudentRepository(storage).add(valid);
  const again = new StudentRepository(storage);
  assert.equal(again.size, 1);
  assert.equal(again.get('AUD30330').total, 70);
});

test('all() returns a copy that cannot change the repository', () => {
  const repo = new StudentRepository(new MemoryStorage());
  repo.add(valid);
  repo.all().pop();
  assert.equal(repo.size, 1);
});

test('replaceAll is all-or-nothing', () => {
  const repo = new StudentRepository(new MemoryStorage());
  repo.add(valid);
  assert.throws(() => repo.replaceAll([{ ...valid, id: 'OK100' }, { ...valid, id: 'BAD' }]), /Record 2/);
  assert.equal(repo.size, 1);
  assert.equal(repo.has('AUD30330'), true);
  assert.throws(() => repo.replaceAll([valid, valid]), /appears twice/);
  assert.throws(() => repo.replaceAll({ not: 'a list' }), /list of students/);
});

test('damaged or invalid saved data is handled', () => {
  const broken = new MemoryStorage();
  broken.setItem(STORAGE_KEY, '{not json');
  assert.throws(() => new StudentRepository(broken), StorageError);

  const mixed = new MemoryStorage();
  mixed.setItem(STORAGE_KEY, JSON.stringify([valid, { id: 'x' }]));
  const repo = new StudentRepository(mixed);
  assert.equal(repo.size, 1);
  assert.equal(repo.skippedOnLoad, 1);
});

test('a storage failure becomes a friendly StorageError', () => {
  const full = new MemoryStorage();
  full.setItem = () => { throw new Error('QuotaExceededError'); };
  const repo = new StudentRepository(full);
  assert.throws(() => repo.add(valid), StorageError);
});
