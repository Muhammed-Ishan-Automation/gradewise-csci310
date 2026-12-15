// checkin.js — Check In / Edit Ticket page (form, validation and saving).

import { getRepository, getClock, stayOf, startPage, showMessage, hideMessage, escapeHtml, aed, duration, statusBadge } from './common.js?v=6';
import { ZONES, VEHICLE_TYPES, PAID_FROM } from '../config.js?v=6';
import { validateTicket, parseTime } from '../validation.js?v=6';
import { minutesBetween, paidMinutesBetween, freeDayReason } from '../pricing.js?v=6';
import { decide } from '../rules.js?v=6';
import { ValidationError, DuplicateTicketError, AlreadyParkedError, ZoneFullError, TicketNotFoundError } from '../errors.js?v=6';

const FIELDS = ['id', 'plate', 'vehicle', 'zone', 'entry', 'exit', 'permit'];

function readForm(form) {
  return {
    id: form.elements.id.value,
    plate: form.elements.plate.value,
    vehicle: form.elements.vehicle.value,
    zone: form.elements.zone.value,
    entry: form.elements.entry.value,
    exit: form.elements.exit.value,
    permit: form.elements.permit.checked,
  };
}

function fillForm(form, ticket) {
  for (const field of FIELDS) {
    if (field === 'permit') form.elements.permit.checked = ticket.permit;
    else form.elements[field].value = ticket[field];
  }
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

// Live price: the same rule engine the app uses, on the values typed so far.
function updatePreview(form) {
  const data = readForm(form);
  const preview = document.getElementById('preview');
  const entry = parseTime(data.entry);
  const exitText = data.exit.trim();
  const exit = exitText === '' ? parseTime(getClock().time) : parseTime(exitText);
  if (exitText === '' && entry !== null && exit !== null && entry > exit) {
    preview.textContent = `Price: the entry time is later than the clock (${getClock().time}). Type an exit time, or move the clock forward on the Dashboard.`;
    return;
  }
  if (!ZONES[data.zone] || !VEHICLE_TYPES.includes(data.vehicle) || entry === null || exit === null || exit < entry) {
    preview.textContent = 'Price: enter the zone, vehicle and a valid entry time to see it.';
    return;
  }
  // the same stay a saved ticket would make, on the demo day
  const freeDay = freeDayReason(getClock().date);
  const stay = {
    zone: data.zone,
    vehicle: data.vehicle,
    permit: data.permit,
    minutes: minutesBetween(entry, exit),
    paidMinutes: freeDay ? 0 : paidMinutesBetween(entry, exit),
    paidFrom: Math.max(entry, PAID_FROM),
    freeDay,
    parked: exitText === '',
  };
  const d = decide(stay);
  const upTo = exitText === '' ? ` so far (clock ${getClock().time})` : '';
  const paidNote = freeDay ? ` on a free day (${freeDay})` : stay.paidMinutes !== stay.minutes ? `, ${duration(stay.paidMinutes)} in paid hours` : '';
  preview.innerHTML = `Stay ${duration(stay.minutes)}${escapeHtml(upTo)}${escapeHtml(paidNote)}: fee ${aed(d.fee)} + fines ${aed(d.fines)} = <strong>${aed(d.totalDue)}</strong> ${statusBadge(d.status)}`;
}

startPage(() => {
  const repo = getRepository();
  const form = document.getElementById('ticket-form');
  form.elements.vehicle.innerHTML = '<option value="">Choose a vehicle…</option>' +
    VEHICLE_TYPES.map((v) => `<option>${escapeHtml(v)}</option>`).join('');
  form.elements.zone.innerHTML = '<option value="">Choose a zone…</option>' +
    Object.entries(ZONES).map(([code, z]) => `<option value="${code}">${code} · ${escapeHtml(z.name)} (${aed(z.rate)}/h${z.peakRate !== z.rate ? `, ${z.peakRate} at peak` : ''})</option>`).join('');

  // Edit mode when the page is opened as checkin.html?id=PK1003
  const editId = new URLSearchParams(window.location.search).get('id');
  let editing = null;
  if (editId) {
    try {
      editing = repo.get(editId);
      fillForm(form, editing);
      document.getElementById('form-title').textContent = `Edit ticket ${editing.id}`;
      document.getElementById('form-lead').textContent = 'Change the details and save. Type an exit time to check the vehicle out.';
      document.getElementById('submit-button').textContent = 'Save changes';
      document.title = 'Edit Ticket · ParkWise';
    } catch (err) {
      if (!(err instanceof TicketNotFoundError)) throw err;
      showMessage(`${err.message} You can check the vehicle in as a new ticket instead.`, 'error');
    }
  }
  if (!editing) {
    form.elements.id.value = repo.nextId();
    form.elements.entry.value = getClock().time;
  }
  updatePreview(form);

  // When a field is changed, its old error message no longer applies.
  const clearFieldError = (event) => {
    const field = event.target.name;
    if (!FIELDS.includes(field)) return;
    event.target.classList.remove('invalid');
    event.target.removeAttribute('aria-invalid');
    document.getElementById(`${field}-error`).textContent = '';
  };
  form.addEventListener('input', (event) => { clearFieldError(event); updatePreview(form); });
  form.addEventListener('change', (event) => { clearFieldError(event); updatePreview(form); });

  // keepMessage is true when the page clears the form itself after a save, so
  // the "Checked in" message stays on screen.
  let keepMessage = false;
  form.addEventListener('reset', () => {
    const keep = keepMessage;
    keepMessage = false;
    setTimeout(() => {
      clearErrors(form);
      if (!keep) hideMessage();
      if (editing) fillForm(form, editing);
      else {
        form.elements.id.value = repo.nextId();
        form.elements.entry.value = getClock().time;
      }
      updatePreview(form);
    });
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    clearErrors(form);
    hideMessage();
    const data = readForm(form);

    const errors = validateTicket(data);
    if (errors.length > 0) {
      showErrors(form, errors);
      return;
    }

    try {
      if (editing) {
        editing = repo.update(editing.id, data);
        const stay = stayOf(editing);
        showMessage(`Saved ticket ${editing.id} for ${editing.plate}. Amount: ${aed(stay.totalDue)} (${stay.status}).`, 'success');
      } else {
        const ticket = repo.add(data);
        const stay = stayOf(ticket);
        showMessage(`Checked in ${ticket.plate} on ticket ${ticket.id} in zone ${ticket.zone}. ${stay.parked ? 'Owed so far' : 'Amount'}: ${aed(stay.totalDue)}.`, 'success');
        keepMessage = true;
        form.reset();
      }
    } catch (err) {
      if (err instanceof AlreadyParkedError) showErrors(form, [{ field: 'plate', message: err.message }]);
      else if (err instanceof ZoneFullError) showErrors(form, [{ field: 'zone', message: err.message }]);
      else if (err instanceof DuplicateTicketError) showErrors(form, [{ field: 'id', message: err.message }]);
      else if (err instanceof ValidationError) showErrors(form, err.errors);
      else showMessage(err.message, 'error');
    }
  });
});
