// tickets.js — Tickets page: search, filter, sort, check out, delete, export and import.

import { getRepository, getClock, allStays, stayOf, showClock, clockText, startPage, showMessage, escapeHtml, aed, duration, statusBadge, stateBadge, resetSampleData } from './common.js?v=7';
import { ZONES } from '../config.js?v=7';
import { filterAndSort } from '../pricing.js?v=7';
import { ValidationError } from '../errors.js?v=7';

const MAX_IMPORT_BYTES = 1_000_000;

function readFilters() {
  const [sortKey, sortDir] = document.getElementById('sort').value.split(':');
  return {
    query: document.getElementById('search').value,
    zone: document.getElementById('zone-filter').value,
    state: document.getElementById('state-filter').value,
    status: document.getElementById('status-filter').value,
    sortKey,
    sortDir,
  };
}

function render() {
  const all = allStays();
  const rows = filterAndSort(all, readFilters());
  const body = document.getElementById('records-body');
  document.getElementById('result-count').textContent =
    `Showing ${rows.length} of ${all.length} ticket${all.length === 1 ? '' : 's'}. Parked vehicles are priced up to the clock time, ${getClock().time}.`;

  if (rows.length === 0) {
    body.innerHTML = `<tr><td colspan="12" class="empty">${
      all.length === 0
        ? 'No tickets saved yet. Check a vehicle in, or reset the sample data.'
        : 'No tickets match these filters. Try a different search or choose "All".'
    }</td></tr>`;
    return;
  }

  body.innerHTML = rows
    .map((s) => {
      const id = encodeURIComponent(s.id);
      return `<tr>
        <td>${escapeHtml(s.id)}</td>
        <td><strong>${escapeHtml(s.plate)}</strong>${s.permit ? ' <span class="muted">(permit)</span>' : ''}</td>
        <td>${escapeHtml(s.vehicle)}</td>
        <td>${escapeHtml(s.zone)}</td>
        <td>${escapeHtml(s.entry)}</td>
        <td>${s.parked ? stateBadge(true) : escapeHtml(s.exit)}</td>
        <td class="num">${duration(s.minutes)}</td>
        <td class="num">${aed(s.fee)}</td>
        <td class="num">${s.fines ? aed(s.fines) : '–'}</td>
        <td class="num"><strong>${aed(s.totalDue)}</strong></td>
        <td>${statusBadge(s.status)}</td>
        <td>
          ${s.parked ? `<button type="button" class="small" data-checkout="${escapeHtml(s.id)}">Check out</button>` : ''}
          <a class="button small secondary" href="checkin.html?id=${id}">Edit</a>
          <a class="button small secondary" href="analyzer.html?id=${id}">Why?</a>
          <button type="button" class="small danger" data-delete="${escapeHtml(s.id)}">Delete</button>
        </td>
      </tr>`;
    })
    .join('');
}

function exportJson() {
  const json = JSON.stringify(getRepository().all(), null, 2);
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `parkwise-tickets-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showMessage(`Exported ${getRepository().size} tickets to a JSON file.`, 'success');
}

async function importJson(file) {
  if (!file) return;
  if (file.size > MAX_IMPORT_BYTES) {
    showMessage('That file is too large. Please choose a ParkWise JSON export under 1 MB.', 'error');
    return;
  }
  let items;
  try {
    items = JSON.parse(await file.text());
  } catch {
    showMessage(`"${file.name}" is not valid JSON, so nothing was imported.`, 'error');
    return;
  }
  try {
    getRepository().replaceAll(items);
    showMessage(`Imported ${getRepository().size} tickets from "${file.name}".`, 'success');
    render();
  } catch (err) {
    const detail = err instanceof ValidationError ? err.message : 'The file could not be imported.';
    showMessage(`${detail} Nothing was changed.`, 'error');
  }
}

startPage(() => {
  document.getElementById('zone-filter').innerHTML += Object.entries(ZONES)
    .map(([code, z]) => `<option value="${code}">${code} · ${escapeHtml(z.name)}</option>`)
    .join('');

  // ?q=... pre-fills the search box (handy for links)
  const q = new URLSearchParams(window.location.search).get('q');
  if (q) document.getElementById('search').value = q;

  for (const id of ['search', 'zone-filter', 'state-filter', 'status-filter', 'sort']) {
    document.getElementById(id).addEventListener('input', render);
  }

  document.getElementById('records-body').addEventListener('click', (event) => {
    const repo = getRepository();
    const out = event.target.closest('[data-checkout]');
    if (out) {
      const time = getClock().time;
      try {
        const ticket = repo.checkOut(out.dataset.checkout, time);
        const stay = stayOf(ticket);
        showMessage(`Checked out ${ticket.plate} at ${time}. Amount paid: ${aed(stay.totalDue)} (${stay.status}).`, 'success');
      } catch (err) {
        showMessage(err.message, 'error');
      }
      render();
      return;
    }
    const del = event.target.closest('[data-delete]');
    if (!del) return;
    // The ticket may have been deleted in another tab, and saving can fail, so
    // show a message instead of a silent console error (fix for bug B9).
    try {
      const ticket = repo.get(del.dataset.delete);
      if (!window.confirm(`Delete ticket ${ticket.id} for ${ticket.plate}? This cannot be undone.`)) return;
      repo.remove(ticket.id);
      showMessage(`Deleted ticket ${ticket.id} (${ticket.plate}).`, 'success');
    } catch (err) {
      showMessage(err.message, 'error');
    }
    render();
  });

  document.getElementById('export-button').addEventListener('click', exportJson);

  const fileInput = document.getElementById('import-file');
  fileInput.addEventListener('change', async () => {
    await importJson(fileInput.files[0]);
    fileInput.value = '';
  });

  document.getElementById('reset-button').addEventListener('click', () => {
    if (!window.confirm('Replace all tickets with the sample data and set the demo day and clock back to Thursday 24 December, 18:00? Your changes will be lost.')) return;
    try {
      resetSampleData();
    } catch (err) {
      showMessage(err.message, 'error');
      return;
    }
    showClock();
    showMessage(`The sample data has been restored and the demo clock set to ${clockText()}.`, 'success');
    render();
  });

  render();
});
