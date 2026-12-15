// common.js — helpers shared by every page.

import { TicketRepository, MemoryStorage, Clock } from '../models.js?v=4';
import { SAMPLE_TICKETS } from '../seed.js?v=4';
import { SEEDED_KEY, STORAGE_KEY, DEFAULT_CLOCK } from '../config.js?v=4';
import { StorageError } from '../errors.js?v=4';

let repository = null;
let clock = null;
let storageWarning = null;

function pickStorage() {
  try {
    const probe = '__parkwise_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    storageWarning = 'This browser is blocking local storage, so changes will be lost when you close the page.';
    return new MemoryStorage();
  }
}

// The sample data goes with the default clock time, so set the clock first
// (the repository refuses a parked vehicle that came in after the clock).
function loadSamples() {
  clock.set(DEFAULT_CLOCK);
  repository.replaceAll(SAMPLE_TICKETS);
}

// One shared repository per page. Loads the sample data on the first visit.
export function getRepository() {
  if (repository) return repository;
  const storage = pickStorage();
  clock = new Clock(storage);
  try {
    repository = new TicketRepository(storage, STORAGE_KEY, clock);
  } catch (err) {
    if (!(err instanceof StorageError)) throw err;
    storageWarning = `${err.message} The sample data has been loaded instead.`;
    storage.removeItem(STORAGE_KEY);
    repository = new TicketRepository(storage, STORAGE_KEY, clock);
    loadSamples();
  }
  if (storage.getItem(SEEDED_KEY) === null) {
    if (repository.size === 0) loadSamples();
    storage.setItem(SEEDED_KEY, 'yes');
  }
  if (repository.skippedOnLoad > 0) {
    storageWarning = `${repository.skippedOnLoad} saved ticket(s) were invalid and have been ignored.`;
  }
  return repository;
}

export function getClock() {
  getRepository();
  return clock;
}

// Every ticket as a "stay" at the demo clock time (with fee, fines and status).
export const allStays = () => getRepository().all().map((t) => t.at(getClock().time));

// Put back the sample tickets and the default clock time.
export function resetSampleData() {
  getRepository();
  loadSamples();
}

export function getStorageWarning() {
  return storageWarning;
}

export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export const fmt = (n, digits = 2) =>
  n === null || n === undefined ? '–' : Number(n).toLocaleString('en-US', { maximumFractionDigits: digits });

export const aed = (n) => `AED ${fmt(n)}`;

// 135 -> "2 h 15 min"
export const duration = (minutes) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
};

const STATUS_CLASS = {
  Free: 'excellent',
  'Standard fee': 'pass',
  Fined: 'warn',
  'Tow risk': 'fail',
};

export const statusBadge = (status) =>
  `<span class="badge badge-${STATUS_CLASS[status] ?? 'pass'}">${escapeHtml(status)}</span>`;

export const stateBadge = (parked) =>
  parked ? '<span class="badge badge-pass">Parked</span>' : '<span class="badge badge-left">Left</span>';

// Show a message in the page's message area. kind: success | error | info
export function showMessage(text, kind = 'info', target = document.getElementById('message')) {
  if (!target) return;
  target.className = `message message-${kind}`;
  target.textContent = text;
  target.hidden = false;
  target.setAttribute('role', kind === 'error' ? 'alert' : 'status');
}

export function hideMessage(target = document.getElementById('message')) {
  if (target) target.hidden = true;
}

// Run a page's start-up code and show any unexpected error instead of a blank page.
export function startPage(init) {
  const run = () => {
    try {
      getRepository();
      const warning = getStorageWarning();
      if (warning) showMessage(warning, 'info', document.getElementById('storage-warning'));
      const clockLabel = document.getElementById('clock-label');
      if (clockLabel) clockLabel.textContent = getClock().time;
      init();
    } catch (err) {
      showMessage(`Something went wrong: ${err.message}`, 'error');
      console.error(err);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
}
