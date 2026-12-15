// Tests for the object-oriented models and the validation rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ticket, TicketRepository, MemoryStorage, Clock } from '../js/models.js?v=4';
import { validateTicket, parseTime, formatTime } from '../js/validation.js?v=4';
import { ValidationError, AlreadyParkedError, ZoneFullError, DuplicateTicketError, TicketNotFoundError, StorageError } from '../js/errors.js?v=4';
import { SAMPLE_TICKETS } from '../js/seed.js?v=4';

const good = { id: 'PK2001', plate: 'd 48213', vehicle: 'Car', zone: 'A', entry: '8:05', exit: '', permit: false };

test('parseTime and formatTime', () => {
  assert.equal(parseTime('08:30'), 510);
  assert.equal(parseTime('8:30'), 510);
  assert.equal(parseTime('23:59'), 1439);
  for (const bad of ['24:00', '12:60', '8:5', 'ab:cd', '', ' :30', '123:00']) assert.equal(parseTime(bad), null, bad);
  // B12: a phone number pad has no ":" key, so digits alone and a dot also work.
  assert.equal(parseTime('1830'), 1110);
  assert.equal(parseTime('0830'), 510);
  assert.equal(parseTime('930'), 570);
  assert.equal(parseTime('18.30'), 1110);
  for (const bad of ['1280', '2400', '960', '18', '18300', '18.3', '18:30:00']) assert.equal(parseTime(bad), null, bad);
  assert.equal(formatTime(510), '08:30');
});

test('validation lists every problem at once', () => {
  const errors = validateTicket({ id: 'X1', plate: '', vehicle: 'Bus', zone: 'Z', entry: '25:00', exit: 'soon', permit: 'yes' });
  assert.deepEqual(errors.map((e) => e.field), ['id', 'plate', 'vehicle', 'zone', 'entry', 'exit', 'permit']);
});

test('exit must be after entry', () => {
  const errors = validateTicket({ ...good, entry: '10:00', exit: '09:30' });
  assert.deepEqual(errors.map((e) => e.field), ['exit']);
});

test('a Ticket tidies its data and is frozen', () => {
  const t = new Ticket(good);
  assert.equal(t.plate, 'D 48213');
  assert.equal(new Ticket({ ...good, plate: 'd48213' }).plate, 'D 48213');
  assert.equal(new Ticket({ ...good, entry: '0915' }).entry, '09:15'); // B12: stored as HH:MM
  assert.equal(t.entry, '08:05');
  assert.equal(t.parked, true);
  assert.equal(t.minutesAt('10:05'), 120);
  assert.throws(() => { t.zone = 'B'; }, TypeError);
  assert.throws(() => new Ticket({ ...good, plate: '!!' }), ValidationError);
});

test('repository gives out ticket numbers and saves to storage', () => {
  const storage = new MemoryStorage();
  const repo = new TicketRepository(storage);
  const t = repo.add({ ...good, id: '' });
  assert.equal(t.id, 'PK1001');
  assert.equal(repo.nextId(), 'PK1002');
  assert.equal(new TicketRepository(storage).size, 1);
});

test('one vehicle cannot be parked twice, and duplicate numbers are refused', () => {
  const repo = new TicketRepository(new MemoryStorage());
  repo.add(good);
  assert.throws(() => repo.add({ ...good, id: 'PK2002', plate: 'D48213' }), AlreadyParkedError);
  assert.throws(() => repo.add({ ...good, plate: 'K 1' }), DuplicateTicketError);
  // after check-out the same car can park again
  repo.checkOut('PK2001', '09:00');
  assert.equal(repo.add({ ...good, id: 'PK2002', entry: '09:30' }).id, 'PK2002');
});

test('a full zone refuses new vehicles', () => {
  const repo = new TicketRepository(new MemoryStorage());
  for (let i = 0; i < 6; i += 1) repo.add({ ...good, id: '', plate: `V ${i + 1}`, zone: 'VIP', permit: true });
  assert.throws(() => repo.add({ ...good, id: '', plate: 'V 7', zone: 'VIP', permit: true }), ZoneFullError);
});

test('check-out sets the exit time once', () => {
  const repo = new TicketRepository(new MemoryStorage());
  repo.replaceAll(SAMPLE_TICKETS);
  const t = repo.checkOut('PK1003', '18:00');
  assert.equal(t.exit, '18:00');
  assert.equal(t.at('18:00').status, 'Fined');
  assert.throws(() => repo.checkOut('PK1003', '18:30'), ValidationError);
  assert.throws(() => repo.get('PK9999'), TicketNotFoundError);
});

test('import checks every record first, so a bad file changes nothing', () => {
  const repo = new TicketRepository(new MemoryStorage());
  repo.replaceAll(SAMPLE_TICKETS);
  assert.throws(() => repo.replaceAll([SAMPLE_TICKETS[0], { ...SAMPLE_TICKETS[1], entry: '99:00' }]), /Record 2/);
  assert.throws(() => repo.replaceAll([SAMPLE_TICKETS[0], SAMPLE_TICKETS[0]]), /appears twice/);
  assert.equal(repo.size, 12);
});

test('damaged storage and invalid saved records', () => {
  const storage = new MemoryStorage();
  storage.setItem('parkwise.tickets.v1', '{not json');
  assert.throws(() => new TicketRepository(storage), StorageError);
  storage.setItem('parkwise.tickets.v1', JSON.stringify([SAMPLE_TICKETS[0], { id: 'bad' }]));
  const repo = new TicketRepository(storage);
  assert.equal(repo.size, 1);
  assert.equal(repo.skippedOnLoad, 1);
});

test('the demo clock keeps a valid time', () => {
  const clock = new Clock(new MemoryStorage());
  assert.equal(clock.time, '18:00');
  assert.equal(clock.set('9:15'), '09:15');
  assert.equal(clock.time, '09:15');
  assert.equal(clock.set('9.15'), '09:15'); // a dot works like a colon (B12)
  assert.throws(() => clock.set('9.5'), ValidationError);
  assert.equal(clock.set('1830'), '18:30'); // typed on a phone number pad (B12)
  assert.throws(() => clock.set('1280'), ValidationError);
});
