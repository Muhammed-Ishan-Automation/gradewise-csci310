// students.js — Add / Edit Student page (form, validation and saving).

import { getRepository, startPage, showMessage, hideMessage, escapeHtml, fmt } from './common.js';
import { PROGRAMMES, COMPONENTS } from '../config.js';
import { validateStudent, isValidMark } from '../validation.js';
import { weightedTotal, gradeFor } from '../stats.js';
import { ValidationError, DuplicateStudentError, StudentNotFoundError } from '../errors.js';

const FIELDS = ['id', 'name', 'programme', ...COMPONENTS, 'attendance'];

function readForm(form) {
  const data = {};
  for (const field of FIELDS) data[field] = form.elements[field].value;
  return data;
}

function clearErrors(form) {
  for (const field of FIELDS) {
    form.elements[field].classList.remove('invalid');
    form.elements[field].removeAttribute('aria-invalid');
    document.getElementById(`${field}-error`).textContent = '';
  }
}

function showErrors(form, errors) {
  for (const { field, message } of errors) {
    const input = form.elements[field];
    if (!input) continue;
    input.classList.add('invalid');
    input.setAttribute('aria-invalid', 'true');
    document.getElementById(`${field}-error`).textContent = message;
  }
  const first = form.elements[errors[0]?.field];
  if (first) first.focus();
  showMessage(`Please fix ${errors.length} problem${errors.length > 1 ? 's' : ''} before saving.`, 'error');
}

function updatePreview(form) {
  const data = readForm(form);
  const preview = document.getElementById('preview');
  if (COMPONENTS.every((c) => isValidMark(data[c]))) {
    const total = weightedTotal(data);
    preview.textContent = `Course total: ${fmt(total)} (${gradeFor(total)})`;
  } else {
    preview.textContent = 'Course total: enter all three marks (0–100) to see it.';
  }
}

startPage(() => {
  const repo = getRepository();
  const form = document.getElementById('student-form');
  const select = form.elements.programme;
  select.innerHTML = '<option value="">Choose a programme…</option>' +
    PROGRAMMES.map((p) => `<option>${escapeHtml(p)}</option>`).join('');

  // Edit mode when the page is opened as students.html?id=STU1001
  const editId = new URLSearchParams(window.location.search).get('id');
  let editing = null;
  if (editId) {
    try {
      editing = repo.get(editId);
      for (const field of FIELDS) form.elements[field].value = editing[field];
      form.elements.id.readOnly = true;
      document.getElementById('form-title').textContent = `Edit ${editing.name}`;
      document.getElementById('form-lead').textContent = 'Change the marks or details and save. The student ID cannot be changed.';
      document.getElementById('submit-button').textContent = 'Save changes';
      document.title = 'Edit Student · GradeWise';
    } catch (err) {
      if (!(err instanceof StudentNotFoundError)) throw err;
      showMessage(`${err.message} You can add them as a new student instead.`, 'error');
    }
  }
  updatePreview(form);

  form.addEventListener('input', () => updatePreview(form));

  form.addEventListener('reset', () => {
    setTimeout(() => {
      clearErrors(form);
      hideMessage();
      if (editing) for (const field of FIELDS) form.elements[field].value = editing[field];
      updatePreview(form);
    });
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    clearErrors(form);
    hideMessage();
    const data = readForm(form);

    const errors = validateStudent(data);
    if (errors.length > 0) {
      showErrors(form, errors);
      return;
    }

    try {
      if (editing) {
        editing = repo.update(editing.id, data);
        showMessage(`Saved changes for ${editing.name}. New total: ${fmt(editing.total)} (${editing.grade}).`, 'success');
      } else {
        const student = repo.add(data);
        showMessage(`Added ${student.name} (${student.id}) with a total of ${fmt(student.total)} (${student.grade}).`, 'success');
        form.reset();
      }
    } catch (err) {
      if (err instanceof DuplicateStudentError) {
        showErrors(form, [{ field: 'id', message: err.message }]);
      } else if (err instanceof ValidationError) {
        showErrors(form, err.errors);
      } else {
        showMessage(err.message, 'error');
      }
    }
  });
});
