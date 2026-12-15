// Tests for the logic (rule-based) module.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { infer, decide, query, checkRules, RULES } from '../js/rules.js?v=5';

const stay = (over) => ({ zone: 'A', vehicle: 'Car', permit: false, minutes: 90, parked: false, ...over });

test('a normal stay gets the standard fee and no special facts', () => {
  const d = decide(stay());
  assert.equal(d.status, 'Standard fee');
  assert.equal(d.totalDue, 10);
  assert.deepEqual(d.facts, []);
});

test('grace period and permit both lead to free parking (two rules, one conclusion = OR)', () => {
  assert.equal(decide(stay({ minutes: 10 })).status, 'Free');
  assert.equal(decide(stay({ minutes: 500, zone: 'B', permit: true })).status, 'Free');
});

test('wrong zone: EV zone needs an electric vehicle, VIP needs a permit', () => {
  assert.equal(query(stay({ zone: 'EV', vehicle: 'Car' }), 'wrong_zone'), true);
  assert.equal(query(stay({ zone: 'EV', vehicle: 'Electric' }), 'wrong_zone'), false);
  assert.equal(query(stay({ zone: 'VIP' }), 'wrong_zone'), true);
  assert.equal(query(stay({ zone: 'VIP', permit: true }), 'wrong_zone'), false);
  const d = decide(stay({ zone: 'EV', vehicle: 'Car', minutes: 115, parked: true }));
  assert.equal(d.status, 'Fined');
  assert.equal(d.totalDue, 1012);
});

test('a permit holder is not fined for an overstay', () => {
  const { facts } = infer(stay({ minutes: 600, permit: true }));
  assert.equal(facts.has('overstayed'), true);
  assert.equal(facts.has('overstay_fine'), false);
});

test('tow risk needs a vehicle still parked far past its limit', () => {
  assert.equal(decide(stay({ minutes: 540, parked: true })).status, 'Tow risk');
  assert.equal(decide(stay({ minutes: 540, parked: false })).status, 'Fined');
  assert.equal(decide(stay({ minutes: 300, parked: true })).status, 'Fined');
});

test('every derived fact has a proof line', () => {
  const d = decide(stay({ minutes: 540, parked: true }));
  const facts = d.reasons.map((r) => r.fact);
  assert.deepEqual(facts, ['overstayed', 'long_overstay', 'still_parked', 'overstay_fine', 'tow_risk', 'needs_attention']);
  assert.match(d.reasons.find((r) => r.fact === 'tow_risk').why, /^Rule: tow_risk IF long_overstay AND still_parked AND not:permit_holder$/);
});

test('negation is only allowed on base facts', () => {
  assert.equal(checkRules(RULES), true);
  assert.throws(() => checkRules([{ then: 'x', if: ['not:wrong_zone'] }]), /not a base fact/);
});
