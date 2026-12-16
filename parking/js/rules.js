// rules.js — LOGIC (rule-based) style.
// Instead of writing if/else code for every case, we state FACTS about a stay
// and RULES of the form "conclusion IF condition1 AND condition2".
// A small inference engine applies the rules until nothing new can be derived
// (forward chaining), and it remembers which rule proved each conclusion.
// This mirrors a Prolog program such as:
//     wrong_zone(T) :- ev_zone(T), \+ electric_vehicle(T).
//     wrong_zone(T) :- vip_zone(T), \+ permit_holder(T).
//     tow_risk(T)   :- long_overstay(T), still_parked(T), \+ permit_holder(T).

import { ZONES, GRACE_MINUTES, TOW_AFTER_MINUTES } from './config.js?v=8';
import { parkingFee, finesFor, totalFines, round2, chargedMinutes, peakHours } from './pricing.js?v=8';

// Base facts are read directly from a stay:
// { zone, vehicle, permit, minutes, parked }, and for a saved ticket also
// paidMinutes, paidFrom and freeDay. A reason can be a function of the stay.
export const BASE_FACTS = Object.freeze([
  { fact: 'within_grace', test: (s) => s.minutes <= GRACE_MINUTES, because: `Stay is ${GRACE_MINUTES} minutes or less.` },
  { fact: 'permit_holder', test: (s) => s.permit === true, because: 'The vehicle has a parking permit.' },
  { fact: 'electric_vehicle', test: (s) => s.vehicle === 'Electric', because: 'The vehicle is electric.' },
  { fact: 'ev_zone', test: (s) => ZONES[s.zone].evOnly, because: 'Zone EV is for electric vehicles only.' },
  { fact: 'vip_zone', test: (s) => ZONES[s.zone].permitOnly, because: 'Zone VIP is for permit holders only.' },
  { fact: 'free_day', test: (s) => Boolean(s.freeDay), because: (s) => `${s.freeDay}: public parking in Dubai is free all day.` },
  { fact: 'outside_paid_hours', test: (s) => !s.freeDay && s.minutes > GRACE_MINUTES && chargedMinutes(s) <= GRACE_MINUTES, because: `No more than ${GRACE_MINUTES} minutes of the stay were in paid hours (08:00 to 22:00).` },
  { fact: 'overstayed', test: (s) => chargedMinutes(s) > ZONES[s.zone].maxMinutes, because: 'Time in paid hours is longer than the zone\'s time limit.' },
  { fact: 'long_overstay', test: (s) => chargedMinutes(s) > ZONES[s.zone].maxMinutes + TOW_AFTER_MINUTES, because: `Time in paid hours is more than ${TOW_AFTER_MINUTES / 60} hours past the zone's time limit.` },
  { fact: 'peak_hours', test: (s) => !s.permit && peakHours(s) > 0, because: (s) => `${peakHours(s)} of the charged hours started in peak time (08:00 to 10:00 or 16:00 to 20:00), so they cost the peak rate.` },
  { fact: 'still_parked', test: (s) => s.parked === true, because: 'The vehicle has not left yet.' },
]);

// Rules derive new facts. "not:x" means "x is not a base fact" (negation as
// failure). Negation is allowed on base facts only, so the order in which the
// rules fire can never change the result.
// Two rules with the same conclusion work like OR (like two Prolog clauses).
export const RULES = Object.freeze([
  { then: 'free_parking', if: ['within_grace'] },
  { then: 'free_parking', if: ['permit_holder'] },
  { then: 'free_parking', if: ['outside_paid_hours'] },
  { then: 'free_parking', if: ['free_day'] },
  { then: 'wrong_zone', if: ['ev_zone', 'not:electric_vehicle'] },
  { then: 'wrong_zone', if: ['vip_zone', 'not:permit_holder'] },
  { then: 'wrong_zone_fine', if: ['wrong_zone'] },
  { then: 'overstay_fine', if: ['overstayed', 'not:permit_holder'] },
  { then: 'tow_risk', if: ['long_overstay', 'still_parked', 'not:permit_holder'] },
  { then: 'tow_risk', if: ['wrong_zone', 'overstayed', 'still_parked'] },
  { then: 'needs_attention', if: ['overstay_fine'] },
  { then: 'needs_attention', if: ['wrong_zone_fine'] },
]);

