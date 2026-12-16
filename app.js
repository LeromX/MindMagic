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

const LS_KEY = 'mindmagic.v1';
const PALETTE = ['#8b5cf6', '#3b82f6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#94a3b8'];
const COL_COLORS = ['#64748b', '#3b82f6', '#8b5cf6', '#f59e0b', '#10b981', '#ec4899'];

let state = load() || seed();
const ui = { view: null, search: '', selected: null, animate: false };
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
function save() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { console.warn('save failed', e); }
}
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 250); }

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
      state.activeMap = mp.id; ui.selected = null; save(); render();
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
  el.className = 'mm-node' + (ui.selected === n.id ? ' selected' : '');
  el.dataset.id = n.id;
  el.style.left = n.mind.x + 'px';
  el.style.top = n.mind.y + 'px';
  el.style.setProperty('--nc', n.color);
  if (ui.animate) el.classList.add('animating');
  if (ui.search) {
    if (matchesAny(n)) el.classList.add('search-match'); else el.classList.add('search-dim');
  }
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
      <button class="node-fab" data-act="add-child" title="Add child node">＋</button>
      <button class="node-fab" data-act="edit" title="Edit (or double-click)">✎</button>
    </div>
    ${kidCount ? `<button class="mm-collapse-btn" data-act="collapse">${n.collapsed ? '▸ ' + descendants(n.id).length : '▾'}</button>` : ''}`;

  nodeEls[n.id] = el;
  wireNodeEl(el, n);
  return el;
}

function renderLines() {
  const parts = [];
  for (const n of visibleNodes()) {
    if (!n.parentId || !n.mind) continue;
    const p = node(n.parentId);
    if (!p || !p.mind || !isVisible(p)) continue;
    const pe = nodeEls[p.id], ne = nodeEls[n.id];
    const pw = pe ? pe.offsetWidth : 200, ph = pe ? pe.offsetHeight : 70;
    const nw = ne ? ne.offsetWidth : 200, nh = ne ? ne.offsetHeight : 70;
    const x1 = p.mind.x + pw, y1 = p.mind.y + ph / 2;
    const x2 = n.mind.x, y2 = n.mind.y + nh / 2;
    const dx = Math.max(50, (x2 - x1) / 2);
    parts.push(`<path d="M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}"
      fill="none" stroke="${n.color}" stroke-opacity="0.45" stroke-width="2.2" stroke-linecap="round"/>`);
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
let ndrag = null; // {id, el, sx, sy, ox, oy, moved}

function wireNodeEl(el, n) {
  el.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) { e.stopPropagation(); return; }
    if (e.button !== 0) return;
    e.stopPropagation();
    const s = map().camera.s;
    ndrag = { id: n.id, el, sx: e.clientX, sy: e.clientY, ox: n.mind.x, oy: n.mind.y, moved: false, s };
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!ndrag || ndrag.el !== el) return;
    const dx = (e.clientX - ndrag.sx) / ndrag.s;
    const dy = (e.clientY - ndrag.sy) / ndrag.s;
    if (!ndrag.moved && Math.hypot(dx, dy) < 3.5) return;
    if (!ndrag.moved) { ndrag.moved = true; el.classList.add('dragging'); els.mindCanvas.classList.add('node-dragging'); }
    const nn = node(ndrag.id);
    nn.mind.x = ndrag.ox + dx;
    nn.mind.y = ndrag.oy + dy;
    el.style.left = nn.mind.x + 'px';
    el.style.top = nn.mind.y + 'px';
    renderLines();
  });
  const up = () => {
    if (!ndrag || ndrag.el !== el) return;
    el.classList.remove('dragging');
    els.mindCanvas.classList.remove('node-dragging');
    const moved = ndrag.moved;
    ndrag = null;
    if (moved) { saveSoon(); }
    else { ui.selected = ui.selected === n.id ? null : n.id; render(); }
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);

  el.addEventListener('dblclick', (e) => { e.stopPropagation(); openNodeModal(n.id); });
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault(); e.stopPropagation();
    showCtx(e.clientX, e.clientY, nodeCtxItems(n.id));
  });
  el.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const act = btn.dataset.act;
      if (act === 'add-child') addChild(n.id);
      if (act === 'edit') openNodeModal(n.id);
      if (act === 'collapse') { n.collapsed = !n.collapsed; save(); render(); }
    });
  });
}

// pan + wheel zoom on canvas background
els.mindCanvas.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.mm-node') || e.button !== 0) return;
  ui.selected = null;
  document.querySelectorAll('.mm-node.selected').forEach((x) => x.classList.remove('selected'));
  const c = map().camera;
  const start = { x: e.clientX, y: e.clientY, cx: c.x, cy: c.y };
  els.mindCanvas.classList.add('panning');
  els.mindCanvas.setPointerCapture(e.pointerId);
  const move = (ev) => { c.x = start.cx + ev.clientX - start.x; c.y = start.cy + ev.clientY - start.y; applyCamera(); };
  const up = () => {
    els.mindCanvas.classList.remove('panning');
    els.mindCanvas.removeEventListener('pointermove', move);
    saveSoon();
  };
  els.mindCanvas.addEventListener('pointermove', move);
  els.mindCanvas.addEventListener('pointerup', up, { once: true });
});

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
  applyCamera(); saveSoon();
}, { passive: false });

// drop unplaced nodes onto canvas
els.mindCanvas.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; });
els.mindCanvas.addEventListener('drop', (e) => {
  e.preventDefault();
  let data;
  try { data = JSON.parse(e.dataTransfer.getData('text/plain')); } catch { return; }
  if (data.kind !== 'mm') return;
  const n = node(data.id);
  if (!n) return;
  const c = map().camera;
  const rect = els.mindCanvas.getBoundingClientRect();
  n.mind = {
    x: Math.round((e.clientX - rect.left - c.x) / c.s - 100),
    y: Math.round((e.clientY - rect.top - c.y) / c.s - 30),
  };
  save(); render(); toast('📍 Placed on canvas');
});

/* ───────────────────────── mindmap tools ───────────────────────── */
function zoomBy(factor) {
  const c = map().camera;
  const rect = els.mindCanvas.getBoundingClientRect();
  const px = rect.width / 2, py = rect.height / 2;
  const ns = clamp(c.s * factor, 0.25, 2.5);
  c.x = px - (px - c.x) * (ns / c.s);
  c.y = py - (py - c.y) * (ns / c.s);
  c.s = ns;
  applyCamera(); saveSoon();
}

function resetZoom() {
  const c = map().camera;
  c.s = 1; applyCamera(); saveSoon();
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
  applyCamera(); saveSoon();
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

function deleteNode(id) {
  const n = node(id);
  if (!n) return;
  const desc = descendants(id);
  const msg = desc.length
    ? `Delete “${n.title}” and its ${desc.length} sub-node${desc.length === 1 ? '' : 's'}?`
    : `Delete “${n.title}”?`;
  if (!confirm(msg)) return;
  const m = map();
  delete m.nodes[id];
  desc.forEach((d) => delete m.nodes[d.id]);
  if (n.parentId && m.nodes[n.parentId]) m.nodes[n.parentId].collapsed = false;
  m.columns.forEach((c) => reindexColumn(c.id));
  if (ui.selected === id) ui.selected = null;
  save(); render();
  toast('🗑 Deleted');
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
  if (ui.search) {
    if (matchesAny(n)) el.classList.add('search-match'); else el.classList.add('search-dim');
  }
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
  modalNodeId = null;
}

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

/* ───────────────────────── context menu ───────────────────────── */
function nodeCtxItems(id) {
  const n = node(id);
  return [
    { label: '✎ Edit…', fn: () => openNodeModal(id) },
    ...(ui.view === 'mind' ? [{ label: '＋ Add child', fn: () => addChild(id) }] : []),
    { label: '⧉ Duplicate', fn: () => duplicateNode(id) },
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
    save(); render();
  });
});

els.mapName.addEventListener('input', () => { map().name = els.mapName.value; saveSoon(); renderSidebar(); });

// search
els.searchInput.addEventListener('input', () => {
  ui.search = els.searchInput.value.trim();
  els.searchBox.classList.toggle('has-value', !!ui.search);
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
  applyTheme(); save();
});

// help
$('#helpBtn').addEventListener('click', () => els.helpOverlay.classList.remove('hidden'));

/* ───────────────────────── keyboard shortcuts ───────────────────────── */
document.addEventListener('keydown', (e) => {
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable;

  if (e.key === 'Escape') {
    if (!els.ctxMenu.classList.contains('hidden')) { hideCtx(); return; }
    if (!els.modalOverlay.classList.contains('hidden') || !els.helpOverlay.classList.contains('hidden')) { closeModals(); return; }
    if (ui.search) { els.searchInput.value = ''; ui.search = ''; els.searchBox.classList.remove('has-value'); render(); els.searchInput.blur(); }
    return;
  }
  if (typing) return;

  if (e.key === 'n' || e.key === 'N') { e.preventDefault(); map().view === 'mind' ? newMindNode() : newKanbanCard(); }
  else if (e.key === 'v' || e.key === 'V') { const m = map(); m.view = m.view === 'mind' ? 'kanban' : 'mind'; ui.selected = null; save(); render(); }
  else if (e.key === '/') { e.preventDefault(); els.searchInput.focus(); }
  else if (e.key === '?') { els.helpOverlay.classList.remove('hidden'); }
  else if (e.key === 'l' || e.key === 'L') { if (map().view === 'mind') autoLayout(); }
  else if (e.key === 'f' || e.key === 'F') { if (map().view === 'mind') fitView(); }
  else if (e.key === '+' || e.key === '=') { if (map().view === 'mind') zoomBy(1.25); }
  else if (e.key === '-') { if (map().view === 'mind') zoomBy(0.8); }
  else if (e.key === '0') { if (map().view === 'mind') resetZoom(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { if (ui.selected) deleteNode(ui.selected); }
});

/* ───────────────────────── boot ───────────────────────── */
applyTheme();
render();

// gentle first-run hint
if (!localStorage.getItem(LS_KEY + '.welcomed')) {
  setTimeout(() => toast('💡 Drag tray items onto the canvas / into columns to position them'), 900);
  localStorage.setItem(LS_KEY + '.welcomed', '1');
}