/* ═══════════════════════════════════════════════════════════
   MindMagic — mindmap ⇄ kanban with shared nodes & positions
   Zero dependencies. State lives in localStorage.
   ═══════════════════════════════════════════════════════════ */
'use strict';

/* ───────────────────────── utilities ───────────────────────── */
const $ = (s) => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 10);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const deepClone = (o) => JSON.parse(JSON.stringify(o));

/* ───────────────────────── date & file helpers ───────────────────────── */
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const isOverdue = (n) => !!n.due && n.due < todayStr();
function dueInDays(n) {
  if (!n.due) return null;
  const d = new Date(n.due + 'T00:00:00');
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return Math.round((d - t) / 86400000);
}
function fileBase() {
  return map().name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'mindmap';
}
function downloadBlob(filename, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 800);
}
function downloadText(filename, text, mime) {
  downloadBlob(filename, new Blob([text], { type: mime || 'text/plain;charset=utf-8' }));
}

const LS_KEY = 'mindmagic.v1';
const PALETTE = ['#8b5cf6', '#3b82f6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#94a3b8'];
const COL_COLORS = ['#64748b', '#3b82f6', '#8b5cf6', '#f59e0b', '#10b981', '#ec4899'];

let state = load() || seed();
const ui = {
  view: null, search: '', animate: false, filter: '',
  multi: new Set(), // several nodes marked with the selection box
  _selected: null,  // the single selected node
  get selected() { return this._selected; },
  set selected(id) { this._selected = id; this.multi.clear(); },
};
const isSelected = (id) => ui.selected === id || ui.multi.has(id);
let saveTimer = null;
let dragHeight = 54;

function load() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || !Array.isArray(s.maps) || !s.maps.length) return null;
    return s;
  } catch { return null; }
}

/* ───────────────────────── undo / redo ─────────────────────────
   histAnchor holds the state as of the last save. When a changed
   state is saved, the anchor (the pre-change state) becomes an
   undo point — so one undo step per burst of changes.            */
let undoStack = [];
let redoStack = [];
let histAnchor = null;

function save(noHist) {
  const now = JSON.stringify(state);
  if (!noHist) {
    if (histAnchor === null) histAnchor = now;
    else if (histAnchor !== now) {
      undoStack.push(histAnchor);
      if (undoStack.length > 80) undoStack.shift();
      redoStack = [];
    }
    histAnchor = now;
  }
  try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { console.warn('save failed', e); }
  scheduleFileWrite();
}
function saveSoon(noHist) { clearTimeout(saveTimer); saveTimer = setTimeout(() => save(noHist), 250); }

function undo() {
  if (!undoStack.length) return toast('↩ Nothing to undo');
  redoStack.push(JSON.stringify(state));
  state = JSON.parse(undoStack.pop());
  histAnchor = JSON.stringify(state);
  restoreFromHistory();
}
function redo() {
  if (!redoStack.length) return toast('↪ Nothing to redo');
  undoStack.push(JSON.stringify(state));
  state = JSON.parse(redoStack.pop());
  histAnchor = JSON.stringify(state);
  restoreFromHistory();
}
function restoreFromHistory() {
  if (!state.maps.find((m) => m.id === state.activeMap)) state.activeMap = state.maps[0].id;
  ui.selected = null;
  save(true);
  applyTheme();
  render();
}

/* ───────────────────────── seed data ───────────────────────── */
function seed() {
  const cols = (defs) => defs.map(([name, color, done]) => ({ id: uid(), name, color, done: !!done }));
  const launchCols = cols([
    ['Backlog', '#64748b', false], ['To Do', '#3b82f6', false],
    ['In Progress', '#8b5cf6', false], ['Review', '#f59e0b', false], ['Done', '#10b981', true],
  ]);
  const C = (i) => launchCols[i].id;

  const N = (title, opts = {}) => ({
    id: uid(), title, notes: '', color: opts.color || PALETTE[Math.floor(Math.random() * 5)],
    parentId: opts.parent ?? null, priority: opts.p || '', due: opts.due || '',
    tags: opts.tags || [], mind: opts.mind ? { x: opts.mind[0], y: opts.mind[1] } : null,
    kanban: opts.kb ? { col: opts.kb[0], order: opts.kb[1] } : null, collapsed: false,
  });

  const nodes = {};
  const add = (n) => { nodes[n.id] = n; return n; };

  const launch = add(N('🚀 Product Launch', { color: '#8b5cf6', mind: [60, 400] }));
  const mkt = add(N('📣 Marketing', { color: '#ec4899', parent: launch.id, mind: [390, 60], kb: [C(1), 2] }));
  const dev = add(N('🛠 Development', { color: '#3b82f6', parent: launch.id, mind: [390, 330], kb: [C(2), 1] }));
  const des = add(N('🎨 Design', { color: '#f59e0b', parent: launch.id, mind: [390, 600] }));
  const res = add(N('📊 Research', { color: '#10b981', parent: launch.id, mind: [390, 870], kb: [C(4), 0] }));

  add(N('Social campaign', { parent: mkt.id, mind: [720, 20], kb: [C(0), 0], tags: ['growth'], p: 'medium' }));
  add(N('Email blitz', { parent: mkt.id, mind: [720, 155], kb: [C(1), 1], due: '2026-12-20', tags: ['email'] }));
  add(N('Build API', { parent: dev.id, mind: [720, 290], kb: [C(2), 0], p: 'high', tags: ['backend'] }));
  add(N('Frontend polish', { parent: dev.id, mind: [720, 425], kb: [C(1), 0], p: 'low' }));
  add(N('Landing page', { parent: des.id, mind: [720, 555], kb: [C(3), 0], due: '2026-12-10' }));
  add(N('Brand kit', { parent: des.id, mind: [720, 690], kb: [C(4), 1] }));
  add(N('User interviews', { parent: res.id, mind: [720, 850], kb: [C(0), 1], tags: ['research'] }));
  add(N('💡 Wild idea', { color: '#06b6d4', tags: ['someday'] })); // no mind, no kanban → shows in both trays

  const goalCols = cols([['Someday', '#64748b', false], ['This quarter', '#8b5cf6', false], ['Habit', '#10b981', true]]);
  const gNodes = {};
  const gAdd = (n) => { gNodes[n.id] = n; return n; };
  const gN = (title, opts = {}) => {
    const n = { id: uid(), title, notes: '', color: opts.color || PALETTE[Math.floor(Math.random() * 5)], parentId: opts.parent ?? null, priority: '', due: '', tags: [], mind: opts.mind ? { x: opts.mind[0], y: opts.mind[1] } : null, kanban: opts.kb ? { col: goalCols[opts.kb[0]].id, order: opts.kb[1] } : null, collapsed: false };
    return gAdd(n);
  };
  const gRoot = gN('🌟 2026 Goals', { color: '#8b5cf6', mind: [80, 260] });
  const gHealth = gN('💪 Health', { parent: gRoot.id, color: '#10b981', mind: [420, 120], kb: [2, 0] });
  const gLearn = gN('📚 Learning', { parent: gRoot.id, color: '#3b82f6', mind: [420, 320] });
  const gFin = gN('💰 Finance', { parent: gRoot.id, color: '#f59e0b', mind: [420, 500], kb: [1, 0] });
  gN('Run a 10k', { parent: gHealth.id, mind: [760, 90], kb: [2, 1] });
  gN('Read 12 books', { parent: gLearn.id, mind: [760, 290], kb: [0, 0], tags: ['books'] });
  gN('Emergency fund', { parent: gFin.id, mind: [760, 470], kb: [1, 1], p: 'high' });
  gN('✈️ Travel more'); // unplaced everywhere

  return {
    settings: { theme: 'dark' },
    activeMap: launch.id,
    maps: [
      {
        id: launch.id, name: 'Product Launch', view: 'mind',
        camera: { x: 120, y: 60, s: 0.9 },
        columns: launchCols, nodes,
      },
      {
        id: gRoot.id, name: 'Personal Goals', view: 'kanban',
        camera: { x: 120, y: 60, s: 1 },
        columns: goalCols, nodes: gNodes,
      },
    ],
  };
}

/* ───────────────────────── state helpers ───────────────────────── */
const map = () => state.maps.find((m) => m.id === state.activeMap) || state.maps[0];
const node = (id) => map().nodes[id];
const allNodes = () => Object.values(map().nodes);
const childrenOf = (id) => allNodes().filter((n) => n.parentId === id);
function descendants(id, acc = []) {
  for (const c of childrenOf(id)) { acc.push(c); descendants(c.id, acc); }
  return acc;
}
function roots() {
  return allNodes().filter((n) => !n.parentId || !node(n.parentId));
}
function isVisible(n) {
  let p = n.parentId ? node(n.parentId) : null;
  while (p) { if (p.collapsed) return false; p = p.parentId ? node(p.parentId) : null; }
  return true;
}
function visibleNodes() { return allNodes().filter(isVisible); }
function unplacedMind() { return allNodes().filter((n) => !n.mind); }
function unplacedKanban() { return allNodes().filter((n) => !n.kanban || !map().columns.some((c) => c.id === n.kanban.col)); }
function cardsIn(colId) {
  return allNodes()
    .filter((n) => n.kanban && n.kanban.col === colId)
    .sort((a, b) => a.kanban.order - b.kanban.order);
}
function reindexColumn(colId) {
  cardsIn(colId).forEach((n, i) => { n.kanban.order = i; });
}
function matchesSearch(n) {
  if (!ui.search) return true;
  const q = ui.search.toLowerCase();
  return (n.title + ' ' + (n.notes || '') + ' ' + (n.tags || []).join(' ')).toLowerCase().includes(q);
}
function matchesAny(n) {
  if (!ui.search) return false;
  return matchesSearch(n) || descendants(n.id).some(matchesSearch);
}
function filterMatch(n) {
  switch (ui.filter) {
    case 'overdue': return isOverdue(n);
    case 'high': return n.priority === 'high';
    case 'today': return n.due === todayStr();
    case 'week': { const d = dueInDays(n); return d !== null && d >= 0 && d <= 7; }
    case 'notes': return !!String(n.notes || '').trim();
    case 'unplaced': return !n.mind || !n.kanban || !map().columns.some((c) => c.id === n.kanban.col);
    default: return true;
  }
}
function dimClass(n) {
  if (ui.filter && !filterMatch(n)) return 'search-dim';
  if (ui.search) return matchesAny(n) ? 'search-match' : 'search-dim';
  return null;
}

/* ───────────────────────── dom refs ───────────────────────── */
const els = {
  mapList: $('#mapList'), mapName: $('#mapName'), mapStats: $('#mapStats'),
  mindCanvas: $('#mindCanvas'), world: $('#world'), nodeLayer: $('#nodeLayer'),
  mindSvg: $('#mindSvg'), mindEmpty: $('#mindEmpty'), mindGrid: $('#mindGrid'),
  mindView: $('#mindView'), mindTray: $('#mindTray'), mindTrayItems: $('#mindTrayItems'),
  kanbanView: $('#kanbanView'), kbColumns: $('#kbColumns'),
  kbTray: $('#kbTray'), kbTrayItems: $('#kbTrayItems'),
  zoomLabel: $('#zoomLabel'), searchInput: $('#searchInput'), searchBox: null,
  progressFill: $('#progressFill'), progressText: $('#progressText'),
  modalOverlay: $('#modalOverlay'), helpOverlay: $('#helpOverlay'),
  ctxMenu: $('#ctxMenu'), toast: $('#toast'), moreMenu: $('#moreMenu'),
};
els.searchBox = els.searchInput.closest('.search-box');

/* ───────────────────────── toast ───────────────────────── */
let toastTimer = null;
function toast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2200);
}

