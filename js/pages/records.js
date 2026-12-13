// records.js — Records page: search, filter, sort, delete, export and import.

import { getRepository, startPage, showMessage, escapeHtml, fmt, gradeBadge, statusBadge, resetSampleData } from './common.js';
import { PROGRAMMES } from '../config.js';
import { filterAndSort } from '../stats.js';
import { decide } from '../rules.js';
import { ValidationError } from '../errors.js';

const MAX_IMPORT_BYTES = 1_000_000;

function readFilters() {
  const [sortKey, sortDir] = document.getElementById('sort').value.split(':');
  return {
    query: document.getElementById('search').value,
    grade: document.getElementById('grade-filter').value,
    programme: document.getElementById('programme-filter').value,
    sortKey,
    sortDir,
  };
}

function render() {
  const all = getRepository().all();
  const rows = filterAndSort(all, readFilters());
  const body = document.getElementById('records-body');
  document.getElementById('result-count').textContent =
    `Showing ${rows.length} of ${all.length} student${all.length === 1 ? '' : 's'}.`;

  if (rows.length === 0) {
    body.innerHTML = `<tr><td colspan="11" class="empty">${
      all.length === 0
        ? 'No students saved yet. Add one, or reset the sample data.'
        : 'No students match these filters. Try a different search or choose "All".'
    }</td></tr>`;
    return;
  }

  body.innerHTML = rows
    .map((s) => {
      const id = encodeURIComponent(s.id);
      return `<tr>
        <td>${escapeHtml(s.id)}</td>
        <td>${escapeHtml(s.name)}</td>
        <td>${escapeHtml(s.programme)}</td>
        <td class="num">${fmt(s.coursework)}</td>
        <td class="num">${fmt(s.midterm)}</td>
        <td class="num">${fmt(s.final)}</td>
        <td class="num">${fmt(s.attendance)}%</td>
        <td class="num"><strong>${fmt(s.total)}</strong></td>
        <td>${gradeBadge(s.grade)}</td>
        <td>${statusBadge(decide(s).status)}</td>
        <td>
          <a class="button small secondary" href="students.html?id=${id}">Edit</a>
          <a class="button small secondary" href="analyzer.html?id=${id}">Analyse</a>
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
  link.download = `gradewise-students-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showMessage(`Exported ${getRepository().size} students to a JSON file.`, 'success');
}

async function importJson(file) {
  if (!file) return;
  if (file.size > MAX_IMPORT_BYTES) {
    showMessage('That file is too large. Please choose a GradeWise JSON export under 1 MB.', 'error');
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
    showMessage(`Imported ${getRepository().size} students from "${file.name}".`, 'success');
    render();
  } catch (err) {
    const detail = err instanceof ValidationError ? err.message : 'The file could not be imported.';
    showMessage(`${detail} Nothing was changed.`, 'error');
  }
}

startPage(() => {
  const programmeFilter = document.getElementById('programme-filter');
  programmeFilter.innerHTML += PROGRAMMES.map((p) => `<option>${escapeHtml(p)}</option>`).join('');

  // ?q=... pre-fills the search box (handy for links)
  const q = new URLSearchParams(window.location.search).get('q');
  if (q) document.getElementById('search').value = q;

  for (const id of ['search', 'grade-filter', 'programme-filter', 'sort']) {
    document.getElementById(id).addEventListener('input', render);
  }

  document.getElementById('records-body').addEventListener('click', (event) => {
    const button = event.target.closest('[data-delete]');
    if (!button) return;
    const id = button.dataset.delete;
    const student = getRepository().get(id);
    if (!window.confirm(`Delete ${student.name} (${student.id})? This cannot be undone.`)) return;
    getRepository().remove(id);
    showMessage(`Deleted ${student.name} (${student.id}).`, 'success');
    render();
  });

  document.getElementById('export-button').addEventListener('click', exportJson);

  const fileInput = document.getElementById('import-file');
  fileInput.addEventListener('change', async () => {
    await importJson(fileInput.files[0]);
    fileInput.value = '';
  });

  document.getElementById('reset-button').addEventListener('click', () => {
    if (!window.confirm('Replace all records with the sample data? Your changes will be lost.')) return;
    resetSampleData();
    showMessage('The sample data has been restored.', 'success');
    render();
  });

  render();
});
