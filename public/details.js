'use strict';

/* Card details panel: notes (with [ ] checklists) and a due date for any card, in both views.
   Data lives on the node: n.note (plain text) and n.due ('YYYY-MM-DD' or null). */

const CHECK_RE = /^(\s*(?:[-*]\s*)?)\[( |x|X)\]\s?(.*)$/;

function noteChecklist(note) {
  const items = [];
  String(note || '').split('\n').forEach((line, i) => {
    const m = CHECK_RE.exec(line);
    if (m) items.push({ line: i, done: m[2] !== ' ', text: m[3] });
  });
  return items;
}

function todayStr(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dueInfo(due) {
  if (!due) return null;
  const today = todayStr();
  const [y, m, d] = due.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  let label;
  if (due === today) label = 'Today';
  else if (due === todayStr(1)) label = 'Tomorrow';
  else if (due === todayStr(-1)) label = 'Yesterday';
  else label = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(y !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
  return { label, state: due < today ? 'overdue' : due === today ? 'today' : 'later', long: date.toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' }) };
}

// Small row of indicators shown under a card's text (mind map node and kanban card).
function cardMetaEl(n) {
  const note = String(n.note || '').trim();
  const checks = noteChecklist(n.note);
  const due = dueInfo(n.due);
  if (!note && !due) return null;
  const row = document.createElement('div');
  row.className = 'card-meta';
  if (due) {
    const c = document.createElement('span');
    c.className = 'meta-due ' + due.state;
    c.innerHTML = icons.clock;
    c.appendChild(document.createTextNode(due.label));
    c.title = (due.state === 'overdue' ? 'Overdue — was due ' : 'Due ') + due.long;
    row.appendChild(c);
  }
  if (checks.length) {
    const done = checks.filter((c) => c.done).length;
    const c = document.createElement('span');
    c.className = 'meta-check' + (done === checks.length ? ' complete' : '');
    c.innerHTML = icons.check;
    c.appendChild(document.createTextNode(`${done}/${checks.length}`));
    c.title = `Checklist: ${done} of ${checks.length} done`;
    row.appendChild(c);
  }
  if (note) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'meta-note';
    b.innerHTML = icons.note;
    b.title = note.length > 300 ? note.slice(0, 300) + '…' : note;
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      openDetails(n.id);
    });
    row.appendChild(b);
  }
  return row;
}

/* ---------- Panel ---------- */

const D = { id: null, dirty: false, saveTimer: 0 };

function openDetails(id) {
  const n = node(id);
  if (!n) return;
  if (S.editing) commitEdit();
  if (D.id && D.id !== id) closeDetails(true);
  D.id = id;
  D.dirty = false;
  els.details.hidden = false;
  document.body.classList.add('details-open');
  fillDetails();
  requestAnimationFrame(() => els.dNote.focus());
}

function fillDetails() {
  const n = node(D.id);
  if (!n) return closeDetails(true);
  els.dTitle.value = n.text || '';
  els.dNote.value = n.note || '';
  els.dDue.value = n.due || '';
  els.dDot.style.background = hsl(n.hue, 65, 55);
  const where = [];
  if (n.parent) {
    const p = node(n.parent);
    if (p) where.push('Under ' + (p.text || '(empty)'));
  }
  const lane = n.column ? (S.board.columns.find((c) => c.id === n.column) || {}).title : 'Inbox';
  where.push('Lane: ' + (lane || 'Inbox'));
  els.dWhere.textContent = where.join(' · ');
  renderDetailChecklist();
  renderDetailDue();
  autoGrow(els.dNote);
}

function renderDetailChecklist() {
  const n = node(D.id);
  const box = els.dChecklist;
  box.innerHTML = '';
  const items = noteChecklist(n ? n.note : '');
  box.hidden = !items.length;
  if (!items.length) return;
  const done = items.filter((i) => i.done).length;
  const head = document.createElement('div');
  head.className = 'd-check-head';
  head.innerHTML = `<span>Checklist</span><span>${done}/${items.length}</span>`;
  const bar = document.createElement('div');
  bar.className = 'd-progress';
  const fill = document.createElement('i');
  fill.style.width = (100 * done / items.length) + '%';
  bar.appendChild(fill);
  box.append(head, bar);
  for (const it of items) {
    const row = document.createElement('label');
    row.className = 'd-check' + (it.done ? ' done' : '');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = it.done;
    cb.addEventListener('change', () => toggleCheck(it.line, cb.checked));
    const t = document.createElement('span');
    t.textContent = it.text || '(empty item)';
    row.append(cb, t);
    box.appendChild(row);
  }
}

function renderDetailDue() {
  const info = dueInfo(els.dDue.value);
  els.dDueState.textContent = info ? (info.state === 'overdue' ? 'Overdue' : info.label) : '';
  els.dDueState.className = 'd-due-state ' + (info ? info.state : '');
  els.dDueClear.hidden = !els.dDue.value;
}