/* ───────────────────────── render: shell ───────────────────────── */
function render() {
  const m = map();
  ui.view = m.view;
  document.body.dataset.activeView = m.view;
  renderSidebar();
  renderTopbar();
  document.querySelectorAll('.vt-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === m.view));
  els.mindView.classList.toggle('hidden', m.view !== 'mind');
  els.kanbanView.classList.toggle('hidden', m.view !== 'kanban');
  if (m.view === 'mind') renderMind(); else renderKanban();
}

function renderSidebar() {
  els.mapList.innerHTML = '';
  for (const mp of state.maps) {
    const item = document.createElement('div');
    item.className = 'map-item' + (mp.id === map().id ? ' active' : '');
    const count = Object.keys(mp.nodes).length;
    item.innerHTML = `
      <div class="map-dot"></div>
      <div class="map-item-info">
        <div class="map-item-name">${esc(mp.name)}</div>
        <div class="map-item-meta">${count} node${count === 1 ? '' : 's'}</div>
      </div>
      <button class="map-item-delete" title="Delete map">×</button>`;
    item.addEventListener('click', (e) => {
      if (e.target.closest('.map-item-delete')) return;
      state.activeMap = mp.id; ui.selected = null; save(true); render();
    });
    item.querySelector('.map-item-name').addEventListener('dblclick', (e) => {
      e.stopPropagation();
      startInlineRename(item.querySelector('.map-item-name'), mp, (v) => { mp.name = v || mp.name; save(); render(); });
    });
    item.querySelector('.map-item-delete').addEventListener('click', () => deleteMap(mp.id));
    els.mapList.appendChild(item);
  }
}

function startInlineRename(el, obj, done) {
  const input = document.createElement('input');
  input.className = 'map-rename-input';
  input.value = obj.name ?? obj.title ?? '';
  el.replaceWith(input);
  input.focus(); input.select();
  const commit = () => done(input.value.trim());
  input.addEventListener('blur', commit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') input.blur();
    if (e.key === 'Escape') { input.value = obj.name ?? obj.title ?? ''; input.blur(); }
  });
}

function renderTopbar() {
  const m = map();
  if (document.activeElement !== els.mapName) els.mapName.value = m.name;
  const total = allNodes().length;
  const doneCols = m.columns.filter((c) => c.done).map((c) => c.id);
  const doneCount = allNodes().filter((n) => n.kanban && doneCols.includes(n.kanban.col)).length;
  const pct = total ? Math.round((doneCount / total) * 100) : 0;
  els.progressFill.style.width = pct + '%';
  els.progressText.textContent = pct + '%';
  els.mapStats.textContent = m.view === 'mind'
    ? `${total} nodes · ${roots().length} root${roots().length === 1 ? '' : 's'}`
    : `${doneCount}/${total} cards done`;
}

/* ───────────────────────── render: mindmap ───────────────────────── */
const nodeEls = {};

function applyCamera() {
  const c = map().camera;
  els.world.style.transform = `translate(${c.x}px, ${c.y}px) scale(${c.s})`;
  els.mindGrid.style.backgroundPosition = `${c.x}px ${c.y}px`;
  els.zoomLabel.textContent = Math.round(c.s * 100) + '%';
}

function renderMind() {
  const m = map();
  applyCamera();
  els.nodeLayer.innerHTML = '';
  for (const k in nodeEls) delete nodeEls[k];
  const vis = visibleNodes().filter((n) => n.mind); // unplaced nodes live in the tray
  vis.forEach((n) => els.nodeLayer.appendChild(buildNodeEl(n)));
  renderLines();
  els.mindEmpty.classList.toggle('hidden', allNodes().length > 0);
  renderMindTray();
}

function buildNodeEl(n) {
  const el = document.createElement('div');
  el.className = 'mm-node' + (isSelected(n.id) ? ' selected' : '');
  el.dataset.id = n.id;
  el.style.left = n.mind.x + 'px';
  el.style.top = n.mind.y + 'px';
  el.style.setProperty('--nc', n.color);
  if (ui.animate) el.classList.add('animating');
  const dim = dimClass(n);
  if (dim) el.classList.add(dim);
  const kidCount = childrenOf(n.id).length;
  const metaChips = [];
  if (n.priority) metaChips.push(`<span class="chip prio-${n.priority}">${n.priority === 'high' ? '🔴' : n.priority === 'medium' ? '🟡' : '🟢'} ${n.priority}</span>`);
  if (n.due) {
    const overdue = new Date(n.due) < new Date(new Date().toDateString());
    metaChips.push(`<span class="chip ${overdue ? 'due-overdue' : ''}">📅 ${n.due}</span>`);
  }
  (n.tags || []).forEach((t) => metaChips.push(`<span class="chip tag">#${esc(t)}</span>`));
  if (n.notes) metaChips.push(`<span class="chip">📝</span>`);
  el.innerHTML = `
    <div class="mm-node-bar"></div>
    <div class="mm-node-body">
      <div class="mm-node-title">${esc(n.title)}</div>
      <div class="mm-node-meta">${metaChips.join('')}</div>
    </div>
    <div class="mm-node-actions">
      <button class="node-fab link-fab" data-act="link" title="Drag onto another node to link / unlink">🔗</button>
      <button class="node-fab" data-act="add-child" title="Add child node">＋</button>
      <button class="node-fab" data-act="edit" title="Edit (or double-click)">✎</button>
    </div>
    ${kidCount ? `<button class="mm-collapse-btn" data-act="collapse">${n.collapsed ? '▸ ' + descendants(n.id).length : '▾'}</button>` : ''}`;

  nodeEls[n.id] = el;
  wireNodeEl(el, n);
  return el;
}

function branchPath(p, n, stroke) {
  const a = nodeBox(p), b = nodeBox(n);
  const x1 = a.x + a.w, y1 = a.y + a.h / 2;
  const x2 = b.x, y2 = b.y + b.h / 2;
  const dx = Math.max(50, (x2 - x1) / 2);
  return `<path d="M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}" fill="none" ${stroke} stroke-linecap="round"/>`;
}

function renderLines() {
  const dragged = ndrag?.moved ? ndrag.tops : [];
  const parts = [];
  for (const n of visibleNodes()) {
    if (!n.parentId || !n.mind) continue;
    const p = node(n.parentId);
    if (!p || !p.mind || !isVisible(p)) continue;
    if (dragged.some((t) => t.n === n)) continue; // drawn below, with live feedback
    parts.push(branchPath(p, n, `stroke="${n.color}" stroke-opacity="0.45" stroke-width="2.2"`));
  }
  dragged.forEach((t) => parts.push(draggedBranchPath(t)));
  // cross-links (dashed)
  const seenPairs = new Set();
  for (const n of visibleNodes()) {
    if (!n.mind || !(n.links || []).length) continue;
    for (const lid of n.links) {
      const t = node(lid);
      if (!t || !t.mind || !isVisible(t)) continue;
      const key = [n.id, lid].sort().join('|');
      if (seenPairs.has(key)) continue;
      seenPairs.add(key);
      const [x1, y1] = edgeAnchor(nodeBox(n), nodeBox(t));
      const [x2, y2] = edgeAnchor(nodeBox(t), nodeBox(n));
      parts.push(`<path d="M ${x1} ${y1} L ${x2} ${y2}" fill="none" stroke="#06b6d4" stroke-opacity="0.75" stroke-width="2" stroke-dasharray="7 5" stroke-linecap="round"/>`);
    }
  }
  els.mindSvg.innerHTML = parts.join('');
}

function renderMindTray() {
  const items = unplacedMind();
  els.mindTrayItems.innerHTML = '';
  els.mindTray.classList.toggle('hidden', items.length === 0);
  if (!items.length) return;
  for (const n of items) {
    const el = document.createElement('div');
    el.className = 'mini-card';
    el.draggable = true;
    el.dataset.id = n.id;
    el.style.setProperty('--nc', n.color);
    el.innerHTML = `<div class="mini-card-title">${esc(n.title)}</div>` + miniMeta(n);
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'mm', id: n.id }));
      e.dataTransfer.effectAllowed = 'move';
      el.classList.add('dragging');
    });
    el.addEventListener('dragend', () => el.classList.remove('dragging'));
    el.addEventListener('dblclick', () => openNodeModal(n.id));
    els.mindTrayItems.appendChild(el);
  }
}

function miniMeta(n) {
  const chips = [];
  if (n.priority) chips.push(`<span class="chip prio-${n.priority}">${n.priority === 'high' ? '🔴' : n.priority === 'medium' ? '🟡' : '🟢'}</span>`);
  (n.tags || []).slice(0, 2).forEach((t) => chips.push(`<span class="chip tag">#${esc(t)}</span>`));
  return chips.length ? `<div class="mini-card-meta">${chips.join('')}</div>` : '';
}

/* ───────────────────────── mindmap interactions ───────────────────────── */
let ndrag = null; // active node drag, see wireNodeEl

/* Pulling nodes away from their parent snaps the branch line. Stopping (or releasing)
   close to another node connects them to it; nothing connects while they are moving.
   A new connection then sticks for the rest of the drag, so the nodes can be placed
   right away, until they are pulled apart again. Works the same for one node and for a
   selected group. All distances are gaps between node edges in world units, and nothing
   is committed until the pointer is released. */
const SNAP_MIN = 340;     // a line never snaps while the gap is shorter than this…
const SNAP_STRETCH = 200; // …or before it was stretched this much during the drag
const JOIN_GAP = 36;      // loose nodes connect to a node this close
const JOIN_HOLD = 150;    // ms the pointer must rest before loose nodes connect
const SWITCH_HOLD = 300;  // ms it must rest before connected nodes switch to a node they touch
const REST_SLOP = 3;      // px the pointer may tremble and still count as resting

function boxGap(a, b) {
  const dx = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), 0);
  const dy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h), 0);
  return Math.hypot(dx, dy);
}

function startNodeDrag(n, el, e) {
  const ids = new Set(ui.multi.has(n.id) ? ui.multi : [n.id]);
  const start = (x) => ({ n: x, ox: x.mind.x, oy: x.mind.y });
  const moving = [...ids].map(node).filter((x) => x?.mind).map(start);
  const underMoving = (x) => { // has an ancestor that is being dragged
    for (let p = node(x.parentId); p; p = node(p.parentId)) if (ids.has(p.id)) return true;
    return false;
  };
  // only the topmost dragged nodes change parent; connections inside the group are kept
  const tops = moving.filter((m) => !underMoving(m.n)).map(({ n: t }) => {
    const parent = t.parentId ? node(t.parentId) : null;
    const gap0 = parent?.mind ? boxGap(nodeBox(t), nodeBox(parent)) : 0;
    return {
      n: t, parentId: parent ? parent.id : null,
      linkId: parent ? parent.id : null, // current connection, sticky during the drag
      limit: Math.max(SNAP_MIN, gap0 + SNAP_STRETCH),
      tension: 0,
      branch: descendants(t.id).filter((d) => d.mind && !ids.has(d.id)).map(start),
    };
  });
  // connecting to a dragged node or anything below it would create a loop
  const targets = visibleNodes().filter((t) => t.mind && !ids.has(t.id) && !underMoving(t));
  ndrag = {
    id: n.id, el, sx: e.clientX, sy: e.clientY, ox: n.mind.x, oy: n.mind.y, moved: false, s: map().camera.s,
    moving, tops, targets,
    // neighbours that were already close do not count until the drag has left them or gone some
    // distance, so nudging nodes in a tight map is safe
    ignore: new Set(targets.filter((t) => moving.some((m) => boxGap(nodeBox(m.n), nodeBox(t)) <= JOIN_GAP)).map((t) => t.id)),
    targetId: null,  // node that will be connected to when the pointer rests or is released
    relinked: false, // a new connection was made during this drag
    rest: null, restTimer: null,
  };
}

const gapToNode = (n, id) => { const t = node(id); return t?.mind ? boxGap(nodeBox(n), nodeBox(t)) : 0; };

function moveNodeDrag(d, e) {
  const dx = (e.clientX - d.sx) / d.s, dy = (e.clientY - d.sy) / d.s;
  for (const m of d.moving) { m.n.mind.x = m.ox + dx; m.n.mind.y = m.oy + dy; placeNodeEl(m.n); }

  d.targetId = null;
  if (!e.shiftKey) { // Shift: leave connections as they are
    updateDragLinks(d);
    d.targetId = findDragTarget(d, toWorld(e.clientX, e.clientY), Math.hypot(dx, dy));
  }
  if (!d.rest || Math.hypot(e.clientX - d.rest.x, e.clientY - d.rest.y) > REST_SLOP) {
    d.rest = { x: e.clientX, y: e.clientY };
    clearTimeout(d.restTimer);
    d.restTimer = setTimeout(() => {
      if (ndrag !== d || !d.targetId) return;
      connectDragTarget(d);
      showDragState(d);
    }, d.tops.some((t) => !t.linkId) ? JOIN_HOLD : SWITCH_HOLD);
  }
  showDragState(d);
}

function placeNodeEl(n) {
  const el = nodeEls[n.id];
  if (el) { el.style.left = n.mind.x + 'px'; el.style.top = n.mind.y + 'px'; }
}

