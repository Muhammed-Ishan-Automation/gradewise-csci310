// dashboard.js — Dashboard page: totals, spaces per zone, tickets needing attention, demo clock.

import { allStays, getClock, getRepository, startPage, escapeHtml, aed, duration, statusBadge, showMessage, showClock, clockText, longDate } from './common.js?v=7';
import { ZONES, VEHICLES } from '../config.js?v=7';
import { summarise, occupancy, statusCounts, freeDayReason } from '../pricing.js?v=7';
import { ValidationError } from '../errors.js?v=7';

function statCard(label, value, sub = '') {
  return `<div class="stat"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></div>`;
}

const STATUS_BAR = { 'Tow risk': 'fail', Fined: 'warn', 'Standard fee': 'pass', Free: 'excellent' };

function dayNote() {
  const date = getClock().date;
  const free = freeDayReason(date);
  document.getElementById('day-note').innerHTML = free
    ? `<span class="badge badge-excellent">Free day</span> ${escapeHtml(longDate(date))}: ${free === 'Sunday' ? 'parking is free all day on Sundays' : `${escapeHtml(free)}, so parking is free all day`}. Fines still apply.`
    : `<span class="badge badge-pass">Paid day</span> ${escapeHtml(longDate(date))}: peak prices 08:00 to 10:00 and 16:00 to 20:00.`;
}

function render() {
  dayNote();
  const stays = allStays();
  const stats = summarise(stays);
  const zones = occupancy(stays);
  const freeSpaces = zones.reduce((acc, z) => acc + z.free, 0);
  const attention = stays.filter((s) => s.status === 'Tow risk' || (s.parked && s.status === 'Fined'));

  document.getElementById('stats').innerHTML = [
    statCard('Parked now', stats.parked, `${freeSpaces} spaces free`),
    statCard('Taken today', aed(stats.revenue), `${stats.exited} vehicles left`),
    statCard('Fines taken', aed(stats.fineRevenue), 'included in the amount taken'),
    statCard('Owed by parked cars', aed(stats.owedNow), `if they left at ${escapeHtml(getClock().time)}`),
    statCard('Average stay', stats.averageStay === null ? '–' : duration(stats.averageStay), `longest ${stats.longestStay === null ? '–' : duration(stats.longestStay)}`),
  ].join('');

  document.getElementById('zones').innerHTML = zones
    .map((z) => {
      const tone = z.percent >= 90 ? 'fail' : z.percent >= 60 ? 'warn' : 'pass';
      return `<div class="zone-row">
        <span>${escapeHtml(z.code)} · ${escapeHtml(z.name)}</span>
        <div class="bar-track" role="img" aria-label="Zone ${escapeHtml(z.code)}: ${z.used} of ${z.capacity} spaces taken"><div class="bar-fill bar-${tone}" style="width:${z.percent}%"></div></div>
        <strong>${z.used}/${z.capacity}</strong>
      </div>`;
    })
    .join('');

  const counts = statusCounts(stays);
  document.getElementById('status-bars').innerHTML = stays.length === 0
    ? '<p class="muted">No tickets yet.</p>'
    : Object.entries(counts)
      .map(([status, count]) => `<div class="bar-row" style="grid-template-columns:110px 1fr 40px">
        <span>${status}</span>
        <div class="bar-track" role="img" aria-label="${status}: ${count} ${count === 1 ? "ticket" : "tickets"}"><div class="bar-fill bar-${STATUS_BAR[status]}" style="width:${(count / stays.length) * 100}%"></div></div>
        <strong>${count}</strong>
      </div>`)
      .join('');

  document.getElementById('attention').innerHTML = attention.length
    ? attention
        .map((s) => `<li>
          <a href="analyzer.html?id=${encodeURIComponent(s.id)}">${escapeHtml(s.plate)}</a>
          <span>Zone ${escapeHtml(s.zone)} · ${duration(s.minutes)} · ${aed(s.totalDue)} ${statusBadge(s.status)}</span>
        </li>`)
        .join('')
    : '<li class="muted">No parked vehicle needs attention right now.</li>';
}

startPage(() => {
  document.getElementById('policy').innerHTML = Object.entries(ZONES)
    .map(([code, z]) => `<tr>
      <td><strong>${code}</strong> · ${escapeHtml(z.name)}</td>
      <td>${z.capacity}</td>
      <td class="num">${aed(z.rate)}</td>
      <td class="num">${aed(z.peakRate)}</td>
      <td>${duration(z.maxMinutes)}</td>
      <td>${z.evOnly ? 'Electric vehicles only' : z.permitOnly ? 'Permit holders only' : `Any vehicle (${Object.keys(VEHICLES).length} types)`}</td>
    </tr>`)
    .join('');

  const form = document.getElementById('clock-form');
  const input = form.elements.clock;
  const dateInput = form.elements.date;
  input.value = getClock().time;
  dateInput.value = getClock().date;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const error = document.getElementById('clock-error');
    input.classList.remove('invalid');
    dateInput.classList.remove('invalid');
    error.textContent = '';
    try {
      const date = getClock().setDate(dateInput.value);
      dateInput.value = date;
      const time = getClock().set(input.value, getRepository().all());
      input.value = time;
      showClock();
      showMessage(`Demo clock set to ${clockText()}. Fees for parked vehicles now run up to ${time}.`, 'success');
      render();
    } catch (err) {
      if (!(err instanceof ValidationError)) throw err;
      (err.errors?.[0]?.field === 'date' ? dateInput : input).classList.add('invalid');
      error.textContent = err.message;
      showClock();
      render();
    }
  });

  render();
});