function autoGrow(ta) {
  ta.style.height = 'auto';
  ta.style.height = Math.min(Math.max(ta.scrollHeight, 140), window.innerHeight * 0.5) + 'px';
}

// Every change goes straight onto the card (and autosaves). The first change in a session records
// an undo point, so Ctrl+Z after closing the panel restores the card as it was when the panel opened.
function changeCard(fn) {
  const n = node(D.id);
  if (!n) return;
  if (!D.dirty) {
    pushHistory();
    D.dirty = true;
  }
  fn(n);
  scheduleSave();
  clearTimeout(D.saveTimer);
  D.saveTimer = setTimeout(refreshCardViews, 250);
}

function refreshCardViews() {
  if (!S.board) return;
  if (S.board.view === 'mindmap') {
    if (S.editing) return;
    renderMindmap();
    if (D.id) makeRoom(D.id);
  } else {
    renderKanban();
  }
}

function toggleCheck(line, done) {
  changeCard((n) => {
    const lines = String(n.note || '').split('\n');
    const m = CHECK_RE.exec(lines[line] || '');
    if (!m) return;
    lines[line] = `${m[1]}[${done ? 'x' : ' '}] ${m[3]}`;
    n.note = lines.join('\n');
  });
  els.dNote.value = node(D.id).note;
  renderDetailChecklist();
}

function closeDetails(silent) {
  if (!D.id) {
    els.details.hidden = true;
    return;
  }
  clearTimeout(D.saveTimer);
  const id = D.id;
  if (D.dirty) pushHistory();
  D.id = null;
  D.dirty = false;
  els.details.hidden = true;
  document.body.classList.remove('details-open');
  if (!silent) {
    refreshCardViews();
    if (S.board && S.board.view === 'mindmap' && node(id)) selectNode(id);
  }
}

// Keep the panel in step after undo/redo, deletes and view switches.
function syncDetails() {
  if (!D.id) return;
  if (!node(D.id)) return closeDetails(true);
  const active = document.activeElement;
  if (active !== els.dNote && active !== els.dTitle) fillDetails();
}

function insertChecklistItem() {
  const ta = els.dNote;
  const v = ta.value;
  const atLineStart = !v || v.endsWith('\n');
  ta.focus();
  ta.setSelectionRange(v.length, v.length);
  document.execCommand('insertText', false, (atLineStart ? '' : '\n') + '[ ] ');
}

function bindDetails() {
  els.dClose.addEventListener('click', () => closeDetails());
  els.dTitle.addEventListener('input', () => changeCard((n) => { n.text = els.dTitle.value; }));
  els.dTitle.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      els.dNote.focus();
    }
  });
  els.dNote.addEventListener('input', () => {
    changeCard((n) => { n.note = els.dNote.value; });
    autoGrow(els.dNote);
    renderDetailChecklist();
  });
  els.dNote.addEventListener('keydown', (e) => {
    // Enter on a checklist line starts the next item; Enter on an empty item ends the list.
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey) return;
    const ta = els.dNote;
    const pos = ta.selectionStart;
    const lineStart = ta.value.lastIndexOf('\n', pos - 1) + 1;
    const line = ta.value.slice(lineStart, pos);
    const m = CHECK_RE.exec(line);
    if (!m || ta.selectionEnd !== pos) return;
    e.preventDefault();
    if (!m[3].trim()) {
      ta.setSelectionRange(lineStart, pos);
      document.execCommand('insertText', false, '');
    } else {
      document.execCommand('insertText', false, '\n' + m[1] + '[ ] ');
    }
  });
  els.dDue.addEventListener('change', () => {
    changeCard((n) => { n.due = els.dDue.value || null; });
    renderDetailDue();
  });
  els.dDueClear.addEventListener('click', () => {
    els.dDue.value = '';
    changeCard((n) => { n.due = null; });
    renderDetailDue();
  });
  for (const b of els.details.querySelectorAll('[data-due]')) {
    b.addEventListener('click', () => {
      els.dDue.value = todayStr(Number(b.dataset.due));
      changeCard((n) => { n.due = els.dDue.value; });
      renderDetailDue();
    });
  }
  els.dAddCheck.addEventListener('click', insertChecklistItem);
  els.dDeleteNote.addEventListener('click', () => {
    if (!els.dNote.value) return;
    els.dNote.value = '';
    changeCard((n) => { n.note = ''; });
    autoGrow(els.dNote);
    renderDetailChecklist();
  });
  els.details.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
      e.preventDefault();
      e.stopPropagation();
      closeDetails();
    }
  });
  // Clicking outside the panel (but not on another card's note icon) closes it.
  document.addEventListener('pointerdown', (e) => {
    if (!D.id || els.details.contains(e.target)) return;
    if (e.target.closest('.meta-note, .mini-tb, .kcard')) return;
    closeDetails();
  });
}