// snap lines that are stretched too far, mend them when the nodes move back
function updateDragLinks(d) {
  const tooFar = (t, id) => gapToNode(t.n, id) > t.limit;
  // siblings come loose together
  const broken = new Set(d.tops.filter((t) => t.linkId && tooFar(t, t.linkId)).map((t) => t.linkId));
  for (const t of d.tops) {
    if (broken.has(t.linkId)) t.linkId = null;
    else if (!t.linkId && t.parentId && !d.relinked
      && !d.tops.some((o) => o.parentId === t.parentId && tooFar(o, o.parentId))) t.linkId = t.parentId;
    t.tension = t.linkId ? clamp((gapToNode(t.n, t.linkId) - t.limit * 0.6) / (t.limit * 0.4), 0, 1) : 0;
  }
}

// of the nodes within reach, the one nearest the pointer
function findDragTarget(d, pointer, travelled) {
  const loose = d.tops.some((t) => !t.linkId);
  const grabbed = nodeBox(node(d.id));
  const boxes = d.moving.map((m) => nodeBox(m.n));
  const at = { ...pointer, w: 0, h: 0 };
  const nearness = (t) => {
    const b = nodeBox(t);
    return [boxGap(at, b), Math.hypot(at.x - b.x - b.w / 2, at.y - b.y - b.h / 2)];
  };
  const nearer = (a, b) => a[0] - b[0] || a[1] - b[1];
  if (travelled > JOIN_GAP * 2) d.ignore.clear();
  let best = null;
  for (const t of d.targets) {
    const gap = Math.min(...boxes.map((b) => boxGap(b, nodeBox(t))));
    if (gap > JOIN_GAP) d.ignore.delete(t.id);
    if (d.ignore.has(t.id)) continue;
    // loose nodes only have to get close, connected ones must be dragged onto their new parent
    if (loose ? gap > JOIN_GAP : boxGap(grabbed, nodeBox(t)) > 0) continue;
    const near = nearness(t);
    if (!best || nearer(near, best.near) < 0) best = { id: t.id, near };
  }
  if (!best || d.tops.every((t) => t.linkId === best.id)) return null;
  // on top of both the current parent and another node: the nearest one keeps them
  const link = d.tops[0].linkId;
  if (link && d.tops.every((t) => t.linkId === link) && node(link)?.mind
    && boxGap(grabbed, nodeBox(node(link))) === 0 && nearer(nearness(node(link)), best.near) <= 0) return null;
  return best.id;
}

function connectDragTarget(d) {
  const id = d.targetId;
  const onto = gapToNode(node(d.id), id) === 0;
  for (const t of d.tops) {
    if (t.linkId && !onto) continue; // still attached elsewhere and not dragged onto the target
    t.linkId = id;
    t.limit = Math.max(SNAP_MIN, gapToNode(t.n, id) + SNAP_STRETCH);
    t.tension = 0;
  }
  d.relinked = true;
  d.targetId = null;
}

// a branch that changes parent travels as a whole
function carryBranches(d) {
  const grabbed = node(d.id);
  for (const t of d.tops) {
    const changed = t.linkId !== t.parentId;
    for (const b of t.branch) {
      b.n.mind.x = b.ox + (changed ? grabbed.mind.x - d.ox : 0);
      b.n.mind.y = b.oy + (changed ? grabbed.mind.y - d.oy : 0);
      placeNodeEl(b.n);
    }
  }
}

function showDragState(d) {
  carryBranches(d);
  document.querySelectorAll('.mm-node.drop-target').forEach((x) => x.classList.remove('drop-target'));
  const changed = d.tops.filter((t) => t.linkId !== t.parentId);
  for (const t of d.tops) nodeEls[t.n.id]?.classList.toggle('detaching', !t.linkId && !!t.parentId);
  const linked = changed.find((t) => t.linkId);
  const showId = d.targetId || linked?.linkId;
  if (showId) nodeEls[showId]?.classList.add('drop-target');
  if (d.targetId) d.el.dataset.hint = `Stop here to connect to “${node(d.targetId).title}”`;
  else if (linked) d.el.dataset.hint = `🌿 Connected to “${node(linked.linkId).title}”`;
  else if (changed.length) d.el.dataset.hint = '✂ Release to detach';
  else delete d.el.dataset.hint;
  renderLines();
}

function draggedBranchPath(t) {
  const p = node(t.linkId);
  if (!p || !p.mind) return '';
  const isNew = p.id !== t.parentId;
  // the line reddens and thins out as it is stretched
  const stroke = `color-mix(in srgb, #ef4444 ${Math.round(t.tension * 100)}%, ${isNew ? '#06b6d4' : t.n.color})`;
  const width = isNew ? 3.2 - 2 * t.tension : 2.2 - t.tension;
  return branchPath(p, t.n, `style="stroke:${stroke}" stroke-opacity="${isNew ? 0.95 : 0.45 + t.tension * 0.45}" stroke-width="${width}"`);
}

function endNodeDrag() {
  const d = ndrag;
  ndrag = null;
  clearTimeout(d.restTimer);
  d.el.classList.remove('dragging');
  delete d.el.dataset.hint;
  els.mindCanvas.classList.remove('node-dragging');
  document.querySelectorAll('.mm-node.drop-target, .mm-node.detaching').forEach((x) => x.classList.remove('drop-target', 'detaching'));
  return d;
}

function dropNodeDrag() {
  const d = endNodeDrag();
  if (d.targetId) { connectDragTarget(d); carryBranches(d); }
  const changed = d.tops.filter((t) => t.linkId !== t.parentId);
  if (!changed.length) { renderLines(); saveSoon(); return; }
  for (const t of changed) {
    t.n.parentId = t.linkId;
    if (t.linkId) node(t.linkId).collapsed = false;
  }
  save(); render();
  const what = (ts) => ts.length === 1 ? `“${ts[0].n.title}”` : `${ts.length} nodes`;
  const joined = changed.filter((t) => t.linkId);
  if (joined.length) toast(`🌿 Connected ${what(joined)} under “${node(joined[0].linkId).title}”`);
  else toast(`✂ Detached ${what(changed)}` + (changed.length === 1 ? ` from “${node(changed[0].parentId).title}”` : ''));
}

function cancelNodeDrag() {
  const d = endNodeDrag();
  for (const m of [...d.moving, ...d.tops.flatMap((t) => t.branch)]) { m.n.mind.x = m.ox; m.n.mind.y = m.oy; }
  render();
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && ndrag?.moved) { e.stopPropagation(); cancelNodeDrag(); }
}, true);

function wireNodeEl(el, n) {
  el.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) { e.stopPropagation(); return; }
    if (e.button !== 0) return;
    e.stopPropagation();
    startNodeDrag(n, el, e);
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!ndrag || ndrag.el !== el) return;
    const dx = (e.clientX - ndrag.sx) / ndrag.s;
    const dy = (e.clientY - ndrag.sy) / ndrag.s;
    if (!ndrag.moved && Math.hypot(dx, dy) < 3.5) return;
    if (!ndrag.moved) { ndrag.moved = true; el.classList.add('dragging'); els.mindCanvas.classList.add('node-dragging'); }
    moveNodeDrag(ndrag, e);
  });
  const up = () => {
    if (!ndrag || ndrag.el !== el) return;
    if (ndrag.moved) { dropNodeDrag(); return; }
    endNodeDrag();
    ui.selected = ui.selected === n.id ? null : n.id;
    render();
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', () => { if (ndrag && ndrag.el === el) cancelNodeDrag(); });

  el.addEventListener('dblclick', (e) => { e.stopPropagation(); openNodeModal(n.id); });
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault(); e.stopPropagation();
    showCtx(e.clientX, e.clientY, nodeCtxItems(n.id));
  });
  el.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const act = btn.dataset.act;
      if (act === 'link') return; // handled by pointer-drag
      if (act === 'add-child') addChild(n.id);
      if (act === 'edit') openNodeModal(n.id);
      if (act === 'collapse') { n.collapsed = !n.collapsed; save(); render(); }
    });
  });
  const linkFab = el.querySelector('[data-act="link"]');
  if (linkFab) linkFab.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    startLinkDrag(n.id, linkFab, e);
  });
}

/* Canvas background: right-drag (or one finger) pans, left-drag draws a selection box.
   A right press that never moves is a plain right-click and opens the context menu. */
const DRAG_SLOP = 4; // px before a press counts as a drag

function startPan(e, onEnd) {
  const c = map().camera;
  const start = { x: e.clientX, y: e.clientY, cx: c.x, cy: c.y };
  let moved = false;
  const move = (ev) => {
    const dx = ev.clientX - start.x, dy = ev.clientY - start.y;
    if (!moved && Math.hypot(dx, dy) < DRAG_SLOP) return;
    if (!moved) { // capture only now: capturing on press would redirect a plain right-click to the canvas
      moved = true;
      els.mindCanvas.setPointerCapture(e.pointerId);
      els.mindCanvas.classList.add('panning');
    }
    c.x = start.cx + dx; c.y = start.cy + dy;
    applyCamera();
  };
  const end = (ev) => {
    els.mindCanvas.classList.remove('panning');
    els.mindCanvas.removeEventListener('pointermove', move);
    els.mindCanvas.removeEventListener('pointerup', end);
    els.mindCanvas.removeEventListener('pointercancel', end);
    if (moved) saveSoon(true);
    onEnd?.(moved || ev.type === 'pointercancel');
  };
  els.mindCanvas.addEventListener('pointermove', move);
  els.mindCanvas.addEventListener('pointerup', end);
  els.mindCanvas.addEventListener('pointercancel', end);
}

// The contextmenu event comes on press on Linux/macOS but after release on Windows.
let rightPress = null;   // {menu} while the right button is down; menu = the held-back event
let swallowMenu = false; // a pan just ended, ignore the contextmenu that follows it

els.mindCanvas.addEventListener('pointerdown', (e) => {
  swallowMenu = false;
  if (e.button !== 2) return;
  const press = rightPress = { menu: null };
  startPan(e, (panned) => {
    rightPress = null;
    if (panned) { swallowMenu = true; setTimeout(() => { swallowMenu = false; }, 100); return; }
    if (press.menu) press.menu.target.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, clientX: press.menu.clientX, clientY: press.menu.clientY,
    }));
  });
}, true);
window.addEventListener('contextmenu', (e) => {
  if (!rightPress && !swallowMenu) return;
  e.preventDefault(); e.stopPropagation();
  if (rightPress) rightPress.menu = { target: e.target, clientX: e.clientX, clientY: e.clientY };
  swallowMenu = false;
}, true);

function paintSelection() {
  for (const id in nodeEls) nodeEls[id].classList.toggle('selected', isSelected(id));
}

els.mindCanvas.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.mm-node') || e.button !== 0) return;
  ui.selected = null;
  paintSelection();
  if (e.pointerType === 'touch') startPan(e); // fingers have no right button
  else startMarquee(e);
});

