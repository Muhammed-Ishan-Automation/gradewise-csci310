// Tests for the bugs found in the engineering review on 14 December 2026
// (B1 to B11) and in the phone and Dubai-rules review on 15 December (B13 on).
// Each test is named after the bug number in docs/TESTING.md and failed before its fix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Ticket, TicketRepository, MemoryStorage, Clock, latestParked } from '../js/models.js?v=8';
import { validateTicket, normalisePlate } from '../js/validation.js?v=8';
import { isCapped, parkingFee, paidMinutesBetween } from '../js/pricing.js?v=8';
import { decide } from '../js/rules.js?v=8';
import { Interpreter, MAX_INPUT_LENGTH } from '../js/interpreter/interpreter.js?v=8';
import { BUILTINS } from '../js/interpreter/builtins.js?v=8';
import { STORAGE_KEY, CLOCK_KEY, WRONG_ZONE_FINE } from '../js/config.js?v=8';
import { ValidationError, StorageError, TicketNotFoundError } from '../js/errors.js?v=8';
import { SAMPLE_TICKETS } from '../js/seed.js?v=8';

const car = (id, plate, extra = {}) => ({ id, plate, vehicle: 'Car', zone: 'A', entry: '09:00', exit: '', permit: false, ...extra });

// A repository that shares its storage with a clock, as the pages use it.
function setup(clockTime = '18:00') {
  const storage = new MemoryStorage();
  const clock = new Clock(storage);
  clock.set(clockTime);
  return { storage, clock, repo: new TicketRepository(storage, STORAGE_KEY, clock) };
}

test('B1: the clock cannot go back before a vehicle that is still parked came in', () => {
  const { repo, clock } = setup('18:00');
  repo.replaceAll(SAMPLE_TICKETS);
  const last = latestParked(repo.all());
  assert.equal(last.id, 'PK1011'); // came in at 17:40 and has not left
  assert.throws(() => clock.set('10:00', repo.all()), (err) => err instanceof ValidationError && /17:40/.test(err.message));
  assert.equal(clock.time, '18:00'); // unchanged
  assert.equal(clock.set('17:40', repo.all()), '17:40'); // the same minute is fine
  assert.equal(clock.set('06:00', []), '06:00'); // nothing parked: any time is fine
});

test('B1: a vehicle that is still parked cannot come in after the clock', () => {
  const { repo } = setup('12:00');
  assert.throws(() => repo.add(car('PK2001', 'D 101', { entry: '13:00' })), (err) => err instanceof ValidationError && err.errors[0].field === 'entry');
  assert.equal(repo.size, 0);
  // the same stay with an exit time is a finished stay, so it is allowed
  assert.equal(repo.add(car('PK2001', 'D 101', { entry: '13:00', exit: '14:00' })).exit, '14:00');
  // and a vehicle that came in before the clock is fine
  assert.equal(repo.add(car('PK2002', 'D 102', { entry: '11:00' })).minutesAt('12:00'), 60);
});

test('B2: an imported file cannot park the same plate twice', () => {
  const { repo } = setup();
  repo.replaceAll(SAMPLE_TICKETS);
  const bad = [car('PK2001', 'D 101'), car('PK2002', 'd101', { zone: 'B' })];
  assert.throws(() => repo.replaceAll(bad), (err) => err instanceof ValidationError && /Record 2/.test(err.message) && /already parked/.test(err.message));
  assert.equal(repo.size, SAMPLE_TICKETS.length); // nothing was changed
});

test('B2: an imported file cannot put more vehicles in a zone than it has spaces', () => {
  const { repo } = setup();
  const nine = Array.from({ length: 9 }, (_, i) => car(`PK${2001 + i}`, `EV ${101 + i}`, { vehicle: 'Electric', zone: 'EV' }));
  assert.throws(() => repo.replaceAll(nine), (err) => err instanceof ValidationError && /Record 9/.test(err.message) && /full/.test(err.message));
  repo.replaceAll(nine.slice(0, 8)); // eight spaces is exactly full, which is allowed
  assert.equal(repo.size, 8);
});

test('B2: an imported file cannot hold a parked vehicle that came in after the clock', () => {
  const { repo } = setup('10:00');
  assert.throws(() => repo.replaceAll([car('PK2001', 'D 101', { entry: '11:00' })]), /Record 1: Entry time 11:00 is later than the clock/);
});

test('B3: when saving fails, the data in memory stays as it was', () => {
  class FullStorage extends MemoryStorage {
    full = false;
    setItem(key, value) {
      if (this.full) throw new Error('QuotaExceededError');
      super.setItem(key, value);
    }
  }
  const storage = new FullStorage();
  const repo = new TicketRepository(storage);
  repo.add(car('PK2001', 'D 101'));
  storage.full = true;
  assert.throws(() => repo.add(car('PK2002', 'D 102')), StorageError);
  assert.throws(() => repo.update('PK2001', { exit: '10:00' }), StorageError);
  assert.throws(() => repo.remove('PK2001'), StorageError);
  assert.throws(() => repo.replaceAll([]), StorageError);
  // memory still matches what is saved: one ticket, still parked
  assert.equal(repo.size, 1);
  assert.equal(repo.get('PK2001').parked, true);
  assert.equal(JSON.parse(storage.getItem(STORAGE_KEY)).length, 1);
});

