// Tests for the functional pricing module.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  billableHours, parkingFee, minutesOver, finesFor, totalFines, occupancy, summarise,
  filterAndSort, pipe, allOf, round2,
} from '../js/pricing.js?v=3';
import { Ticket } from '../js/models.js?v=3';
import { SAMPLE_TICKETS } from '../js/seed.js?v=3';

const stays = SAMPLE_TICKETS.map((t) => new Ticket(t).at('18:00'));

test('the first 15 minutes are free, then every started hour counts', () => {
  assert.equal(billableHours(0), 0);
  assert.equal(billableHours(15), 0);
  assert.equal(billableHours(16), 1);
  assert.equal(billableHours(60), 1);
  assert.equal(billableHours(61), 2);
});

test('fee uses zone rate, vehicle factor, permit and the daily cap', () => {
  assert.equal(parkingFee({ zone: 'A', vehicle: 'Car', minutes: 95 }), 10);
  assert.equal(parkingFee({ zone: 'A', vehicle: 'SUV', minutes: 95 }), 12.5);
  assert.equal(parkingFee({ zone: 'B', vehicle: 'Motorbike', minutes: 20 }), 1.5);
  assert.equal(parkingFee({ zone: 'A', vehicle: 'Car', minutes: 600, permit: true }), 0);
  assert.equal(parkingFee({ zone: 'A', vehicle: 'SUV', minutes: 690 }), 60); // 75 capped to 60
});

test('minutes over the limit and fines from facts', () => {
  assert.equal(minutesOver('A', 300), 60);
  assert.equal(minutesOver('B', 300), 0);
  assert.deepEqual(finesFor(new Set(['overstay_fine', 'still_parked'])), [{ fact: 'overstay_fine', amount: 100 }]);
  assert.equal(totalFines(new Set(['overstay_fine', 'wrong_zone_fine'])), 1100);
});

test('occupancy counts only vehicles still parked', () => {
  const zones = occupancy(stays);
  const ev = zones.find((z) => z.code === 'EV');
  assert.deepEqual([ev.used, ev.capacity, ev.free], [1, 8, 7]);
  assert.equal(zones.reduce((n, z) => n + z.used, 0), 4);
});

test('summary of the sample data at 18:00', () => {
  const s = summarise(stays);
  assert.equal(s.count, 12);
  assert.equal(s.parked, 4);
  assert.equal(s.revenue, 1366.75);
  assert.equal(s.fineRevenue, 1200);
  assert.equal(s.owedNow, 1182.5);
});

test('filterAndSort filters by every criterion and does not change its input', () => {
  const before = stays.map((s) => s.id);
  const parkedA = filterAndSort(stays, { zone: 'A', state: 'parked' });
  assert.deepEqual(parkedA.map((s) => s.id), ['PK1003']);
  const byPlate = filterAndSort(stays, { query: 'd48213' });
  assert.deepEqual(byPlate.map((s) => s.id), ['PK1001']);
  const fined = filterAndSort(stays, { status: 'Fined', sortKey: 'totalDue', sortDir: 'desc' });
  assert.deepEqual(fined.map((s) => s.id), ['PK1008', 'PK1006', 'PK1012', 'PK1010']);
  assert.deepEqual(stays.map((s) => s.id), before);
});

test('pipe, allOf and round2 helpers', () => {
  assert.equal(pipe((x) => x + 1, (x) => x * 2)(3), 8);
  assert.equal(allOf((x) => x > 1, (x) => x < 5)(3), true);
  assert.equal(allOf((x) => x > 1, (x) => x < 5)(7), false);
  assert.equal(round2(1.005), 1.01);
});