function startMarquee(e) {
  const from = toWorld(e.clientX, e.clientY);
  const candidates = visibleNodes().filter((n) => n.mind);
  let box = null;
  els.mindCanvas.setPointerCapture(e.pointerId);
  const move = (ev) => {
    if (!box) {
      if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < DRAG_SLOP) return;
      box = document.createElement('div');
      box.className = 'marquee';
      els.world.appendChild(box);
    }
    const to = toWorld(ev.clientX, ev.clientY);
    const x = Math.min(from.x, to.x), y = Math.min(from.y, to.y);
    const w = Math.abs(to.x - from.x), h = Math.abs(to.y - from.y);
    box.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-width:${1.5 / map().camera.s}px`;
    const hits = candidates.filter((n) => boxGap({ x, y, w, h }, nodeBox(n)) === 0);
    // one hit is an ordinary selection, so every single-node action keeps working
    ui.selected = hits.length === 1 ? hits[0].id : null;
    if (hits.length > 1) hits.forEach((n) => ui.multi.add(n.id));
    paintSelection();
  };
  const end = () => {
    box?.remove();
    els.mindCanvas.removeEventListener('pointermove', move);
    els.mindCanvas.removeEventListener('pointerup', end);
    els.mindCanvas.removeEventListener('pointercancel', end);
  };
  els.mindCanvas.addEventListener('pointermove', move);
  els.mindCanvas.addEventListener('pointerup', end);
  els.mindCanvas.addEventListener('pointercancel', end);
}

els.mindCanvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const c = map().camera;
  const factor = Math.exp(-e.deltaY * 0.0013);
  const ns = clamp(c.s * factor, 0.25, 2.5);
  const rect = els.mindCanvas.getBoundingClientRect();
  const px = e.clientX - rect.left, py = e.clientY - rect.top;
  c.x = px - (px - c.x) * (ns / c.s);
  c.y = py - (py - c.y) * (ns / c.s);
  c.s = ns;
  applyCamera(); saveSoon(true);
}, { passive: false });

// drop unplaced nodes onto canvas — or straight onto a node to make them its child
els.mindCanvas.addEventListener('dragover', (e) => {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  document.querySelectorAll('.mm-node.drop-target').forEach((x) => x.classList.remove('drop-target'));
  const t = e.target.closest?.('.mm-node');
  if (t) t.classList.add('drop-target');
});
els.mindCanvas.addEventListener('drop', (e) => {
  e.preventDefault();
  let data;
  try { data = JSON.parse(e.dataTransfer.getData('text/plain')); } catch { return; }
  if (data.kind !== 'mm') return;
  const n = node(data.id);
  if (!n) return;
  document.querySelectorAll('.mm-node.drop-target').forEach((x) => x.classList.remove('drop-target'));
  const w = toWorld(e.clientX, e.clientY);
  const wx = Math.round(w.x - 100), wy = Math.round(w.y - 30);
  const targetEl = e.target.closest?.('.mm-node');
  if (targetEl && targetEl.dataset.id !== n.id) {
    const p = node(targetEl.dataset.id);
    if (p) {
      n.parentId = p.id;
      n.mind = { x: wx, y: wy };
      p.collapsed = false;
      save(); render();
      toast(`🌿 Connected “${n.title}” under “${p.title}”`);
      return;
    }
  }
  n.mind = { x: wx, y: wy };
  save(); render(); toast('📍 Placed on canvas');
});

// right-click on empty canvas → context menu
els.mindCanvas.addEventListener('contextmenu', (e) => {
  if (e.target.closest('.mm-node')) return; // node menu is handled by the node
  e.preventDefault();
  const world = toWorld(e.clientX, e.clientY);
  showCtx(e.clientX, e.clientY, [
    { label: '＋ New node here', fn: () => newMindNodeAt(world) },
    { label: clipNode ? `📌 Paste “${clipNode.title}” here` : '📌 Paste here', fn: () => pasteNode(world) },
    { label: '＋ Add multiple nodes…', fn: openBulkModal },
    { sep: true },
    { label: '▾ Collapse all', fn: () => collapseAll(true) },
    { label: '▸ Expand all', fn: () => collapseAll(false) },
    { sep: true },
    { label: '✨ Auto-arrange', fn: autoLayout },
    { label: '⛶ Fit to screen', fn: fitView },
  ]);
});

/* ───────────────────────── quick connect (cross-links) ───────────────────────── */
function toWorld(cx, cy) {
  const rect = els.mindCanvas.getBoundingClientRect();
  const c = map().camera;
  return { x: (cx - rect.left - c.x) / c.s, y: (cy - rect.top - c.y) / c.s };
}
function nodeBox(n) {
  const el = nodeEls[n.id];
  return { x: n.mind.x, y: n.mind.y, w: el ? el.offsetWidth : 200, h: el ? el.offsetHeight : 70 };
}
function edgeAnchor(a, toward) { // point on box a's edge facing the center of `toward`
  const cx = a.x + a.w / 2, cy = a.y + a.h / 2;
  const tx = toward.x + toward.w / 2, ty = toward.y + toward.h / 2;
  const dx = tx - cx, dy = ty - cy;
  if (!dx && !dy) return [cx, cy];
  const s = Math.min((a.w / 2 + 6) / Math.abs(dx || 1e-6), (a.h / 2 + 6) / Math.abs(dy || 1e-6));
  return [cx + dx * s, cy + dy * s];
}
const isLinked = (a, b) => !!(node(a)?.links || []).includes(b);

function toggleLink(aId, bId) {
  const a = node(aId), b = node(bId);
  if (!a || !b || aId === bId) return;
  a.links = a.links || [];
  b.links = b.links || [];
  const i = a.links.indexOf(bId);
  if (i >= 0) {
    a.links.splice(i, 1);
    b.links = b.links.filter((x) => x !== aId);
    toast('🔗 Unlinked');
  } else {
    a.links.push(bId);
    b.links.push(aId);
    toast(`🔗 Linked “${a.title}” ⇄ “${b.title}”`);
  }
  save(); render();
}

let linkDrag = null; // {fromId, path}
function startLinkDrag(fromId, btn, e) {
  const from = node(fromId);
  if (!from || !from.mind) return;
  linkDrag = { fromId };
  els.mindCanvas.classList.add('linking');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('class', 'link-temp');
  els.mindSvg.appendChild(path);
  linkDrag.path = path;
  btn.setPointerCapture(e.pointerId);

  const move = (ev) => {
    const w = toWorld(ev.clientX, ev.clientY);
    const a = nodeBox(from);
    const [x1, y1] = edgeAnchor(a, { x: w.x - 2, y: w.y - 2, w: 4, h: 4 });
    path.setAttribute('d', `M ${x1} ${y1} L ${w.x} ${w.y}`);
    document.querySelectorAll('.mm-node.link-target').forEach((x) => x.classList.remove('link-target'));
    const tEl = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.mm-node');
    if (tEl && tEl.dataset.id !== fromId) tEl.classList.add('link-target');
  };
  const onKey = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); finish(null, true); } };
  const finish = (ev, cancelled) => {
    btn.removeEventListener('pointermove', move);
    document.removeEventListener('keydown', onKey, true);
    path.remove();
    els.mindCanvas.classList.remove('linking');
    document.querySelectorAll('.mm-node.link-target').forEach((x) => x.classList.remove('link-target'));
    linkDrag = null;
    if (cancelled || !ev) return;
    const tEl = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.mm-node');
    if (tEl && tEl.dataset.id !== fromId) toggleLink(fromId, tEl.dataset.id);
  };
  btn.addEventListener('pointermove', move);
  btn.addEventListener('pointerup', (ev) => finish(ev, false), { once: true });
  btn.addEventListener('pointercancel', () => finish(null, true), { once: true });
  document.addEventListener('keydown', onKey, true);
}

/* ───────────────────────── mindmap tools ───────────────────────── */
function zoomBy(factor) {
  const c = map().camera;
  const rect = els.mindCanvas.getBoundingClientRect();
  const px = rect.width / 2, py = rect.height / 2;
  const ns = clamp(c.s * factor, 0.25, 2.5);
  c.x = px - (px - c.x) * (ns / c.s);
  c.y = py - (py - c.y) * (ns / c.s);
  c.s = ns;
  applyCamera(); saveSoon(true);
}

function resetZoom() {
  const c = map().camera;
  c.s = 1; applyCamera(); saveSoon(true);
}

function fitView() {
  const m = map();
  const vis = visibleNodes().filter((n) => n.mind);
  if (!vis.length) return;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const n of vis) {
    const el = nodeEls[n.id];
    const w = el ? el.offsetWidth : 200, h = el ? el.offsetHeight : 70;
    minX = Math.min(minX, n.mind.x); minY = Math.min(minY, n.mind.y);
    maxX = Math.max(maxX, n.mind.x + w); maxY = Math.max(maxY, n.mind.y + h);
  }
  const rect = els.mindCanvas.getBoundingClientRect();
  const pad = 60;
  const s = clamp(Math.min((rect.width - pad * 2) / (maxX - minX), (rect.height - pad * 2) / (maxY - minY)), 0.25, 1.4);
  m.camera.s = s;
  m.camera.x = (rect.width - (maxX - minX) * s) / 2 - minX * s;
  m.camera.y = (rect.height - (maxY - minY) * s) / 2 - minY * s;
  applyCamera(); saveSoon(true);
}

function autoLayout() {
  const m = map();
  const NS = m.nodes;
  const kids = (id) => Object.values(NS).filter((n) => n.parentId === id)
    .sort((a, b) => (a.mind?.y ?? 0) - (b.mind?.y ?? 0));
  let cursor = 40;
  const place = (n, depth) => {
    n.mind = n.mind || { x: 0, y: 0 };
    n.mind.x = 60 + depth * 310;
    const ks = kids(n.id);
    if (!ks.length) { n.mind.y = cursor; cursor += 128; }
    else { ks.forEach((k) => place(k, depth + 1)); n.mind.y = (ks[0].mind.y + ks[ks.length - 1].mind.y) / 2; }
  };
  const rs = roots().sort((a, b) => (a.mind?.y ?? 0) - (b.mind?.y ?? 0));
  rs.forEach((r) => { place(r, 0); cursor += 70; });
  ui.animate = true;
  render();
  setTimeout(() => { ui.animate = false; fitView(); }, 500);
  saveSoon();
  toast('✨ Auto-arranged');
}

/* ───────────────────────── node CRUD ───────────────────────── */
function newMindNode() {
  const m = map();
  const rect = els.mindCanvas.getBoundingClientRect();
  const c = m.camera;
  const parent = ui.selected ? node(ui.selected) : null;
  const base = (parent && parent.mind)
    ? { x: parent.mind.x + 310, y: parent.mind.y + 60 }
    : {
        x: Math.round((rect.width / 2 - c.x) / c.s - 100),
        y: Math.round((rect.height / 2 - c.y) / c.s - 30),
      };
  const n = {
    id: uid(), title: 'New idea', notes: '', color: PALETTE[Math.floor(Math.random() * 5)],
    parentId: parent ? parent.id : null,
    priority: '', due: '', tags: [],
    mind: {
      x: base.x + Math.round(Math.random() * 40 - 20),
      y: base.y + Math.round(Math.random() * 40 - 20),
    },
    kanban: null, collapsed: false,
  };
  m.nodes[n.id] = n;
  ui.selected = n.id;
  save(); render();
  openNodeModal(n.id, true);
}

function newMindNodeAt(world) {
  const n = {
    id: uid(), title: 'New idea', notes: '', color: PALETTE[Math.floor(Math.random() * 5)],
    parentId: null, priority: '', due: '', tags: [],
    mind: { x: Math.round(world.x - 100), y: Math.round(world.y - 30) },
    kanban: null, collapsed: false,
  };
  map().nodes[n.id] = n;
  ui.selected = n.id;
  save(); render();
  openNodeModal(n.id, true);
}

function addChild(parentId) {
  const p = node(parentId);
  const n = {
    id: uid(), title: 'New idea', notes: '', color: p.color === PALETTE[0] ? PALETTE[1] : PALETTE[0],
    parentId, priority: '', due: '', tags: [],
    mind: p.mind ? { x: p.mind.x + 310, y: p.mind.y + 60 } : null,
    kanban: null, collapsed: false,
  };
  map().nodes[n.id] = n;
  p.collapsed = false;
  save(); render();
  openNodeModal(n.id, true);
}

function duplicateNode(id) {
  const n = node(id);
  if (!n) return;
  const copy = deepClone(n);
  copy.id = uid();
  copy.title = n.title + ' (copy)';
  if (copy.mind) { copy.mind.x += 40; copy.mind.y += 40; }
  map().nodes[copy.id] = copy;
  save(); render();
  toast('⧉ Duplicated');
}

/* ───────────────────────── copy & paste ───────────────────────── */
let clipNode = null;
function copyNode(id) {
  const n = node(id);
  if (!n) return;
  clipNode = deepClone(n);
  toast(`📋 Copied “${n.title}”`);
}
function centerWorld() {
  const rect = els.mindCanvas.getBoundingClientRect();
  const c = map().camera;
  return { x: (rect.width / 2 - c.x) / c.s, y: (rect.height / 2 - c.y) / c.s };
}
function pasteNode(at) {
  if (!clipNode) return toast('Clipboard is empty — copy a node first (Ctrl+C)');
  const m = map();
  const copy = deepClone(clipNode);
  copy.id = uid();
  copy.links = (copy.links || []).filter((x) => m.nodes[x] && x !== copy.id);
  if (at) copy.mind = { x: Math.round(at.x - 100), y: Math.round(at.y - 30) };
  else if (copy.mind) copy.mind = { x: copy.mind.x + 46, y: copy.mind.y + 46 };
  else copy.mind = centerWorld();
  m.nodes[copy.id] = copy;
  ui.selected = copy.id;
  save(); render();
  toast('📌 Pasted');
}
function pasteKanbanCard() {
  if (!clipNode) return toast('Clipboard is empty — copy a card first (Ctrl+C)');
  const m = map();
  const col = m.columns[0];
  const copy = deepClone(clipNode);
  copy.id = uid();
  copy.links = (copy.links || []).filter((x) => m.nodes[x] && x !== copy.id);
  copy.kanban = { col: col.id, order: cardsIn(col.id).length };
  m.nodes[copy.id] = copy;
  ui.selected = copy.id;
  save(); render();
  toast('📌 Pasted card');
}

function collapseAll(v) {
  allNodes().forEach((n) => { if (childrenOf(n.id).length) n.collapsed = v; });
  save(); render();
}

function deleteNode(id) { deleteNodes([id]); }
function deleteNodes(ids) {
  const picked = ids.map(node).filter(Boolean);
  if (!picked.length) return;
  const gone = new Set(picked.map((n) => n.id));
  picked.forEach((n) => descendants(n.id).forEach((d) => gone.add(d.id)));
  const extra = gone.size - picked.length;
  const what = picked.length === 1 ? `“${picked[0].title}”` : `${picked.length} nodes`;
  const whose = picked.length === 1 ? 'its' : 'their';
  if (!confirm(`Delete ${what}${extra ? ` and ${whose} ${extra} sub-node${extra === 1 ? '' : 's'}` : ''}?`)) return;
  const m = map();
  gone.forEach((id) => delete m.nodes[id]);
  allNodes().forEach((o) => { if (o.links) o.links = o.links.filter((x) => m.nodes[x]); });
  picked.forEach((n) => { if (n.parentId && m.nodes[n.parentId]) m.nodes[n.parentId].collapsed = false; });
  m.columns.forEach((c) => reindexColumn(c.id));
  if (gone.has(ui.selected) || ui.multi.size) ui.selected = null;
  save(); render();
  toast(picked.length === 1 ? '🗑 Deleted' : `🗑 Deleted ${picked.length} nodes`);
}

/* ───────────────────────── render: kanban ───────────────────────── */
let kbDragId = null;

function renderKanban() {
  const m = map();
  els.kbColumns.innerHTML = '';
  m.columns.forEach((col) => els.kbColumns.appendChild(buildColumn(col)));

  const addBtn = document.createElement('button');
  addBtn.className = 'add-column-btn';
  addBtn.textContent = '＋ Add column';
  addBtn.addEventListener('click', () => {
    m.columns.push({ id: uid(), name: 'New column', color: COL_COLORS[m.columns.length % COL_COLORS.length], done: false });
    save(); render();
  });
  els.kbColumns.appendChild(addBtn);

  const un = unplacedKanban();
  els.kbTray.classList.toggle('hidden', un.length === 0);
  els.kbColumns.style.paddingLeft = un.length ? '250px' : '16px';
  els.kbTrayItems.innerHTML = '';
  for (const n of un) els.kbTrayItems.appendChild(buildKbCard(n, null));
}

function buildColumn(col) {
  const wrap = document.createElement('div');
  wrap.className = 'kb-col';
  wrap.dataset.col = col.id;

  const head = document.createElement('div');
  head.className = 'kb-col-head';
  head.innerHTML = `
    <div class="kb-col-dot" style="background:${col.color}"></div>
    <div class="kb-col-name">${esc(col.name)}</div>
    <div class="kb-col-count">${cardsIn(col.id).length}</div>
    <button class="kb-col-menu-btn" title="Column options">⋯</button>`;
  head.querySelector('.kb-col-menu-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    const r = e.target.getBoundingClientRect();
    showCtx(r.right, r.bottom + 6, [
      { label: '✎ Rename', fn: () => renameColumn(col) },
      { label: col.done ? '○ Mark as not-done' : '✓ Mark as done-column', fn: () => { col.done = !col.done; save(); render(); } },
      { sep: true },
      { label: '🗑 Delete column', danger: true, fn: () => deleteColumn(col) },
    ]);
  });
  head.querySelector('.kb-col-name').addEventListener('dblclick', () => renameColumn(col));

  const body = document.createElement('div');
  body.className = 'kb-body';
  body.dataset.col = col.id;
  for (const n of cardsIn(col.id)) body.appendChild(buildKbCard(n, col.id));

  const addRow = document.createElement('div');
  addRow.className = 'kb-add-row';
  const addBtn = document.createElement('button');
  addBtn.className = 'kb-add-btn';
  addBtn.textContent = '＋ Add card';
  addBtn.addEventListener('click', () => openQuickAdd(col, addRow));
  addRow.appendChild(addBtn);

  wrap.append(head, body, addRow);
  wireColumnBody(body, col);
  return wrap;
}

function renameColumn(col) {
  const colEl = els.kbColumns.querySelector(`.kb-col[data-col="${col.id}"] .kb-col-name`);
  if (!colEl) return;
  startInlineRename(colEl, { name: col.name }, (v) => {
    col.name = v || col.name; save(); render();
  });
}

function deleteColumn(col) {
  const m = map();
  if (m.columns.length <= 1) { toast('A map needs at least one column'); return; }
  const count = cardsIn(col.id).length;
  if (!confirm(count ? `Delete column “${col.name}”? Its ${count} card(s) will move to Unassigned.` : `Delete column “${col.name}”?`)) return;
  cardsIn(col.id).forEach((n) => { n.kanban = null; });
  m.columns = m.columns.filter((c) => c.id !== col.id);
  save(); render();
}

function openQuickAdd(col, addRow) {
  addRow.innerHTML = '';
  const box = document.createElement('div');
  box.className = 'kb-quick-add';
  box.innerHTML = `
    <textarea rows="2" placeholder="Card title…"></textarea>
    <div class="kb-quick-add-hint">Enter to add · Esc to close</div>`;
  addRow.appendChild(box);
  const ta = box.querySelector('textarea');
  ta.focus();
  const close = () => render();
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const title = ta.value.trim();
      if (!title) { close(); return; }
      const m = map();
      const n = {
        id: uid(), title, notes: '', color: PALETTE[Math.floor(Math.random() * 5)],
        parentId: null, priority: '', due: '', tags: [],
        mind: null, kanban: { col: col.id, order: cardsIn(col.id).length }, collapsed: false,
      };
      m.nodes[n.id] = n;
      save(); render();
      // keep the quick-add open for rapid entry
      const newAddRow = els.kbColumns.querySelector(`.kb-col[data-col="${col.id}"] .kb-add-row`);
      if (newAddRow) openQuickAdd(col, newAddRow);
    }
    if (e.key === 'Escape') close();
  });
  ta.addEventListener('blur', () => setTimeout(() => {
    // only close if focus left the quick-add entirely (not moved to a fresh one)
    const ae = document.activeElement;
    if (!(ae && ae.closest && ae.closest('.kb-quick-add'))) close();
  }, 120));
}

function buildKbCard(n, colId) {
  const el = document.createElement('div');
  el.className = 'kb-card' + (ui.selected === n.id ? ' selected' : '');
  el.draggable = true;
  el.dataset.id = n.id;
  el.style.setProperty('--nc', n.color);
  const dim = dimClass(n);
  if (dim) el.classList.add(dim);
  const chips = [];
  if (n.priority) chips.push(`<span class="chip prio-${n.priority}">${n.priority === 'high' ? '🔴' : n.priority === 'medium' ? '🟡' : '🟢'} ${n.priority}</span>`);
  if (n.due) {
    const overdue = new Date(n.due) < new Date(new Date().toDateString());
    chips.push(`<span class="chip ${overdue ? 'due-overdue' : ''}">📅 ${n.due}</span>`);
  }
  (n.tags || []).forEach((t) => chips.push(`<span class="chip tag">#${esc(t)}</span>`));
  if (n.notes) chips.push(`<span class="chip">📝</span>`);
  const synced = n.mind && n.kanban;
  el.innerHTML = `
    <span class="kb-sync ${synced ? 'synced' : ''}" title="${synced ? 'Has both a mindmap position and a kanban slot' : 'Missing a position in one of the views'}">⇄ ${synced ? 'synced' : 'partial'}</span>
    <div class="kb-card-title">${esc(n.title)}</div>
    <div class="kb-card-meta">${chips.join('')}</div>`;

  el.addEventListener('dragstart', (e) => {
    kbDragId = n.id;
    dragHeight = el.offsetHeight;
    e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'kb', id: n.id, from: colId }));
    e.dataTransfer.effectAllowed = 'move';
    requestAnimationFrame(() => el.classList.add('dragging'));
  });
  el.addEventListener('dragend', () => { el.classList.remove('dragging'); kbDragId = null; clearPlaceholders(); });
  el.addEventListener('click', () => { ui.selected = ui.selected === n.id ? null : n.id; render(); });
  el.addEventListener('dblclick', () => openNodeModal(n.id));
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault(); e.stopPropagation();
    showCtx(e.clientX, e.clientY, nodeCtxItems(n.id));
  });
  return el;
}