test('B4: ticket numbers keep working after PK9999', () => {
  const repo = new TicketRepository(new MemoryStorage());
  repo.add(car('PK9999', 'D 101'));
  assert.equal(repo.nextId(), 'PK10000');
  assert.equal(repo.add(car('', 'D 102')).id, 'PK10000');
  assert.deepEqual(validateTicket(car('PK999', 'D 1')).map((e) => e.field), ['id']); // still at least 4 digits
  assert.deepEqual(validateTicket(car('PK1234567', 'D 1')).map((e) => e.field), ['id']); // and at most 6
});

test('B5: very long or very deeply nested input gives a clear error, not an internal error', () => {
  const it = new Interpreter();
  const inputs = [
    `${'1+'.repeat(6000)}1`,
    `${'-'.repeat(20000)}1`,
    `${'NOT '.repeat(6000)}TRUE`,
    `${'('.repeat(3000)}1${')'.repeat(3000)}`,
  ];
  for (const text of inputs) {
    const result = it.run(text);
    assert.equal(result.ok, false);
    assert.match(result.error, /too long/);
    assert.doesNotMatch(result.error, /Internal error/);
  }
  // input up to the limit still works, even nested
  const nested = `${'('.repeat(200)}1${')'.repeat(200)}`;
  assert.ok(nested.length <= MAX_INPUT_LENGTH);
  assert.equal(it.run(nested).output, '1');
  assert.equal(it.run(`${'-'.repeat(MAX_INPUT_LENGTH - 1)}1`).ok, true);
});

test('B6: the clock always shows two-digit hours', () => {
  const storage = new MemoryStorage();
  storage.setItem(CLOCK_KEY, '9:05'); // saved by hand or by an older version
  assert.equal(new Clock(storage).time, '09:05');
  storage.setItem(CLOCK_KEY, 'rubbish');
  assert.equal(new Clock(storage).time, '18:00');
});

test('B7: "capped" only when the cap actually lowered the fee', () => {
  const exactly60 = { zone: 'VIP', vehicle: 'Car', minutes: 360, permit: false }; // 6 h × AED 10 = 60
  assert.equal(parkingFee(exactly60), 60);
  assert.equal(isCapped(exactly60), false);
  const over = { zone: 'VIP', vehicle: 'Car', minutes: 420, permit: false }; // 7 h × AED 10 = 70 -> 60
  assert.equal(parkingFee(over), 60);
  assert.equal(isCapped(over), true);
  assert.equal(isCapped({ ...over, permit: true }), false);
});

test('B8: tow-risk advice matches the rule that fired', () => {
  // a car in the EV zone, 10 minutes over the limit: tow risk because of the wrong zone
  const wrongZone = decide({ zone: 'EV', vehicle: 'Car', minutes: 190, permit: false, parked: true });
  assert.equal(wrongZone.status, 'Tow risk');
  assert.doesNotMatch(wrongZone.advice, /far past/);
  assert.match(wrongZone.advice, /zone it may not use/);
  // a car in zone A, more than two hours over: tow risk because of the long overstay
  const longStay = decide({ zone: 'A', vehicle: 'Car', minutes: 400, permit: false, parked: true });
  assert.equal(longStay.status, 'Tow risk');
  assert.match(longStay.advice, /far past its time limit/);
});

test('B10: looking up an empty ticket number says that no number was given', () => {
  const repo = new TicketRepository(new MemoryStorage());
  assert.throws(() => repo.get('  '), (err) => err instanceof TicketNotFoundError && err.message === 'No ticket number was given.');
  assert.equal(new Interpreter({ getStay: (id) => repo.get(id).at('18:00') }).run('STATUS("")').error, 'STATUS: No ticket number was given.');
});

test('B11: a ticket number saved twice keeps the first copy and counts the second as skipped', () => {
  const storage = new MemoryStorage();
  storage.setItem(STORAGE_KEY, JSON.stringify([car('PK2001', 'D 101'), car('PK2001', 'D 999')]));
  const repo = new TicketRepository(storage);
  assert.equal(repo.size, 1);
  assert.equal(repo.get('PK2001').plate, 'D 101');
  assert.equal(repo.skippedOnLoad, 1);
});

test('the sample data is consistent with the default clock', () => {
  const { repo } = setup('18:00');
  repo.replaceAll(SAMPLE_TICKETS); // would throw if a parked sample came in after 18:00
  for (const t of repo.all()) assert.ok(new Ticket(t).minutesAt('18:00') >= 0);
});

