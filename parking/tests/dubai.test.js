// Tests for the Dubai calendar and peak pricing added on 15 December 2026:
// free Sundays, free public holidays, peak hours and the demo day.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ticket, TicketRepository, MemoryStorage, Clock } from '../js/models.js?v=6';
import { parseDate } from '../js/validation.js?v=6';
import { isPeak, rateAt, peakHours, parkingFee, weekdayOf, freeDayReason, summarise } from '../js/pricing.js?v=6';
import { decide } from '../js/rules.js?v=6';
import { Interpreter } from '../js/interpreter/interpreter.js?v=6';
import { DEFAULT_DATE, STORAGE_KEY } from '../js/config.js?v=6';
import { ValidationError } from '../js/errors.js?v=6';
import { SAMPLE_TICKETS } from '../js/seed.js?v=6';

const car = (id, plate, extra = {}) => ({ id, plate, vehicle: 'Car', zone: 'A', entry: '09:00', exit: '', permit: false, ...extra });
const sampleAt = (date) => SAMPLE_TICKETS.map((t) => new Ticket(t).at('18:00', date));

test('dates: ISO from a phone date picker and day-first UAE dates, real dates only', () => {
  assert.equal(parseDate('2026-12-24'), '2026-12-24');
  assert.equal(parseDate('24/12/2026'), '2026-12-24');
  assert.equal(parseDate(' 1.1.2027 '), '2027-01-01');
  assert.equal(parseDate('2028-02-29'), '2028-02-29'); // a leap year
  for (const bad of ['2026-02-29', '31/04/2026', '24/12/26', '2026-13-01', '', 'tomorrow', '2026-12-24-1']) {
    assert.equal(parseDate(bad), null, bad);
  }
  assert.equal(DEFAULT_DATE, '2026-12-24');
  assert.equal(weekdayOf('2026-12-24'), 'Thursday');
});

test('free days: Sundays and the public holidays, every other day is paid', () => {
  assert.equal(freeDayReason('2026-12-27'), 'Sunday');
  assert.equal(freeDayReason('2027-01-01'), "Public holiday (New Year's Day)");
  assert.equal(freeDayReason('2026-12-02'), 'Public holiday (Eid Al Etihad)');
  assert.equal(freeDayReason('2026-12-24'), null);
  assert.equal(freeDayReason('2026-12-26'), null); // Saturday is a paid day in Dubai
});

test('on a free day a stay costs nothing and is never an overstay, but a wrong-zone fine stays', () => {
  const sunday = new Ticket(car('PK2001', 'D 101', { entry: '07:00', exit: '20:00' })).at('18:00', '2026-12-27');
  assert.equal(sunday.paidMinutes, 0);
  assert.equal(sunday.fee, 0);
  assert.equal(sunday.fines, 0); // 13 hours in zone A would be an overstay on a paid day
  assert.equal(sunday.status, 'Free');
  assert.match(sunday.decision.advice, /Sunday: parking is free all day/);
  assert.ok(sunday.decision.facts.includes('free_day'));
  const evOnHoliday = new Ticket(car('PK2002', 'D 102', { zone: 'EV', entry: '10:00', exit: '11:00' })).at('18:00', '2027-01-01');
  assert.equal(evOnHoliday.fee, 0);
  assert.equal(evOnHoliday.fines, 1000);
  assert.match(evOnHoliday.decision.reasons.find((r) => r.fact === 'free_day').why, /New Year's Day/);
});

test('peak hours: 08:00 to 10:00 and 16:00 to 20:00 cost the peak rate', () => {
  assert.deepEqual([479, 480, 599, 600, 959, 960, 1199, 1200].map(isPeak), [false, true, true, false, false, true, true, false]);
  assert.deepEqual([rateAt('A', 510), rateAt('A', 720), rateAt('B', 1000), rateAt('B', null)], [6, 5, 4, 3]);
  // zone A from 08:30 for 95 minutes: 08:30 (peak) and 09:30 (peak) hours
  assert.equal(parkingFee({ zone: 'A', vehicle: 'Car', minutes: 95, paidMinutes: 95, paidFrom: 510 }), 12);
  // from 09:30: one peak hour (09:30) and one normal hour (10:30)
  assert.equal(parkingFee({ zone: 'A', vehicle: 'Car', minutes: 95, paidMinutes: 95, paidFrom: 570 }), 11);
  // without a start time the normal rate is used, as before
  assert.equal(parkingFee({ zone: 'A', vehicle: 'Car', minutes: 95 }), 10);
  const stay = { zone: 'B', vehicle: 'SUV', minutes: 555, paidMinutes: 525, paidFrom: 480 };
  assert.equal(peakHours(stay), 3);
  assert.ok(decide(stay).facts.includes('peak_hours'));
  assert.equal(peakHours({ ...stay, permit: true }), 3);
  assert.equal(decide({ ...stay, permit: true }).facts.includes('peak_hours'), false); // nothing to pay
});

test('the demo clock keeps a day: default Thursday 24 December, rejects a date that does not exist', () => {
  const storage = new MemoryStorage();
  const clock = new Clock(storage);
  assert.equal(clock.date, '2026-12-24');
  assert.equal(clock.setDate('27/12/2026'), '2026-12-27');
  assert.equal(new Clock(storage).date, '2026-12-27'); // kept in storage
  assert.throws(() => clock.setDate('30/02/2027'), (e) => e instanceof ValidationError && e.errors[0].field === 'date');
  assert.equal(clock.date, '2026-12-27');
});

test('the sample data on the demo day, on a Sunday and on New Year\'s Day', () => {
  const thursday = summarise(sampleAt('2026-12-24'));
  assert.deepEqual([thursday.revenue, thursday.owedNow], [1371.5, 1188]);
  const sunday = summarise(sampleAt('2026-12-27'));
  assert.deepEqual([sunday.revenue, sunday.fineRevenue, sunday.owedNow], [1000, 1000, 1000]); // only the wrong-zone fines
  assert.deepEqual(summarise(sampleAt('2027-01-01')), sunday);
  // a repository and clock set to a Sunday give the same numbers
  const storage = new MemoryStorage();
  const clock = new Clock(storage);
  clock.setDate('2026-12-27');
  clock.set('18:00');
  const repo = new TicketRepository(storage, STORAGE_KEY, clock);
  repo.replaceAll(SAMPLE_TICKETS);
  assert.equal(summarise(repo.all().map((t) => t.at(clock.time, clock.date))).revenue, 1000);
});

test('ParkScript: DAY, PEAK and FEE with an entry time', () => {
  const it = new Interpreter({ getStay: () => null, allStays: () => [], clockMinutes: () => 1080, demoDate: () => '2026-12-27' });
  const out = (text) => {
    const r = it.run(text);
    assert.equal(r.ok, true, `${text}: ${r.error}`);
    return r.output;
  };
  assert.equal(out('DAY()'), 'Sunday: free all day');
  assert.equal(out('DAY("2026-12-24")'), 'Thursday: paid day');
  assert.equal(out('DAY("01/01/2027")'), "Friday: free all day (New Year's Day)");
  assert.equal(out('PEAK(16:30)'), 'True');
  assert.equal(out('PEAK(10:00)'), 'False');
  assert.equal(out('FEE("A", 95, "Car", 08:30)'), '12');
  assert.equal(out('FEE("B", 555, "SUV", 07:30)'), '37.5'); // the same as ticket PK1002
  assert.match(it.run('DAY("2026-02-30")').error, /not a real date/);
  assert.match(it.run('DAY(5)').error, /date in quotes/);
});