function wireColumnBody(body, col) {
  body.addEventListener('dragover', (e) => {
    if (!kbDragId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    body.closest('.kb-col').classList.add('drag-over');
    let ph = body.querySelector('.drop-placeholder');
    if (!ph) {
      ph = document.createElement('div');
      ph.className = 'drop-placeholder';
    }
    ph.style.height = Math.min(dragHeight, 90) + 'px';
    const after = getAfterElement(body, e.clientY);
    if (after) body.insertBefore(ph, after);
    else body.appendChild(ph);
  });
  body.addEventListener('dragleave', (e) => {
    if (!body.contains(e.relatedTarget)) {
      body.querySelector('.drop-placeholder')?.remove();
      body.closest('.kb-col').classList.remove('drag-over');
    }
  });
  body.addEventListener('drop', (e) => {
    e.preventDefault();
    body.closest('.kb-col').classList.remove('drag-over');
    let data;
    try { data = JSON.parse(e.dataTransfer.getData('text/plain')); } catch { return; }
    const n = node(data.id);
    if (!n) return;
    const ph = body.querySelector('.drop-placeholder');
    // insertion index among cards (excluding the dragged one)
    let idx = 0;
    if (ph) {
      let el = body.firstElementChild;
      while (el && el !== ph) {
        if (el.classList.contains('kb-card') && el.dataset.id !== n.id) idx++;
        el = el.nextElementSibling;
      }
    }
    const list = cardsIn(col.id).filter((c) => c.id !== n.id);
    list.splice(idx, 0, n);
    list.forEach((c, i) => { c.kanban = { col: col.id, order: i }; });
    clearPlaceholders();
    save(); render();
  });
}

function getAfterElement(body, y) {
  return [...body.querySelectorAll('.kb-card:not(.dragging)')].reduce((closest, el) => {
    const box = el.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    return (offset < 0 && offset > closest.offset) ? { offset, el } : closest;
  }, { offset: -Infinity, el: null }).el;
}

function clearPlaceholders() {
  document.querySelectorAll('.drop-placeholder').forEach((p) => p.remove());
  document.querySelectorAll('.kb-col.drag-over').forEach((c) => c.classList.remove('drag-over'));
}

// kanban tray: drop to unassign
els.kbTray.addEventListener('dragover', (e) => { if (kbDragId) { e.preventDefault(); els.kbTray.classList.add('drag-over'); } });
els.kbTray.addEventListener('dragleave', () => els.kbTray.classList.remove('drag-over'));
els.kbTray.addEventListener('drop', (e) => {
  e.preventDefault();
  els.kbTray.classList.remove('drag-over');
  let data;
  try { data = JSON.parse(e.dataTransfer.getData('text/plain')); } catch { return; }
  const n = node(data.id);
  if (!n) return;
  if (n.kanban) { const old = n.kanban.col; n.kanban = null; reindexColumn(old); }
  save(); render(); toast('↩ Moved to Unassigned');
});

function newKanbanCard() {
  const m = map();
  const col = m.columns[0];
  const n = {
    id: uid(), title: 'New card', notes: '', color: PALETTE[Math.floor(Math.random() * 5)],
    parentId: null, priority: '', due: '', tags: [],
    mind: null, kanban: { col: col.id, order: cardsIn(col.id).length }, collapsed: false,
  };
  m.nodes[n.id] = n;
  save(); render();
  openNodeModal(n.id, true);
}

/* ───────────────────────── node modal ───────────────────────── */
let modalNodeId = null;
let modalColor = null;

function renderLinkChips(n) {
  const row = $('#fLinks');
  row.innerHTML = '';
  const linked = (n.links || []).map((lid) => node(lid)).filter(Boolean);
  if (!linked.length) {
    row.innerHTML = '<span class="link-hint">No links yet — drag the 🔗 handle from a node onto another node to connect them.</span>';
    return;
  }
  for (const t of linked) {
    const chip = document.createElement('span');
    chip.className = 'link-chip';
    const label = document.createElement('span');
    label.textContent = t.title;
    const btn = document.createElement('button');
    btn.textContent = '×';
    btn.title = 'Remove link';
    btn.addEventListener('click', () => {
      toggleLink(n.id, t.id);
      const fresh = node(n.id);
      if (fresh) renderLinkChips(fresh);
    });
    chip.append(label, btn);
    row.appendChild(chip);
  }
}

function openNodeModal(id, selectTitle = false) {
  const n = node(id);
  if (!n) return;
  modalNodeId = id;
  modalColor = n.color;
  $('#modalTitle').textContent = n.parentId ? 'Edit node' : 'Edit node';
  $('#fTitle').value = n.title;
  $('#fNotes').value = n.notes || '';
  $('#fPriority').value = n.priority || '';
  $('#fDue').value = n.due || '';
  $('#fTags').value = (n.tags || []).join(', ');
  renderLinkChips(n);

  // parent select (exclude self + descendants to avoid cycles)
  const forbidden = new Set([id, ...descendants(id).map((d) => d.id)]);
  const parentSel = $('#fParent');
  parentSel.innerHTML = '<option value="">— root (top level) —</option>';
  for (const other of allNodes()) {
    if (forbidden.has(other.id)) continue;
    const opt = document.createElement('option');
    opt.value = other.id;
    opt.textContent = other.title;
    if (n.parentId === other.id) opt.selected = true;
    parentSel.appendChild(opt);
  }

  // colors
  const row = $('#fColors');
  row.innerHTML = '';
  for (const c of PALETTE) {
    const sw = document.createElement('button');
    sw.className = 'color-swatch' + (c === modalColor ? ' active' : '');
    sw.style.background = c;
    sw.addEventListener('click', () => {
      modalColor = c;
      row.querySelectorAll('.color-swatch').forEach((x) => x.classList.toggle('active', x === sw));
    });
    row.appendChild(sw);
  }

  // position info
  const bits = [];
  bits.push(n.mind ? `🧠 mindmap: placed at (${Math.round(n.mind.x)}, ${Math.round(n.mind.y)})` : '🧠 mindmap: <b>unplaced</b> — drag it from the tray');
  const col = n.kanban ? map().columns.find((c) => c.id === n.kanban.col) : null;
  bits.push(col ? `📋 kanban: in “${esc(col.name)}”` : '📋 kanban: <b>unassigned</b> — drag it into a column');
  $('#fPositionInfo').innerHTML = bits.join('<br>');

  els.modalOverlay.classList.remove('hidden');
  setTimeout(() => {
    $('#fTitle').focus();
    if (selectTitle) $('#fTitle').select();
  }, 60);
}

function closeModals() {
  els.modalOverlay.classList.add('hidden');
  els.helpOverlay.classList.add('hidden');
  $('#bulkOverlay').classList.add('hidden');
  modalNodeId = null;
}

/* ───────────────────────── bulk add ───────────────────────── */
function openBulkModal() {
  const parent = ui.selected ? node(ui.selected) : null;
  $('#bulkParentInfo').innerHTML = parent
    ? `New nodes will be children of <b>${esc(parent.title)}</b>`
    : 'No node selected — new nodes will be <b>roots</b>. Select a node first to nest them.';
  $('#bulkText').value = '';
  $('#bulkOverlay').classList.remove('hidden');
  setTimeout(() => $('#bulkText').focus(), 60);
}
function bulkAdd() {
  const lines = $('#bulkText').value.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) { $('#bulkText').focus(); return; }
  const m = map();
  const parent = ui.selected ? node(ui.selected) : null;
  const base = parent?.mind ? { x: parent.mind.x + 310, y: parent.mind.y + 20 } : centerWorld();
  lines.forEach((title, i) => {
    const n = {
      id: uid(), title, notes: '',
      color: parent ? parent.color : PALETTE[Math.floor(Math.random() * 5)],
      parentId: parent ? parent.id : null, priority: '', due: '', tags: [],
      mind: { x: base.x + Math.round(Math.random() * 30 - 15), y: base.y + i * 130 },
      kanban: null, collapsed: false,
    };
    m.nodes[n.id] = n;
  });
  if (parent) parent.collapsed = false;
  $('#bulkOverlay').classList.add('hidden');
  save(); render();
  toast(`＋ Added ${lines.length} node${lines.length === 1 ? '' : 's'}`);
}
$('#bulkAdd').addEventListener('click', bulkAdd);
$('#bulkText').addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); bulkAdd(); }
});

