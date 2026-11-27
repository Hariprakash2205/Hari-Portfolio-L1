const KEY = 'jobApplications';
const STATUSES = ['Applied', 'Online test', 'Interview', 'Offer', 'Rejected', 'No response'];
const CLOSED = ['Offer', 'Rejected'];
const FIELDS = ['company', 'role', 'applied', 'status', 'followUp', 'link', 'notes'];

const $ = (id) => document.getElementById(id);
const form = $('form');
let apps = load();
let editingId = null;

// Local date as YYYY-MM-DD, optionally some days ahead
function day(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

// Keep only the expected text fields, so a bad backup file cannot break the page
function clean(item) {
  const app = { id: String(item.id || Date.now() + '-' + Math.random()) };
  FIELDS.forEach((f) => { app[f] = typeof item[f] === 'string' ? item[f] : ''; });
  if (!STATUSES.includes(app.status)) app.status = 'Applied';
  return app;
}

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]').map(clean);
  } catch {
    // Preserve unreadable data before anything overwrites it
    try { localStorage.setItem(KEY + '_damaged', localStorage.getItem(KEY)); } catch {}
    return [];
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(apps));
    return true;
  } catch {
    say('This browser blocked saving. Download a backup before closing the page.');
    return false;
  }
}

function say(text) { $('message').textContent = text; }

function resetForm() {
  editingId = null;
  form.reset();
  form.applied.value = day();
  form.followUp.value = day(7);
  $('save').textContent = 'Add application';
  $('cancel').hidden = true;
}

const isDue = (a) => a.followUp && a.followUp <= day() && !CLOSED.includes(a.status);

function cell(row, content) {
  const td = row.insertCell();
  td.append(content);
  return td;
}

function actionButton(label, handler) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.addEventListener('click', handler);
  return b;
}

function render() {
  const query = $('search').value.trim().toLowerCase();
  const filter = $('filter').value;
  const shown = apps
    .filter((a) => !query || `${a.company} ${a.role} ${a.notes}`.toLowerCase().includes(query))
    .filter((a) => !filter || (filter === 'due' ? isDue(a) : a.status === filter))
    .sort((a, b) => b.applied.localeCompare(a.applied));

  $('rows').replaceChildren();
  shown.forEach((app) => {
    const row = $('rows').insertRow();
    if (isDue(app)) row.className = 'due';

    let company = app.company;
    if (/^https?:\/\//i.test(app.link)) {
      company = document.createElement('a');
      company.href = app.link;
      company.target = '_blank';
      company.rel = 'noopener';
      company.textContent = app.company;
    }
    cell(row, company);
    cell(row, app.role);
    cell(row, app.applied);
    cell(row, isDue(app) ? `${app.followUp} (due)` : app.followUp);

    const select = document.createElement('select');
    select.setAttribute('aria-label', `Status for ${app.company}`);
    STATUSES.forEach((s) => select.add(new Option(s, s)));
    select.value = app.status;
    select.addEventListener('change', () => { app.status = select.value; save(); render(); });
    cell(row, select);
    cell(row, app.notes);

    const actions = cell(row, actionButton('Edit', () => {
      editingId = app.id;
      FIELDS.forEach((f) => { form.elements[f].value = app[f]; });
      $('save').textContent = 'Save changes';
      $('cancel').hidden = false;
      form.company.focus();
    }));
    actions.append(actionButton('Delete', () => {
      if (!confirm(`Delete the ${app.company} application?`)) return;
      apps = apps.filter((a) => a.id !== app.id);
      if (editingId === app.id) resetForm();
      if (save()) say('Deleted.');
      render();
    }));
  });

  const count = (s) => apps.filter((a) => a.status === s).length;
  $('summary').textContent = `Total ${apps.length}. ` +
    STATUSES.map((s) => `${s}: ${count(s)}`).join(', ') +
    `. Follow-ups due: ${apps.filter(isDue).length}.`;
  $('empty').hidden = shown.length > 0;
  $('empty').textContent = apps.length
    ? 'No applications match this search or filter.'
    : 'No applications yet. Add the first company you applied to above.';
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  data.company = data.company.trim();
  data.role = data.role.trim();
  if (!data.company || !data.role) return say('Enter both a company and a role.');

  const same = (a) => a.id !== editingId &&
    a.company.toLowerCase() === data.company.toLowerCase() &&
    a.role.toLowerCase() === data.role.toLowerCase();
  if (apps.some(same) && !confirm('You already have this company and role. Save it again?')) return;

  const wasEditing = editingId;
  const app = clean({ ...data, id: editingId });
  apps = wasEditing ? apps.map((a) => (a.id === wasEditing ? app : a)) : [...apps, app];
  const saved = save();
  resetForm();
  render();
  if (saved) say(wasEditing ? 'Changes saved.' : `Added ${app.company}.`);
  form.company.focus();
});

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$('csv').addEventListener('click', () => {
  // The leading quote stops Excel from running text as a formula
  const safe = (v) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
  const lines = [FIELDS, ...apps.map((a) => FIELDS.map((f) => a[f]))]
    .map((r) => r.map(safe).join(','));
  download(`applications-${day()}.csv`, '﻿' + lines.join('\r\n'), 'text/csv');
});

$('backup').addEventListener('click', () => {
  download(`applications-backup-${day()}.json`, JSON.stringify(apps, null, 2), 'application/json');
});

$('restore').addEventListener('change', async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const items = JSON.parse(await file.text());
    if (!Array.isArray(items) || !items.every((i) => i && i.company && i.role)) throw new Error();
    // Merge: entries with the same id are replaced, all others are kept
    const merged = new Map(apps.map((a) => [a.id, a]));
    items.map(clean).forEach((a) => merged.set(a.id, a));
    apps = [...merged.values()];
    if (save()) say(`Restored ${items.length} applications.`);
    render();
  } catch {
    say('That file is not a tracker backup. Choose a .json file made with Download backup.');
  }
  event.target.value = '';
});

STATUSES.forEach((s) => {
  form.status.add(new Option(s, s));
  $('filter').add(new Option(s, s));
});
$('cancel').addEventListener('click', resetForm);
$('search').addEventListener('input', render);
$('filter').addEventListener('change', render);
resetForm();
render();
