// analyzer.js — Analyzer page: rule-engine decision, the facts behind it, and a what-if price check.

import { getRepository, getClock, stayOf, longDate, startPage, showMessage, hideMessage, escapeHtml, aed, duration, statusBadge, stateBadge } from './common.js?v=7';
import { ZONES, VEHICLES, VEHICLE_TYPES, GRACE_MINUTES, PAID_FROM, PAID_UNTIL } from '../config.js?v=7';
import { chargedHours, chargedMinutes, minutesOver, isCapped, peakHours } from '../pricing.js?v=7';
import { parseTime, formatTime } from '../validation.js?v=7';
import { decide } from '../rules.js?v=7';

function priceLines(stay, decision) {
  const zone = ZONES[stay.zone];
  const hours = chargedHours(stay);
  const peak = peakHours(stay);
  const factor = `× ${VEHICLES[stay.vehicle]} (${escapeHtml(stay.vehicle)})`;
  const hourText = peak === 0
    ? `${hours} h × ${aed(zone.rate)} ${factor}`
    : hours === peak
      ? `${peak} peak h × ${aed(zone.peakRate)} ${factor}`
      : `(${peak} peak h × ${aed(zone.peakRate)} + ${hours - peak} h × ${aed(zone.rate)}) ${factor}`;
  const freeText = stay.freeDay
    ? `${escapeHtml(stay.freeDay)}: free all day`
    : stay.minutes <= GRACE_MINUTES ? `Inside the ${GRACE_MINUTES}-minute grace period` : 'Outside paid hours (08:00 to 22:00)';
  const feeLine = stay.permit
    ? '<li><span>Permit holder</span><span>AED 0</span></li>'
    : hours === 0
      ? `<li><span>${freeText}</span><span>AED 0</span></li>`
      : `<li><span>${hourText}${isCapped(stay) ? ', capped' : ''}</span><span>${aed(decision.fee)}</span></li>`;
  const fineLines = decision.fineList
    .map((f) => `<li><span>${f.fact === 'overstay_fine' ? `Overstay fine (${duration(minutesOver(stay.zone, chargedMinutes(stay)))} over)` : 'Wrong-zone fine'}</span><span>${aed(f.amount)}</span></li>`)
    .join('');
  return `${feeLine}${fineLines}<li><strong>${stay.parked ? 'Owed so far' : 'Total paid'}</strong><strong>${aed(decision.totalDue)}</strong></li>`;
}

function renderReport(ticket) {
  const report = document.getElementById('report');
  if (!ticket) {
    report.innerHTML = '';
    return;
  }
  const stay = stayOf(ticket);
  const d = stay.decision;
  const zone = ZONES[stay.zone];

  report.innerHTML = `
    <section class="card">
      <h2>${escapeHtml(stay.plate)} <span class="muted">(${escapeHtml(stay.id)})</span></h2>
      <p class="muted" style="margin-top:-0.5rem">${escapeHtml(stay.vehicle)}${stay.permit ? ' with permit' : ''} · zone ${escapeHtml(stay.zone)} (${escapeHtml(zone.name)}, limit ${duration(zone.maxMinutes)})</p>
      <p class="muted" style="margin:0">${escapeHtml(longDate(stay.date))}${stay.freeDay ? ' · parking is free all day' : ''}</p>
      <p>In at <strong>${escapeHtml(stay.entry)}</strong> · ${stay.parked ? `${stateBadge(true)} at ${escapeHtml(getClock().time)}` : `out at <strong>${escapeHtml(stay.exit)}</strong>`} · stay <strong>${duration(stay.minutes)}</strong>${!stay.freeDay && stay.paidMinutes !== stay.minutes ? ` (${duration(stay.paidMinutes)} in paid hours)` : ''}</p>
      <ul class="plain-list">${priceLines(stay, d)}</ul>
      <p style="margin-bottom:0.2rem">Decision</p>
      <p class="decision">${statusBadge(d.status)}</p>
      <p>${escapeHtml(d.advice)}</p>
      <div class="actions"><a class="button small secondary" href="checkin.html?id=${encodeURIComponent(stay.id)}">Edit ticket</a></div>
    </section>
    <section class="card">
      <h2>Why? Facts the rule engine found</h2>
      <ul class="reason-list">
        ${d.reasons.length
          ? d.reasons.map((r) => `<li><strong>${escapeHtml(r.label)}</strong><br><span class="why${r.why.startsWith('Rule:') ? ' why-rule' : ''}">${escapeHtml(r.why)}</span></li>`).join('')
          : '<li class="muted">No special facts: a normal paid stay inside the time limit.</li>'}
      </ul>
    </section>`;
}