$('#fSave').addEventListener('click', () => {
  const n = node(modalNodeId);
  if (!n) return closeModals();
  const title = $('#fTitle').value.trim();
  if (!title) { $('#fTitle').focus(); return; }
  n.title = title;
  n.notes = $('#fNotes').value;
  n.priority = $('#fPriority').value;
  n.due = $('#fDue').value;
  n.tags = $('#fTags').value.split(',').map((t) => t.trim()).filter(Boolean);
  n.color = modalColor || n.color;
  const newParent = $('#fParent').value || null;
  if (newParent !== n.parentId) {
    n.parentId = newParent;
    // if it gains a parent but has no mind position, nudge it near the parent
    if (n.parentId && !n.mind) {
      const p = node(n.parentId);
      if (p && p.mind) n.mind = { x: p.mind.x + 310, y: p.mind.y + 60 };
    }
  }
  save(); closeModals(); render();
});

$('#fDelete').addEventListener('click', () => {
  const id = modalNodeId;
  closeModals();
  deleteNode(id);
});

els.modalOverlay.addEventListener('click', (e) => {
  if (e.target === els.modalOverlay || e.target.closest('[data-close]')) closeModals();
});
els.helpOverlay.addEventListener('click', (e) => {
  if (e.target === els.helpOverlay || e.target.closest('[data-close]')) closeModals();
});
$('#bulkOverlay').addEventListener('click', (e) => {
  if (e.target === $('#bulkOverlay') || e.target.closest('[data-close]')) closeModals();
});

/* ───────────────────────── context menu ───────────────────────── */
function nodeCtxItems(id) {
  if (ui.view === 'mind' && ui.multi.has(id)) {
    const ids = [...ui.multi];
    return [{ label: `🗑 Delete ${ids.length} selected nodes`, danger: true, fn: () => deleteNodes(ids) }];
  }
  const n = node(id);
  return [
    { label: '✎ Edit…', fn: () => openNodeModal(id) },
    ...(ui.view === 'mind' ? [{ label: '＋ Add child', fn: () => addChild(id) }] : []),
    { label: '⧉ Duplicate', fn: () => duplicateNode(id) },
    ...(ui.view === 'mind' && ui.selected && ui.selected !== id && node(ui.selected) ? [{
      label: (isLinked(id, ui.selected) ? '🔗 Unlink from ' : '🔗 Link with ') + `“${node(ui.selected).title}”`,
      fn: () => toggleLink(id, ui.selected),
    }] : []),
    { label: '📋 Copy', fn: () => copyNode(id) },
    { sep: true },
    ...(n.mind ? [{ label: '🧠 Remove mindmap position', fn: () => { n.mind = null; save(); render(); } }] : []),
    ...(n.kanban ? [{ label: '📋 Remove kanban slot', fn: () => { const old = n.kanban.col; n.kanban = null; reindexColumn(old); save(); render(); } }] : []),
    { sep: true },
    { label: '🗑 Delete', danger: true, fn: () => deleteNode(id) },
  ];
}

function showCtx(x, y, items) {
  const menu = els.ctxMenu;
  menu.innerHTML = '';
  for (const it of items) {
    if (it.sep) { const s = document.createElement('div'); s.className = 'ctx-sep'; menu.appendChild(s); continue; }
    const b = document.createElement('button');
    b.className = 'ctx-item' + (it.danger ? ' danger' : '');
    b.textContent = it.label;
    b.addEventListener('click', () => { hideCtx(); it.fn(); });
    menu.appendChild(b);
  }
  menu.classList.remove('hidden');
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.min(x, window.innerWidth - r.width - 8) + 'px';
  menu.style.top = Math.min(y, window.innerHeight - r.height - 8) + 'px';
}
function hideCtx() { els.ctxMenu.classList.add('hidden'); }
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.ctx-menu')) hideCtx(); });
window.addEventListener('blur', hideCtx);

/* ───────────────────────── maps CRUD ───────────────────────── */
function newMap() {
  const m = {
    id: uid(), name: 'Untitled map', view: 'mind',
    camera: { x: 140, y: 80, s: 1 },
    columns: [
      { id: uid(), name: 'To Do', color: '#3b82f6', done: false },
      { id: uid(), name: 'In Progress', color: '#8b5cf6', done: false },
      { id: uid(), name: 'Done', color: '#10b981', done: true },
    ],
    nodes: {},
  };
  state.maps.push(m);
  state.activeMap = m.id;
  ui.selected = null;
  save(); render();
}

function deleteMap(id) {
  const mp = state.maps.find((m) => m.id === id);
  if (!mp) return;
  if (!confirm(`Delete map “${mp.name}” and all its nodes?`)) return;
  state.maps = state.maps.filter((m) => m.id !== id);
  if (!state.maps.length) {
    // always keep at least one map
    state.maps.push({
      id: uid(), name: 'My first map', view: 'mind', camera: { x: 140, y: 80, s: 1 },
      columns: [
        { id: uid(), name: 'To Do', color: '#3b82f6', done: false },
        { id: uid(), name: 'In Progress', color: '#8b5cf6', done: false },
        { id: uid(), name: 'Done', color: '#10b981', done: true },
      ],
      nodes: {},
    });
  }
  if (state.activeMap === id) state.activeMap = state.maps[0].id;
  ui.selected = null;
  save(); render();
  toast('🗑 Map deleted');
}

function duplicateMap() {
  const src = map();
  const copy = deepClone(src);
  copy.id = uid();
  copy.name = src.name + ' (copy)';
  state.maps.push(copy);
  state.activeMap = copy.id;
  save(); render();
  toast('⧉ Map duplicated');
}

/* ───────────────────────── export / import ───────────────────────── */
function download(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
}

function exportMap() {
  const m = map();
  download(m.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.mindmagic.json', { app: 'mindmagic', version: 1, map: m });
  toast('⬇ Exported map');
}

function exportAll() {
  download('mindmagic-everything.json', { app: 'mindmagic', version: 1, maps: state.maps });
  toast('⬇ Exported all maps');
}

$('#importFile').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      const incoming = data.maps || (data.map ? [data.map] : null);
      if (!Array.isArray(incoming) || !incoming.length) throw new Error('bad file');
      for (const m of incoming) {
        if (!m.nodes || !Array.isArray(m.columns)) throw new Error('bad map');
        m.id = uid();
        state.maps.push(m);
      }
      state.activeMap = state.maps[state.maps.length - 1].id;
      save(); render();
      toast(`⬆ Imported ${incoming.length} map${incoming.length === 1 ? '' : 's'}`);
    } catch {
      toast('⚠ Could not import that file');
    }
    e.target.value = '';
  };
  reader.readAsText(file);
});

