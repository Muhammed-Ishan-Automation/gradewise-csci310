// common.js — helpers shared by every page.

import { StudentRepository, MemoryStorage } from '../models.js';
import { SAMPLE_STUDENTS } from '../seed.js';
import { SEEDED_KEY, STORAGE_KEY } from '../config.js';
import { StorageError } from '../errors.js';

let repository = null;
let storageWarning = null;

function pickStorage() {
  try {
    const probe = '__gradewise_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    storageWarning = 'This browser is blocking local storage, so changes will be lost when you close the page.';
    return new MemoryStorage();
  }
}

// One shared repository per page. Loads the sample data on the first visit.
export function getRepository() {
  if (repository) return repository;
  const storage = pickStorage();
  try {
    repository = new StudentRepository(storage);
  } catch (err) {
    if (!(err instanceof StorageError)) throw err;
    storageWarning = `${err.message} The sample data has been loaded instead.`;
    storage.removeItem(STORAGE_KEY);
    repository = new StudentRepository(storage);
    repository.replaceAll(SAMPLE_STUDENTS);
  }
  if (storage.getItem(SEEDED_KEY) === null) {
    if (repository.size === 0) repository.replaceAll(SAMPLE_STUDENTS);
    storage.setItem(SEEDED_KEY, 'yes');
  }
  if (repository.skippedOnLoad > 0) {
    storageWarning = `${repository.skippedOnLoad} saved record(s) were invalid and have been ignored.`;
  }
  return repository;
}

export function resetSampleData() {
  getRepository().replaceAll(SAMPLE_STUDENTS);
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

export const gradeBadge = (grade) =>
  `<span class="badge badge-${grade.toLowerCase()}">${escapeHtml(grade)}</span>`;

const STATUS_CLASS = {
  Honours: 'excellent',
  'Good standing': 'pass',
  Resit: 'warn',
  'Passed, attendance low': 'warn',
  Fail: 'fail',
};

export const statusBadge = (status) =>
  `<span class="badge badge-${STATUS_CLASS[status] ?? 'pass'}">${escapeHtml(status)}</span>`;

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
      init();
    } catch (err) {
      showMessage(`Something went wrong: ${err.message}`, 'error');
      console.error(err);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
}
