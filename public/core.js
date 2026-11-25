'use strict';

const $ = (s) => document.querySelector(s);

  const els = {
    canvas: $('#canvas'),
    world: $('#world'),
    edges: $('#edges'),
    mini: $('#miniToolbar'),
    hint: $('#emptyHint'),
    kanban: $('#kanban'),
    boardBtn: $('#boardBtn'),
    boardName: $('#boardName'),
    boardMenu: $('#boardMenu'),
    viewToggle: $('#viewToggle'),
    mindToolbar: $('#mindToolbar'),
    kanbanToolbar: $('#kanbanToolbar'),
    addTopicBtn: $('#addTopicBtn'),
    zoomIn: $('#zoomInBtn'),
    zoomOut: $('#zoomOutBtn'),
    zoomLabel: $('#zoomLabel'),
    fitBtn: $('#fitBtn'),
    tidyBtn: $('#tidyBtn'),
    addColBtn: $('#addColumnBtn'),
    addCardBtn: $('#addCardBtn'),
    save: $('#saveState'),
    saveLabel: $('#saveLabel'),
    themeBtn: $('#themeBtn'),
    schemeBtn: $('#schemeBtn'),
    details: $('#details'),
    dTitle: $('#dTitle'),
    dNote: $('#dNote'),
    dDue: $('#dDue'),
    dDueClear: $('#dDueClear'),
    dDueState: $('#dDueState'),
    dDot: $('#dDot'),
    dWhere: $('#dWhere'),
    dChecklist: $('#dChecklist'),
    dAddCheck: $('#dAddCheck'),
    dDeleteNote: $('#dDeleteNote'),
    dClose: $('#dClose'),
    schemeMenu: $('#schemeMenu'),
    helpBtn: $('#helpBtn'),
    helpPanel: $('#helpPanel'),
    undoBtn: $('#undoBtn'),
    redoBtn: $('#redoBtn'),
    collapseAllBtn: $('#collapseAllBtn'),
    searchOverlay: $('#searchOverlay'),
    searchInput: $('#searchInput'),
    searchResults: $('#searchResults'),
    searchEmpty: $('#searchEmpty'),
    exportOverlay: $('#exportOverlay'),
    exportClose: $('#exportClose')
  };

  const icons = {
    plus: '<svg width="13" height="13" viewBox="0 0 16 16"><path d="M8 3.5v9M3.5 8h9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    child: '<svg width="14" height="14" viewBox="0 0 16 16"><circle cx="4" cy="4.5" r="1.9" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="12" cy="12" r="1.9" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M4 6.6V9a3 3 0 0 0 3 3h3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    pencil: '<svg width="13" height="13" viewBox="0 0 16 16"><path d="M11.5 2.5a1.7 1.7 0 0 1 2.4 2.4L6 12.8l-3.2.8.8-3.2 7.9-7.9z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
    trash: '<svg width="13" height="13" viewBox="0 0 16 16"><path d="M2.5 4.5h11M6.5 2.5h3M4 4.5l.7 8a1 1 0 0 0 1 .9h4.6a1 1 0 0 0 1-.9l.7-8M6.7 7v4M9.3 7v4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
    chevD: '<svg width="11" height="11" viewBox="0 0 12 12"><path d="M2.5 4.5L6 8l3.5-3.5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    chevR: '<svg width="11" height="11" viewBox="0 0 12 12"><path d="M4.5 2.5L8 6l-3.5 3.5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    sun: '<svg width="15" height="15" viewBox="0 0 16 16"><circle cx="8" cy="8" r="3.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 1.2v1.9M8 12.9v1.9M1.2 8h1.9M12.9 8h1.9M3.2 3.2l1.3 1.3M11.5 11.5l1.3 1.3M12.8 3.2l-1.3 1.3M4.5 11.5l-1.3 1.3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    moon: '<svg width="15" height="15" viewBox="0 0 16 16"><path d="M13.6 9.7A6.2 6.2 0 0 1 6.3 2.4a6.2 6.2 0 1 0 7.3 7.3z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
    help: '<svg width="15" height="15" viewBox="0 0 16 16"><path d="M5.8 6.2a2.4 2.4 0 1 1 3.4 2.2c-.8.4-1.2.9-1.2 1.9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="13" r="1.1" fill="currentColor"/></svg>',
    undo: '<svg width="14" height="14" viewBox="0 0 16 16"><path d="M6.2 3 3 6.2l3.2 3.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 6.2h6.4a3.6 3.6 0 0 1 0 7.2H7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    redo: '<svg width="14" height="14" viewBox="0 0 16 16"><path d="M9.8 3 13 6.2 9.8 9.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M13 6.2H6.6a3.6 3.6 0 0 0 0 7.2H9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    drop: '<svg width="13" height="13" viewBox="0 0 16 16"><path d="M8 1.8S3.8 6.3 3.8 9.2a4.2 4.2 0 0 0 8.4 0C12.2 6.3 8 1.8 8 1.8z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
    note: '<svg width="12" height="12" viewBox="0 0 16 16"><path d="M4 2.2h5.6L12.8 5.4V13a.8.8 0 0 1-.8.8H4a.8.8 0 0 1-.8-.8V3a.8.8 0 0 1 .8-.8z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M5.6 7.4h4.8M5.6 10h3.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
    clock: '<svg width="11" height="11" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 4.8V8l2.2 1.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    check: '<svg width="11" height="11" viewBox="0 0 16 16"><path d="M3 8.4l3.2 3.1L13 4.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    flag: '<svg width="11" height="11" viewBox="0 0 16 16"><path d="M4 14V2.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M4 3.2h7.6L9.4 5.9l2.2 2.7H4z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>'
  };

  const PALETTE = [222, 12, 32, 152, 190, 262, 300, 330, 46, 96, 172, 288];
  const WORLD_PAD = 8000;

  const uid = () => 'x' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const fmtDate = (ts) => new Date(ts || Date.now()).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  // Node colours go through the board's colour scheme (schemes.js).
  const hsl = (h, s, l) => {
    const c = schemeColor(h, s, l);
    return `hsl(${c.h} ${c.s}% ${c.l}%)`;
  };

  const S = {
    mode: 'server',
    boards: [],
    board: null,
    selected: null,
    editing: null,
    sizes: new Map(),
    vp: { x: 0, y: 0, k: 1 },
    pan: null,
    drag: null,
    dndId: null,
    dropLine: null,
    hintTarget: null,
    dirtyTimer: null,
    pendingBoard: null,
    saving: false,
    saveQueued: false,
    fitted: false,
    fitRaf: 0,
    hueIdx: 1,
    searchIdx: -1,
    helpTimer: 0,
    helpPinned: false
  };

  const api = async (path, opts = {}) => {
    const r = await fetch('/api' + path, {
      headers: { 'Content-Type': 'application/json' },
      ...opts
    });
    if (!r.ok) throw new Error('API ' + r.status);
    return r.json();
  };

  const localBoards = () => {
    try {
      return JSON.parse(localStorage.getItem('mm_boards') || '[]');
    } catch (_) {
      return [];
    }
  };
  const saveLocalBoards = (list) => localStorage.setItem('mm_boards', JSON.stringify(list));

  const store = {
    async listBoards() {
      if (S.mode === 'local') return localBoards().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      return api('/boards');
    },
    async createBoard(board) {
      if (S.mode === 'local') {
        const b = { ...board, id: 'b_' + uid(), createdAt: Date.now(), updatedAt: Date.now() };
        saveLocalBoards([...localBoards(), b]);
        return b;
      }
      return api('/boards', { method: 'POST', body: JSON.stringify(board) });
    },
    async loadBoard(id) {
      if (S.mode === 'local') return localBoards().find((b) => b.id === id) || null;
      return api('/boards/' + id);
    },
    async saveBoard(board) {
      if (S.mode === 'local') {
        board.updatedAt = Date.now();
        saveLocalBoards(localBoards().map((b) => (b.id === board.id ? board : b)));
        return;
      }
      await api('/boards/' + board.id, { method: 'PUT', body: JSON.stringify(board) });
    },
    async deleteBoard(id) {
      if (S.mode === 'local') {
        saveLocalBoards(localBoards().filter((b) => b.id !== id));
        return;
      }
      await api('/boards/' + id, { method: 'DELETE' });
    }
  };

  function setSave(state, label) {
    els.save.className = 'save ' + state;
    els.saveLabel.textContent = label;
  }

  function scheduleSave() {
    S.pendingBoard = S.board;
    setSave('saving', 'Saving…');
    clearTimeout(S.dirtyTimer);
    S.dirtyTimer = setTimeout(saveNow, 450);
  }

  async function saveNow() {
    clearTimeout(S.dirtyTimer);
    const board = S.pendingBoard || S.board;
    S.pendingBoard = null;
    if (!board || S.saving) {
      if (S.saving) S.saveQueued = true;
      return;
    }
    S.saving = true;
    try {
      await store.saveBoard(board);
      setSave('saved', 'All changes saved');
    } catch (_) {
      setSave('error', 'Save failed — click to retry');
    } finally {
      S.saving = false;
      if (S.saveQueued) {
        S.saveQueued = false;
        saveNow();
      }
    }
  }

  function flushUnload() {
    if (!S.board) return;
    try {
      fetch('/api/boards/' + S.board.id, {
        method: 'PUT',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(S.board)
      });
    } catch (_) {}
  }

  const H = { stack: [], idx: -1, cap: 100 };

  function snapshotBoard() {
    return JSON.stringify({
      nodes: S.board ? S.board.nodes : [],
      columns: S.board ? S.board.columns : []
    });
  }

  function resetHistory() {
    H.stack = [snapshotBoard()];
    H.idx = 0;
  }

  function pushHistory() {
    if (!S.board) return;
    const snap = snapshotBoard();
    if (H.stack[H.idx] === snap) return;
    H.stack = H.stack.slice(0, H.idx + 1);
    H.stack.push(snap);
    if (H.stack.length > H.cap) H.stack.shift();
    H.idx = H.stack.length - 1;
  }

  function applySnapshot(snap) {
    const d = JSON.parse(snap);
    S.board.nodes = d.nodes;
    S.board.columns = d.columns;
    if (S.editing) S.editing = null;
    S.selected = null;
    hideMiniToolbar();
    scheduleSave();
    renderAll();
  }

  function undo() {
    if (!S.board) return;
    if (S.editing) cancelEdit();
    if (H.idx > 0) {
      H.idx--;
      applySnapshot(H.stack[H.idx]);
    }
  }

  function redo() {
    if (!S.board) return;
    if (S.editing) cancelEdit();
    if (H.idx < H.stack.length - 1) {
      H.idx++;
      applySnapshot(H.stack[H.idx]);
    }
  }

  function newBoardData(name) {
    return {
      name: name || 'Untitled map',
      view: 'mindmap',
      columns: [
        { id: 'c_todo', title: 'To do' },
        { id: 'c_doing', title: 'In progress' },
        { id: 'c_done', title: 'Done' }
      ],
      nodes: [
        { id: 'n_' + uid(), text: 'Central topic', parent: null, x: 0, y: 0, hue: PALETTE[0], collapsed: false, column: null, order: 0 }
      ],
      createdAt: Date.now()
    };
  }

  const node = (id) => (S.board ? S.board.nodes.find((n) => n.id === id) : null);
  const childrenOf = (id) => S.board.nodes.filter((n) => n.parent === id);

  const isDescendant = (id, ancestorId) => {
    let cur = node(id);
    const seen = new Set();
    while (cur && cur.parent && !seen.has(cur.parent)) {
      if (cur.parent === ancestorId) return true;
      seen.add(cur.parent);
      cur = node(cur.parent);
    }
    return false;
  };

  function visibleNodes() {
    const byParent = new Map();
    for (const n of S.board.nodes) {
      const key = n.parent || null;
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key).push(n);
    }
    const out = [];
    const walk = (pid, show) => {
      const kids = byParent.get(pid) || [];
      for (const k of kids) {
        if (!show) break;
        out.push(k);
        walk(k.id, !k.collapsed);
      }
    };
    walk(null, true);
    return out;
  }

  function nextHue() {
    return PALETTE[S.hueIdx++ % PALETTE.length];
  }

  function maxOrder() {
    return S.board.nodes.reduce((m, n) => Math.max(m, n.order || 0), 0);
  }

  function applyTransform() {
    const { x, y, k } = S.vp;
    els.world.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
    els.canvas.style.backgroundSize = `${26 * k}px ${26 * k}px`;
    els.canvas.style.backgroundPosition = `${x}px ${y}px`;
    els.zoomLabel.textContent = Math.round(k * 100) + '%';
  }

  function zoomAt(factor, cx, cy) {
    const k2 = clamp(S.vp.k * factor, 0.08, 2.2);
    const s = k2 / S.vp.k;
    S.vp.x = cx - (cx - S.vp.x) * s;
    S.vp.y = cy - (cy - S.vp.y) * s;
    S.vp.k = k2;
    applyTransform();
    positionMiniToolbar();
  }

  const canvasCenter = () => ({ x: els.canvas.clientWidth / 2, y: els.canvas.clientHeight / 2 });
  const worldCenter = () => {
    const c = canvasCenter();
    return { x: (c.x - S.vp.x) / S.vp.k, y: (c.y - S.vp.y) / S.vp.k };
  };

  function toWorld(cx, cy) {
    const r = els.canvas.getBoundingClientRect();
    return {
      x: (cx - r.left - S.vp.x) / S.vp.k,
      y: (cy - r.top - S.vp.y) / S.vp.k
    };
  }

  function targetView(x, y, k, animate) {
    cancelAnimationFrame(S.fitRaf);
    if (!animate) {
      S.vp = { x, y, k };
      applyTransform();
      positionMiniToolbar();
      return;
    }
    const from = { ...S.vp };
    const to = { x, y, k };
    const t0 = performance.now();
    const dur = 280;
    const step = (t) => {
      const p = clamp((t - t0) / dur, 0, 1);
      const e = 1 - Math.pow(1 - p, 3);
      S.vp.x = from.x + (to.x - from.x) * e;
      S.vp.y = from.y + (to.y - from.y) * e;
      S.vp.k = from.k + (to.k - from.k) * e;
      applyTransform();
      positionMiniToolbar();
      if (p < 1) S.fitRaf = requestAnimationFrame(step);
    };
    S.fitRaf = requestAnimationFrame(step);
  }

  function fitView(animate) {
    const vis = visibleNodes();
    const vw = els.canvas.clientWidth;
    const vh = els.canvas.clientHeight;
    if (!vis.length) {
      targetView(vw / 2, vh / 2, 1, animate);
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of vis) {
      const sz = S.sizes.get(n.id) || { w: 160, h: 44 };
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + sz.w);
      maxY = Math.max(maxY, n.y + sz.h);
    }
    const pad = 80;
    const bw = maxX - minX + pad * 2;
    const bh = maxY - minY + pad * 2;
    const k = clamp(Math.min(vw / bw, vh / bh, 1.1), 0.08, 1.1);
    targetView((vw - bw * k) / 2 + pad * k - minX * k, (vh - bh * k) / 2 + pad * k - minY * k, k, animate);
  }

  function arrangePending() {
    const pend = S.board.nodes.filter((n) => n.x == null || n.y == null);
    if (!pend.length) return;
    const c = worldCenter();
    pend.forEach((n, i) => {
      n.x = c.x - 80;
      n.y = c.y + (i - (pend.length - 1) / 2) * 92 - 30;
    });
    scheduleSave();
  }