export const FACT_LABELS = Object.freeze({
  within_grace: 'Inside the free grace period',
  outside_paid_hours: 'Outside paid hours',
  free_day: 'Free day',
  peak_hours: 'Charged at the peak rate',
  permit_holder: 'Permit holder',
  electric_vehicle: 'Electric vehicle',
  ev_zone: 'Parked in the EV charging zone',
  vip_zone: 'Parked in the reserved zone',
  overstayed: 'Over the time limit',
  long_overstay: 'Far over the time limit',
  still_parked: 'Still parked',
  free_parking: 'Parks for free',
  wrong_zone: 'Wrong zone for this vehicle',
  wrong_zone_fine: 'Wrong-zone fine applies',
  overstay_fine: 'Overstay fine applies',
  tow_risk: 'Can be towed',
  needs_attention: 'Needs attention from staff',
});

const BASE_NAMES = new Set(BASE_FACTS.map((b) => b.fact));

const holds = (condition, facts) =>
  condition.startsWith('not:') ? !facts.has(condition.slice(4)) : facts.has(condition);

export function checkRules(rules = RULES) {
  for (const rule of rules) {
    for (const condition of rule.if) {
      if (condition.startsWith('not:') && !BASE_NAMES.has(condition.slice(4))) {
        throw new Error(`Rule for "${rule.then}" negates "${condition.slice(4)}", which is not a base fact.`);
      }
    }
  }
  return true;
}

// Forward chaining: keep applying rules until no rule adds a new fact.
export function infer(stay, rules = RULES, baseFacts = BASE_FACTS) {
  const facts = new Set();
  const proof = new Map(); // fact -> explanation

  for (const base of baseFacts) {
    if (base.test(stay)) {
      facts.add(base.fact);
      proof.set(base.fact, typeof base.because === 'function' ? base.because(stay) : base.because);
    }
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const rule of rules) {
      if (facts.has(rule.then)) continue;
      if (rule.if.every((condition) => holds(condition, facts))) {
        facts.add(rule.then);
        proof.set(rule.then, `Rule: ${rule.then} IF ${rule.if.join(' AND ')}`);
        changed = true;
      }
    }
  }
  return { facts, proof };
}

// Ask one question, like a Prolog query ?- tow_risk(ticket).
export const query = (stay, goal) => infer(stay).facts.has(goal);

// Turn the derived facts into a status, the money owed and a piece of advice.
export function decide(stay) {
  const { facts, proof } = infer(stay);
  const fee = parkingFee(stay);
  const fineList = finesFor(facts);
  const fines = totalFines(facts);
  const totalDue = round2(fee + fines);

  let status;
  let advice;
  if (facts.has('tow_risk')) {
    status = 'Tow risk';
    // (Fix for bug B8: the old advice always said "far past its time limit",
    // even when the second tow rule, wrong zone + overstayed, was the reason.)
    advice = facts.has('long_overstay') && !facts.has('permit_holder')
      ? 'The vehicle is far past its time limit. Contact the owner, then arrange towing if it is not moved.'
      : 'The vehicle is past the time limit in a zone it may not use. Contact the owner, then arrange towing if it is not moved.';
  } else if (facts.has('needs_attention')) {
    status = 'Fined';
    advice = stay.parked
      ? 'A fine will be added at the exit. Warn the driver if possible.'
      : 'A fine was added to this stay at the exit.';
  } else if (facts.has('free_parking')) {
    status = 'Free';
    advice = facts.has('permit_holder')
      ? 'Permit holder: no parking fee.'
      : facts.has('free_day')
        ? `${stay.freeDay}: parking is free all day.`
        : facts.has('within_grace')
          ? 'Short stay inside the grace period: no parking fee.'
          : 'Parked outside paid hours (08:00 to 22:00): no parking fee.';
  } else {
    status = 'Standard fee';
    advice = stay.parked ? 'Normal stay. The fee is paid at the exit.' : 'Normal stay, paid at the exit.';
  }
  if (facts.has('wrong_zone') && !advice.includes('may not use')) advice += ' This vehicle should not use this zone.';

  return {
    status,
    advice,
    fee,
    fines,
    fineList,
    totalDue,
    facts: [...facts],
    reasons: [...proof.entries()].map(([fact, why]) => ({ fact, label: FACT_LABELS[fact] ?? fact, why })),
  };
}