/* ───────────────────────── mindmap image (canvas) ───────────────────────── */
function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function paintToCanvas(draw, scale = 2) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(draw.w * scale);
  c.height = Math.ceil(draw.h * scale);
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, draw.w, draw.h);
  for (const cmd of draw.cmds) {
    if (cmd.op === 'text') {
      ctx.font = `${cmd.bold ? '700' : '500'} ${cmd.size}px Inter, system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = cmd.color || '#1e293b';
      ctx.textAlign = cmd.align === 'center' ? 'center' : 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(cmd.str, cmd.x, cmd.y);
    } else if (cmd.op === 'line') {
      ctx.save();
      ctx.strokeStyle = cmd.color;
      ctx.lineWidth = cmd.width || 1;
      if (cmd.dash) ctx.setLineDash(cmd.dash);
      ctx.beginPath();
      ctx.moveTo(cmd.x1, cmd.y1);
      ctx.lineTo(cmd.x2, cmd.y2);
      ctx.stroke();
      ctx.restore();
    } else if (cmd.op === 'curve') {
      ctx.save();
      ctx.strokeStyle = cmd.color;
      ctx.lineWidth = cmd.width || 1;
      ctx.beginPath();
      ctx.moveTo(cmd.x1, cmd.y1);
      ctx.bezierCurveTo(cmd.cx1, cmd.cy1, cmd.cx2, cmd.cy2, cmd.x2, cmd.y2);
      ctx.stroke();
      ctx.restore();
    } else if (cmd.op === 'roundrect') {
      roundRectPath(ctx, cmd.x, cmd.y, cmd.w, cmd.h, cmd.r ?? 8);
      if (cmd.fill) { ctx.fillStyle = cmd.fill; ctx.fill(); }
      if (cmd.stroke) { ctx.strokeStyle = cmd.stroke; ctx.lineWidth = cmd.sw ?? 1; ctx.stroke(); }
    }
  }
  return c;
}

function nodeMetaParts(n) {
  const parts = [];
  if (n.priority) parts.push((n.priority === 'high' ? '🔴 ' : n.priority === 'medium' ? '🟡 ' : '🟢 ') + n.priority);
  if (n.due) parts.push('📅 ' + n.due + (isOverdue(n) ? ' ⚠ overdue' : ''));
  (n.tags || []).forEach((t) => parts.push('#' + t));
  return parts;
}

/* ───────────────────────── export: Word ───────────────────────── */
const MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function appendWordTree(m, n, level, blocks, lay) {
  const kids = (lay.childOrder[n.id] || []).map((id) => m.nodes[id]).filter(Boolean);
  for (const k of kids) {
    blocks.push({ t: 'h', level: Math.min(9, level), text: k.title });
    const meta = nodeMetaParts(k).join(' · ');
    if (meta) blocks.push({ t: 'p', text: meta, color: '64748B', size: 18 });
    if (k.notes && k.notes.trim()) {
      for (const line of k.notes.trim().split('\n')) {
        blocks.push({ t: 'p', text: line, italic: true, color: '475569', size: 20 });
      }
    }
    appendWordTree(m, k, level + 1, blocks, lay);
  }
}

async function exportWord() {
  const m = map();
  if (!Object.keys(m.nodes).length) return toast('⚠ Nothing to export');
  toast('📄 Building Word document…');
  try {
    const blocks = [{ t: 'title', text: m.name }];
    blocks.push({ t: 'p', text: 'Exported from MindMagic · ' + new Date().toLocaleDateString(), color: '94A3B8', size: 18 });
    const images = [];
    const rs = roots();
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i];
      const draw = mindmapDrawCommands(m, r.id);
      if (draw) {
        const fit = Math.min(1, 620 / draw.w);
        const canvas = paintToCanvas(draw, 2);
        const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
        const bytes = new Uint8Array(await blob.arrayBuffer());
        images.push({ rId: 'rId' + (100 + i), name: `image${i + 1}.png`, bytes });
        blocks.push({ t: 'h', level: 1, text: r.title });
        blocks.push({ t: 'image', rid: 'rId' + (100 + i), cx: Math.round(draw.w * fit * 9525), cy: Math.round(draw.h * fit * 9525), name: 'Mindmap' });
        appendWordTree(m, r, 2, blocks, draw);
      } else {
        blocks.push({ t: 'h', level: 1, text: r.title });
      }
      if (i < rs.length - 1) blocks.push({ t: 'pagebreak' });
    }
    blocks.push({ t: 'pagebreak' }, { t: 'h', level: 1, text: `📋 Board — ${m.name}` });
    const colName = (id) => m.columns.find((c) => c.id === id)?.name || '';
    for (const col of m.columns) {
      blocks.push({ t: 'h', level: 2, text: col.name + (col.done ? ' ✅' : '') });
      const cards = cardsIn(col.id);
      if (!cards.length) blocks.push({ t: 'p', text: '—', color: '94A3B8', size: 18 });
      for (const n of cards) {
        const meta = nodeMetaParts(n).join(' · ');
        blocks.push({ t: 'p', text: '• ' + n.title + (meta ? ' · ' + meta : ''), size: 21 });
      }
    }
    const zip = docxFromBlocks(blocks, images);
    downloadBlob(fileBase() + '.docx', new Blob([zip], { type: MIME_DOCX }));
    toast('📄 Word document exported');
  } catch (err) { console.error(err); toast('⚠ Word export failed'); }
}

/* ───────────────────────── export: Excel ───────────────────────── */
function exportExcel() {
  const m = map();
  if (!Object.keys(m.nodes).length) return toast('⚠ Nothing to export');
  try {
    const colName = (id) => m.columns.find((c) => c.id === id)?.name || '';
    const outline = [['Level', 'Title', 'Parent', 'Notes', 'Priority', 'Due', 'Tags', 'Kanban column', 'On mindmap']];
    for (const r of roots()) {
      const lay = radialLayout(m.nodes, r.id);
      const walk = (n, depth) => {
        outline.push([
          depth + 1, n.title,
          n.parentId ? (m.nodes[n.parentId]?.title || '') : '',
          n.notes || '', n.priority || '', n.due || '',
          (n.tags || []).join(', '),
          n.kanban ? colName(n.kanban.col) : '',
          n.mind ? 'yes' : 'no',
        ]);
        (lay.childOrder[n.id] || []).map((id) => m.nodes[id]).filter(Boolean).forEach((k) => walk(k, depth + 1));
      };
      walk(r, 0);
    }
    const tasks = [['Title', 'Column', 'Priority', 'Due', 'Overdue', 'Tags', 'Notes', 'Mindmap']];
    const sorted = [...allNodes()].sort((a, b) => {
      const ca = a.kanban ? m.columns.findIndex((c) => c.id === a.kanban.col) : 999;
      const cb = b.kanban ? m.columns.findIndex((c) => c.id === b.kanban.col) : 999;
      return ca - cb || (a.kanban?.order ?? 0) - (b.kanban?.order ?? 0);
    });
    for (const n of sorted) {
      tasks.push([n.title, n.kanban ? colName(n.kanban.col) : 'Unassigned', n.priority || '', n.due || '', isOverdue(n) ? 'yes' : '', (n.tags || []).join(', '), n.notes || '', n.mind ? 'placed' : 'tray']);
    }
    const cols = [['Column', 'Status', 'Cards']];
    for (const col of m.columns) cols.push([col.name, col.done ? 'Done-column' : 'Active', cardsIn(col.id).length]);
    const zip = xlsxFromSheets([
      { name: 'Mindmap outline', rows: outline, widths: [6, 34, 20, 30, 9, 11, 16, 14, 10] },
      { name: 'Tasks', rows: tasks, widths: [34, 14, 9, 11, 9, 16, 30, 9] },
      { name: 'Columns', rows: cols, widths: [18, 13, 7] },
    ]);
    downloadBlob(fileBase() + '.xlsx', new Blob([zip], { type: MIME_XLSX }));
    toast('📊 Excel workbook exported');
  } catch (err) { console.error(err); toast('⚠ Excel export failed'); }
}

/* ───────────────────────── export: PDF ───────────────────────── */
function exportPdf() {
  const m = map();
  if (!Object.keys(m.nodes).length) return toast('⚠ Nothing to export');
  try {
    const pages = [];
    for (const r of roots()) {
      const draw = mindmapDrawCommands(m, r.id);
      if (draw) pages.push(pdfDiagramPage(draw, 842, 595, m.name));
    }
    const colName = (id) => m.columns.find((c) => c.id === id)?.name || '';
    let page = { w: 595, h: 842, cmds: [] };
    pages.push(page);
    let y = 64;
    const LINE = (str, o) => {
      const lines = pdfWrap(str, o.maxW, o.size, o.bold);
      for (const ln of lines) {
        if (y > 796) { page = { w: 595, h: 842, cmds: [] }; pages.push(page); y = 64; }
        page.cmds.push({ op: 'text', x: o.x, y, str: ln, size: o.size, bold: o.bold, italic: o.italic, color: o.color });
        y += o.size + (o.gap ?? 5);
      }
    };
    const sizes = [17, 13, 11.5, 10.5, 10, 9.5, 9, 9, 9];
    for (const r of roots()) {
      const lay = radialLayout(m.nodes, r.id);
      const walk = (n, depth) => {
        const x = 50 + Math.min(depth, 6) * 16;
        const maxW = 495 - Math.min(depth, 6) * 16;
        LINE(n.title, { x, maxW, size: sizes[Math.min(depth, 8)], bold: depth < 2, color: depth === 0 ? '#6D28D9' : '#1e293b' });
        const meta = nodeMetaParts(n).join(' · ');
        if (meta) LINE(meta + (n.kanban ? ' · ' + colName(n.kanban.col) : ''), { x, maxW, size: 8.5, color: '#64748b' });
        if (n.notes && n.notes.trim()) {
          for (const ln of n.notes.trim().split('\n')) LINE(ln, { x, maxW, size: 9, italic: true, color: '#475569' });
        }
        y += 3;
        (lay.childOrder[n.id] || []).map((id) => m.nodes[id]).filter(Boolean).forEach((k) => walk(k, depth + 1));
      };
      walk(r, 0);
      y += 14;
    }
    LINE(`Board — ${m.name}`, { x: 50, maxW: 495, size: 17, bold: true, color: '#6D28D9' });
    y += 4;
    for (const col of m.columns) {
      LINE(col.name + (col.done ? ' (done)' : ''), { x: 50, maxW: 495, size: 12, bold: true });
      const cards = cardsIn(col.id);
      if (!cards.length) LINE('-', { x: 66, maxW: 479, size: 9.5, color: '#64748b' });
      for (const n of cards) {
        const meta = nodeMetaParts(n).join(' · ');
        LINE('- ' + n.title + (meta ? ' · ' + meta : ''), { x: 66, maxW: 479, size: 9.5 });
      }
      y += 6;
    }
    downloadBlob(fileBase() + '.pdf', pdfFromPages(pages, { title: m.name }));
    toast('🧾 PDF exported');
  } catch (err) { console.error(err); toast('⚠ PDF export failed'); }
}

/* ───────────────────────── export: PNG & Markdown ───────────────────────── */
async function exportPng() {
  const m = map();
  const parts = roots().map((r) => ({ draw: mindmapDrawCommands(m, r.id) })).filter((x) => x.draw);
  if (!parts.length) return toast('⚠ Nothing to export');
  try {
    const gap = 70;
    const totalW = Math.max(...parts.map((p) => p.draw.w));
    const totalH = parts.reduce((s, p) => s + p.draw.h, 0) + gap * (parts.length - 1);
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(totalW * scale);
    canvas.height = Math.ceil(totalH * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, totalW, totalH);
    let oy = 0;
    for (const { draw } of parts) {
      const part = paintToCanvas(draw, scale);
      ctx.drawImage(part, (totalW - draw.w) / 2, oy, draw.w, draw.h);
      oy += draw.h + gap;
    }
    canvas.toBlob((b) => {
      if (!b) { console.warn('PNG encode returned null for canvas', canvas.width, 'x', canvas.height); return toast('⚠ PNG export failed'); }
      downloadBlob(fileBase() + '-mindmap.png', b);
      toast('🖼 PNG exported');
    }, 'image/png');
  } catch (err) { console.error(err); toast('⚠ PNG export failed'); }
}

function exportMarkdown() {
  const m = map();
  if (!Object.keys(m.nodes).length) return toast('⚠ Nothing to export');
  try {
    const colName = (id) => m.columns.find((c) => c.id === id)?.name || '';
    const out = [`# ${m.name}`, '', `> Exported from MindMagic · ${new Date().toLocaleDateString()}`, ''];
    for (const r of roots()) {
      const lay = radialLayout(m.nodes, r.id);
      const walk = (n, depth) => {
        out.push('', '#'.repeat(Math.min(depth + 1, 6)) + ' ' + n.title);
        const meta = nodeMetaParts(n).join(' · ');
        if (meta) out.push('', '*' + meta + '*');
        if (n.kanban) out.push('', `*📋 ${colName(n.kanban.col)}*`);
        if (n.notes && n.notes.trim()) {
          out.push('');
          for (const ln of n.notes.trim().split('\n')) out.push('> ' + ln);
        }
        (lay.childOrder[n.id] || []).map((id) => m.nodes[id]).filter(Boolean).forEach((k) => walk(k, depth + 1));
      };
      walk(r, 0);
    }
    out.push('', '## 📋 Board', '');
    for (const col of m.columns) {
      out.push(`### ${col.name}${col.done ? ' ✅' : ''}`, '');
      const cards = cardsIn(col.id);
      if (!cards.length) out.push('- _empty_');
      for (const n of cards) {
        const meta = nodeMetaParts(n).join(' · ');
        out.push(`- [${col.done ? 'x' : ' '}] ${n.title}${meta ? ' — ' + meta : ''}`);
      }
      out.push('');
    }
    downloadText(fileBase() + '.md', out.join('\n'), 'text/markdown;charset=utf-8');
    toast('📝 Markdown exported');
  } catch (err) { console.error(err); toast('⚠ Markdown export failed'); }
}