function renderWhatIf() {
  const out = document.getElementById('whatif-result');
  const zone = document.getElementById('wi-zone').value;
  const vehicle = document.getElementById('wi-vehicle').value;
  const minutesText = document.getElementById('wi-minutes').value.trim();
  const startText = document.getElementById('wi-start').value.trim();
  const minutes = Number(minutesText);
  if (minutesText === '' || !Number.isInteger(minutes) || minutes < 0 || minutes > PAID_UNTIL - PAID_FROM) {
    out.innerHTML = '<p class="message message-error">Enter the minutes in paid hours as a whole number from 0 to 840 (08:00 to 22:00).</p>';
    return;
  }
  const start = startText === '' ? null : parseTime(startText);
  if (startText !== '' && (start === null || start < PAID_FROM || start + minutes > PAID_UNTIL)) {
    out.innerHTML = `<p class="message message-error">The start time must be 08:00 or later, and the ${minutes} minutes must end by 22:00${start !== null && start >= PAID_FROM ? ` (from ${formatTime(start)} they would end at ${formatTime(start + minutes)})` : ''}. Or leave it empty to use the normal rate.</p>`;
    return;
  }
  const stay = { zone, vehicle, minutes, paidFrom: start, permit: document.getElementById('wi-permit').checked, parked: false };
  const d = decide(stay);
  out.innerHTML = `<ul class="plain-list">${priceLines(stay, d)}</ul>
    <p>${statusBadge(d.status)} ${escapeHtml(d.advice)}</p>`;
}

startPage(() => {
  const repo = getRepository();
  const select = document.getElementById('ticket-select');
  const tickets = [...repo.all()].sort((a, b) => a.id.localeCompare(b.id));

  document.getElementById('wi-zone').innerHTML = Object.entries(ZONES)
    .map(([code, z]) => `<option value="${code}">${code} · ${escapeHtml(z.name)}</option>`).join('');
  document.getElementById('wi-vehicle').innerHTML = VEHICLE_TYPES.map((v) => `<option>${v}</option>`).join('');

  if (tickets.length === 0) {
    select.innerHTML = '<option>No tickets saved</option>';
    select.disabled = true;
    showMessage('There are no tickets to analyse yet. Check a vehicle in first.', 'info');
  } else {
    select.innerHTML = tickets
      .map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.id)} · ${escapeHtml(t.plate)} (zone ${escapeHtml(t.zone)})</option>`)
      .join('');

    const requested = new URLSearchParams(window.location.search).get('id');
    let current = tickets[0];
    if (requested) {
      if (repo.has(requested)) current = repo.get(requested);
      else showMessage(`No ticket with number ${requested} was found, so the first ticket is shown instead.`, 'error');
    }
    select.value = current.id;
    renderReport(current);

    const copyToWhatIf = (ticket) => {
      document.getElementById('wi-zone').value = ticket.zone;
      document.getElementById('wi-vehicle').value = ticket.vehicle;
      // the same stay on a paid day, even when the demo day is free
      const stay = stayOf(ticket);
      document.getElementById('wi-minutes').value = ticket.paidMinutesAt(getClock().time);
      const paid = ticket.paidMinutesAt(getClock().time);
      document.getElementById('wi-start').value = paid > 0 ? formatTime(stay.paidFrom) : '';
      document.getElementById('wi-permit').checked = ticket.permit;
      renderWhatIf();
    };

    select.addEventListener('change', () => {
      hideMessage();
      const ticket = repo.get(select.value);
      renderReport(ticket);
      copyToWhatIf(ticket);
    });
    copyToWhatIf(current);
  }

  document.getElementById('whatif-form').addEventListener('submit', (event) => {
    event.preventDefault();
    renderWhatIf();
  });
});