test('B13: every page and module asks for the same version, so phones do not mix old and new code', () => {
  const root = new URL('../', import.meta.url);
  const files = [
    ...readdirSync(root).filter((f) => f.endsWith('.html')),
    ...['js', 'js/pages', 'js/interpreter'].flatMap((dir) => readdirSync(new URL(`${dir}/`, root)).filter((f) => f.endsWith('.js')).map((f) => `${dir}/${f}`)),
  ];
  const versions = new Set();
  for (const file of files) {
    const text = readFileSync(new URL(file, root), 'utf8');
    for (const [, target, version] of text.matchAll(/(?:from '|src="|href=")(\.{0,2}\/?[\w./-]+\.(?:js|css))(\?v=\d+)?['"]/g)) {
      assert.ok(version, `${file} loads ${target} without a version`);
      versions.add(version);
    }
  }
  assert.equal(versions.size, 1, `more than one version in use: ${[...versions].join(', ')}`);
});

test('B14: only time inside paid hours (08:00 to 22:00) is charged and counted', () => {
  // PK1002, an SUV in zone B from 07:30 to 16:45: the 30 minutes before 08:00 are free
  const early = new Ticket(SAMPLE_TICKETS[1]).at('18:00');
  assert.equal(early.minutes, 555);
  assert.equal(early.paidMinutes, 525);
  // 9 h, not 10: 08:00, 09:00 and 16:00 at the AED 4 peak rate, six at AED 3, × 1.25
  assert.equal(early.fee, 37.5);
  // a stay only at night is free and is not an overstay
  const night = new Ticket(car('PK2001', 'D 101', { entry: '22:10', exit: '23:55' })).at('18:00');
  assert.equal(night.fee, 0);
  assert.equal(night.status, 'Free');
  assert.match(night.decision.advice, /outside paid hours/);
  // 18:00 to 23:59 in zone A has 4 paid hours: at the limit, so no overstay fine
  // (18:00 and 19:00 are peak hours at AED 6, 20:00 and 21:00 cost AED 5)
  const evening = new Ticket(car('PK2002', 'D 102', { entry: '18:00', exit: '23:59' })).at('18:00');
  assert.equal(evening.fines, 0);
  assert.equal(evening.fee, 22);
  // 07:50 to 08:10 has 10 paid minutes, inside the grace period
  assert.equal(paidMinutesBetween(470, 490), 10);
  assert.equal(new Ticket(car('PK2003', 'D 103', { entry: '07:50', exit: '08:10' })).at('18:00').fee, 0);
  // the ParkScript command gives the same paid minutes
  assert.equal(new Interpreter().run('PAIDTIME(07:30, 16:45)').output, '525');
});

test('B15: the wrong-zone fine is the RTA amount for a reserved or EV space (AED 1,000)', () => {
  assert.equal(WRONG_ZONE_FINE, 1000);
  assert.equal(decide({ zone: 'EV', vehicle: 'Car', minutes: 60, permit: false, parked: false }).fines, 1000);
  assert.equal(decide({ zone: 'VIP', vehicle: 'SUV', minutes: 70, permit: false, parked: false }).totalDue, 1025);
  assert.match(BUILTINS.FINE.help, /1000 for the wrong zone/);
});

test('B16: plates follow UAE codes: 1 or 2 letters (Dubai) or a 1 or 2 digit code', () => {
  const plateError = (plate) => validateTicket(car('PK2001', plate)).find((e) => e.field === 'plate');
  for (const ok of ['D 48213', 'AA 123', 'd48213', '1 23456', '50 1']) assert.equal(plateError(ok), undefined, ok);
  for (const bad of ['ABC 123', '123456', 'D 123456', 'D', '1-2345']) assert.ok(plateError(bad), bad);
  assert.equal(normalisePlate(' aa123 '), 'AA 123');
  assert.equal(normalisePlate('1  23456'), '1 23456');
});

test('B17: curly quotes typed on a phone work in ParkScript', () => {
  const it = new Interpreter();
  assert.equal(it.run('FEE(\u201CA\u201D, 95, \u201CSUV\u201D)').output, '12.5');
  assert.equal(it.run('fee(\u201Eev\u201D, 60)').output, '6');
});

test('B18: a parse error names the real mistake, not a missing bracket', () => {
  const error = (text) => new Interpreter().run(text).error;
  assert.match(error('FEE("A" 90)'), /Expected "," or "\)" after argument 1 of FEE\(\.\.\.\), but found "90"/);
  assert.match(error('FEE("A", stay = 90)'), /Use == to compare inside FEE/);
  assert.match(error('stay = 90'), /Use == to compare\. To store a value, write LET/);
  assert.equal(error('FEE "A"'), 'Unexpected "A" after FEE. If FEE is a command, put its arguments in brackets: FEE(...).');
  assert.match(error('+5'), /"\+" needs a value on both sides/);
  assert.match(error('FEE("A", )'), /Remove the extra ","/);
  assert.match(error('LET x == 5'), /Use a single "=" to store a value/);
  // a bracket that really is missing still says so
  assert.match(error('FEE("A", 90'), /Missing "\)" to close FEE\(/);
});