/* ───────────────────────── run locally (download the app) ───────────────────────── */
const APP_FILES = ['index.html', 'styles.css', 'app.js', 'exporters.js', 'server.js', 'package.json', 'Dockerfile', 'README.md'];
async function downloadLocalApp() {
  toast('📦 Bundling MindMagic…');
  try {
    const files = [];
    for (const name of APP_FILES) {
      try {
        const res = await fetch(name, { cache: 'no-store' });
        if (!res.ok) continue;
        files.push({ name, data: new Uint8Array(await res.arrayBuffer()) });
      } catch { /* file not reachable — skip */ }
    }
    if (!files.some((f) => f.name === 'index.html')) throw new Error('app files unreachable');
    downloadBlob('mindmagic.zip', new Blob([zipBuild(files)], { type: 'application/zip' }));
    toast('📦 Saved mindmagic.zip — unzip & run “node server.js”, or just open index.html');
  } catch (err) {
    console.warn('bundle failed', err);
    toast('⚠ Can\'t bundle from a file:// page — grab the code from GitHub instead');
  }
}
$('#runLocalBtn').addEventListener('click', downloadLocalApp);

/* ───────────────────────── save / load workspace file ───────────────────────── */
let fileHandle = null;
let fileWriteTimer = null;

function workspaceJson() {
  return JSON.stringify({ app: 'mindmagic', version: 1, savedAt: new Date().toISOString(), settings: state.settings, maps: state.maps }, null, 2);
}

/* remember the workspace file handle between visits (Chrome/Edge) */
const idb = {
  _db() {
    return new Promise((res, rej) => {
      const rq = indexedDB.open('mindmagic-files', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('handles');
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
    });
  },
  async set(h) {
    try { const db = await this._db(); db.transaction('handles', 'readwrite').objectStore('handles').put(h, 'workspace'); } catch { /* ignore */ }
  },
  async get() {
    try {
      const db = await this._db();
      return await new Promise((res) => {
        const rq = db.transaction('handles').objectStore('handles').get('workspace');
        rq.onsuccess = () => res(rq.result || null);
        rq.onerror = () => res(null);
      });
    } catch { return null; }
  },
  async del() {
    try { const db = await this._db(); db.transaction('handles', 'readwrite').objectStore('handles').delete('workspace'); } catch { /* ignore */ }
  },
};

function updateSaveMenu() {
  const el = $('#saveMenuItem');
  if (!el) return;
  el.textContent = fileHandle ? `💾 Save to “${fileHandle.name}”` : '💾 Save (Ctrl+S)';
}

async function writeHandle(h) {
  const w = await h.createWritable();
  await w.write(new Blob([workspaceJson()], { type: 'application/json' }));
  await w.close();
}

function scheduleFileWrite() {
  if (!fileHandle) return;
  clearTimeout(fileWriteTimer);
  fileWriteTimer = setTimeout(() => saveToDisk(true), 700);
}

async function saveToDisk(silent) {
  if (!fileHandle) return false;
  try {
    await writeHandle(fileHandle);
    if (!silent) toast(`💾 Saved to “${fileHandle.name}”`);
    return true;
  } catch (err) {
    console.warn('file save failed', err);
    fileHandle = null;
    idb.del();
    updateSaveMenu();
    if (!silent) toast('⚠ Could not write to the file — use Save as…');
    return false;
  }
}

async function saveAsFile() {
  if (!('showSaveFilePicker' in window)) {
    downloadText('mindmagic-workspace.json', workspaceJson(), 'application/json');
    toast('⬇ Downloaded workspace file (direct save not supported in this browser)');
    return;
  }
  try {
    fileHandle = await window.showSaveFilePicker({
      suggestedName: 'mindmagic-workspace.json',
      types: [{ description: 'MindMagic workspace', accept: { 'application/json': ['.json'] } }],
    });
  } catch { return; /* user cancelled */ }
  await saveToDisk();
  idb.set(fileHandle);
  updateSaveMenu();
}

function applyWorkspace(data) {
  const incoming = data.maps || (data.map ? [data.map] : null);
  if (!Array.isArray(incoming) || !incoming.length) throw new Error('bad file');
  for (const mp of incoming) {
    if (!mp.nodes || !Array.isArray(mp.columns)) throw new Error('bad map');
  }
  state.maps = incoming;
  if (data.settings && data.settings.theme) state.settings.theme = data.settings.theme;
  state.activeMap = state.maps[0].id;
  ui.selected = null;
}

async function openFromDisk() {
  if (!('showOpenFilePicker' in window)) { $('#openFile').click(); return; }
  let handles;
  try {
    handles = await window.showOpenFilePicker({
      types: [{ description: 'MindMagic workspace', accept: { 'application/json': ['.json'] } }],
    });
  } catch { return; /* user cancelled */ }
  try {
    const file = await handles[0].getFile();
    const data = JSON.parse(await file.text());
    const count = (data.maps || [data.map]).filter(Boolean).length;
    if (!confirm(`Replace your current workspace with ${count} map(s) from “${file.name}”?`)) return;
    applyWorkspace(data);
    fileHandle = handles[0];
    idb.set(fileHandle);
    save(); applyTheme(); render(); updateSaveMenu();
    toast(`📂 Opened “${fileHandle.name}”`);
  } catch (err) { console.error(err); toast('⚠ Could not open that file'); }
}

$('#openFile').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      const count = (data.maps || [data.map]).filter(Boolean).length;
      if (!confirm(`Replace your current workspace with ${count} map(s) from “${file.name}”?`)) return;
      applyWorkspace(data);
      fileHandle = null;
      save(); applyTheme(); render(); updateSaveMenu();
      toast('📂 Workspace loaded');
    } catch { toast('⚠ Could not open that file'); }
    e.target.value = '';
  };
  reader.readAsText(file);
});

/* restore the workspace file handle on boot, if permission is still granted */
(async () => {
  const h = await idb.get();
  if (!h) return;
  try {
    const perm = await h.queryPermission({ mode: 'readwrite' });
    if (perm === 'granted') { fileHandle = h; updateSaveMenu(); }
  } catch { /* ignore */ }
})();

/* ───────────────────────── topbar wiring ───────────────────────── */
$('#newMapBtn').addEventListener('click', newMap);
$('#addNodeBtn').addEventListener('click', () => { map().view === 'mind' ? newMindNode() : newKanbanCard(); });
$('#layoutBtn').addEventListener('click', autoLayout);
$('#fitBtn').addEventListener('click', fitView);
$('#zoomInBtn').addEventListener('click', () => zoomBy(1.25));
$('#zoomOutBtn').addEventListener('click', () => zoomBy(0.8));
els.zoomLabel.addEventListener('click', resetZoom);

document.querySelectorAll('.vt-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const m = map();
    if (m.view === btn.dataset.view) return;
    m.view = btn.dataset.view;
    ui.selected = null;
    save(true); render();
  });
});

els.mapName.addEventListener('input', () => { map().name = els.mapName.value; saveSoon(); renderSidebar(); });

// search + quick filter
let jumpIdx = -1;
els.searchInput.addEventListener('input', () => {
  ui.search = els.searchInput.value.trim();
  els.searchBox.classList.toggle('has-value', !!ui.search);
  jumpIdx = -1;
  render();
});
els.searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); jumpToMatch(e.shiftKey ? -1 : 1); }
});
function jumpToMatch(dir) {
  const mind = map().view === 'mind';
  const matches = allNodes().filter((n) =>
    matchesSearch(n) && (!ui.filter || filterMatch(n)) && (!mind || (n.mind && isVisible(n))));
  if (!matches.length) return;
  jumpIdx = (jumpIdx + dir + matches.length) % matches.length;
  const n = matches[jumpIdx];
  ui.selected = n.id;
  render();
  if (mind) centerOnNode(n);
  else {
    const card = document.querySelector(`.kb-card[data-id="${n.id}"]`);
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }
}
function centerOnNode(n) {
  const rect = els.mindCanvas.getBoundingClientRect();
  const c = map().camera;
  const el = nodeEls[n.id];
  const w = el ? el.offsetWidth : 200, h = el ? el.offsetHeight : 70;
  c.x = rect.width / 2 - (n.mind.x + w / 2) * c.s;
  c.y = rect.height / 2 - (n.mind.y + h / 2) * c.s;
  applyCamera();
  saveSoon(true);
}
$('#filterSelect').addEventListener('change', (e) => {
  ui.filter = e.target.value;
  jumpIdx = -1;
  render();
});
$('#searchClear').addEventListener('click', () => {
  els.searchInput.value = ''; ui.search = '';
  els.searchBox.classList.remove('has-value');
  render();
});

// more menu
$('#moreBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  els.moreMenu.classList.toggle('hidden');
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.menu-wrap')) els.moreMenu.classList.add('hidden');
});
els.moreMenu.addEventListener('click', (e) => {
  const action = e.target.closest('[data-action]')?.dataset.action;
  els.moreMenu.classList.add('hidden');
  if (!action) return;
  if (action === 'export-word') exportWord();
  if (action === 'export-excel') exportExcel();
  if (action === 'export-pdf') exportPdf();
  if (action === 'export-png') exportPng();
  if (action === 'export-md') exportMarkdown();
  if (action === 'save') { fileHandle ? saveToDisk() : saveAsFile(); }
  if (action === 'save-as') saveAsFile();
  if (action === 'open-file') openFromDisk();
  if (action === 'export-map') exportMap();
  if (action === 'export-all') exportAll();
  if (action === 'import') $('#importFile').click();
  if (action === 'duplicate-map') duplicateMap();
  if (action === 'delete-map') deleteMap(map().id);
});

// theme
function applyTheme() {
  document.documentElement.dataset.theme = state.settings.theme || 'dark';
}
$('#themeBtn').addEventListener('click', () => {
  state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
  applyTheme(); save(true);
});

// help
$('#helpBtn').addEventListener('click', () => els.helpOverlay.classList.remove('hidden'));

/* ───────────────────────── keyboard shortcuts ───────────────────────── */
document.addEventListener('keydown', (e) => {
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable;

  if (e.key === 'Escape') {
    if (!els.ctxMenu.classList.contains('hidden')) { hideCtx(); return; }
    if (!els.modalOverlay.classList.contains('hidden') || !els.helpOverlay.classList.contains('hidden') || !$('#bulkOverlay').classList.contains('hidden')) { closeModals(); return; }
    if (ui.search) { els.searchInput.value = ''; ui.search = ''; els.searchBox.classList.remove('has-value'); render(); els.searchInput.blur(); }
    return;
  }
  const mod = e.ctrlKey || e.metaKey;
  if (mod && !e.altKey) {
    const k = e.key.toLowerCase();
    if (k === 's') { e.preventDefault(); fileHandle ? saveToDisk() : saveAsFile(); return; }
    if (k === 'o') { e.preventDefault(); openFromDisk(); return; }
    if (k === 'z' && !e.shiftKey && !typing) { e.preventDefault(); undo(); return; }
    if (((k === 'z' && e.shiftKey) || k === 'y') && !typing) { e.preventDefault(); redo(); return; }
    if (k === 'c' && !typing && ui.selected) { e.preventDefault(); copyNode(ui.selected); return; }
    if (k === 'v' && !typing && clipNode) {
      e.preventDefault();
      map().view === 'mind' ? pasteNode(centerWorld()) : pasteKanbanCard();
      return;
    }
    return; // other Ctrl/Cmd combos: leave to the browser
  }
  if (typing) return;

  if (e.key === 'n' || e.key === 'N') { e.preventDefault(); map().view === 'mind' ? newMindNode() : newKanbanCard(); }
  else if (e.key === 'v' || e.key === 'V') { const m = map(); m.view = m.view === 'mind' ? 'kanban' : 'mind'; ui.selected = null; save(true); render(); }
  else if (e.key === '/') { e.preventDefault(); els.searchInput.focus(); }
  else if (e.key === '?') { els.helpOverlay.classList.remove('hidden'); }
  else if (e.key === 'l' || e.key === 'L') { if (map().view === 'mind') autoLayout(); }
  else if (e.key === 'f' || e.key === 'F') { if (map().view === 'mind') fitView(); }
  else if (e.key === '+' || e.key === '=') { if (map().view === 'mind') zoomBy(1.25); }
  else if (e.key === '-') { if (map().view === 'mind') zoomBy(0.8); }
  else if (e.key === '0') { if (map().view === 'mind') resetZoom(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { if (ui.selected) deleteNode(ui.selected); else if (ui.multi.size) deleteNodes([...ui.multi]); }
});

/* ───────────────────────── boot ───────────────────────── */
histAnchor = JSON.stringify(state);
updateSaveMenu();
applyTheme();
render();

// gentle first-run hint
if (!localStorage.getItem(LS_KEY + '.welcomed')) {
  setTimeout(() => toast('💡 Drag tray items onto the canvas / into columns to position them'), 900);
  localStorage.setItem(LS_KEY + '.welcomed', '1');
}