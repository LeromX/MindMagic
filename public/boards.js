'use strict';

function renderAll() {
  renderTopbar();
  if (S.board.view === 'mindmap') {
    els.kanban.hidden = true;
    els.canvas.hidden = false;
    renderMindmap();
    animIn(els.canvas);
  } else {
    els.canvas.hidden = true;
    els.kanban.hidden = false;
    renderKanban();
    animIn(els.kanban);
  }
  syncDetails();
}

function animIn(el) {
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}

function renderTopbar() {
  applyScheme();
  els.boardName.textContent = S.board.name;
  document.title = S.board.name + ' — MindMagic';
  els.mindToolbar.hidden = S.board.view !== 'mindmap';
  els.kanbanToolbar.hidden = S.board.view === 'mindmap';
  for (const b of els.viewToggle.querySelectorAll('.segbtn')) {
    b.classList.toggle('active', b.dataset.view === S.board.view);
  }
}

function setView(v) {
  if (!S.board || S.board.view === v) return;
  if (S.editing) commitEdit();
  S.board.view = v;
  S.selected = null;
  hideMiniToolbar();
  scheduleSave();
  renderAll();
}

function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  localStorage.setItem('mm_theme', t);
  els.themeBtn.innerHTML = t === 'dark' ? icons.sun : icons.moon;
}

function bindTopbar() {
  els.viewToggle.addEventListener('click', (e) => {
    const b = e.target.closest('.segbtn');
    if (b) setView(b.dataset.view);
  });
  els.fitBtn.addEventListener('click', () => fitView(true));
  els.tidyBtn.addEventListener('click', () => tidyMap());
  els.zoomIn.addEventListener('click', () => {
    const c = canvasCenter();
    zoomAt(1.25, c.x, c.y);
  });
  els.zoomOut.addEventListener('click', () => {
    const c = canvasCenter();
    zoomAt(1 / 1.25, c.x, c.y);
  });
  els.zoomLabel.addEventListener('click', () => {
    const c = canvasCenter();
    zoomAt(1 / S.vp.k, c.x, c.y);
  });
  els.addTopicBtn.addEventListener('click', () => {
    const w = worldCenter();
    addRootAt(w.x - 90, w.y - 24);
  });
  els.addColBtn.addEventListener('click', () => addColumnFlow());
  els.addCardBtn.addEventListener('click', () => addCardToInbox());
  els.themeBtn.addEventListener('click', () => {
    applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });
  els.save.addEventListener('click', () => saveNow());
  els.boardBtn.addEventListener('click', () => {
    if (els.boardMenu.hidden) renderBoardMenu();
    else els.boardMenu.hidden = true;
  });
  document.addEventListener('pointerdown', (e) => {
    if (!els.boardMenu.hidden && !e.target.closest('.board-ctl')) els.boardMenu.hidden = true;
  });
  window.addEventListener('resize', () => positionMiniToolbar());
}

async function renderBoardMenu() {
  const menu = els.boardMenu;
  try {
    S.boards = await store.listBoards();
  } catch (_) {
    setSave('error', 'Offline');
  }
  menu.hidden = false;
  menu.innerHTML = '';

  const head = document.createElement('div');
  head.className = 'menu-head';
  const inp = document.createElement('input');
  inp.value = S.board.name;
  inp.spellcheck = false;
  inp.placeholder = 'Board name';
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault();
      inp.blur();
    }
  });
  inp.addEventListener('blur', () => {
    const v = inp.value.trim().slice(0, 120);
    if (v && v !== S.board.name) {
      S.board.name = v;
      scheduleSave();
    }
    renderTopbar();
  });
  head.appendChild(inp);
  menu.appendChild(head);

  const act = document.createElement('div');
  act.className = 'menu-actions';
  const dup = document.createElement('button');
  dup.className = 'btn';
  dup.textContent = 'Duplicate';
  dup.title = 'Create a copy of this board';
  dup.addEventListener('click', () => duplicateBoardFlow());
  const exp = document.createElement('button');
  exp.className = 'btn';
  exp.textContent = 'Export…';
  exp.title = 'Export to Word, PDF, Excel, draw.io, FreeMind, Markdown or JSON';
  exp.addEventListener('click', () => {
    els.boardMenu.hidden = true;
    openExportDialog();
  });
  const imp = document.createElement('button');
  imp.className = 'btn';
  imp.textContent = 'Import';
  imp.title = 'Create a board from a JSON file';
  imp.addEventListener('click', () => importBoardFlow());
  act.appendChild(dup);
  act.appendChild(exp);
  act.appendChild(imp);
  menu.appendChild(act);

  const label = document.createElement('div');
  label.className = 'menu-label';
  label.textContent = 'All boards';
  menu.appendChild(label);

  const list = document.createElement('div');
  list.className = 'menu-list';

  if (!S.boards.length) {
    const empty = document.createElement('div');
    empty.className = 'menu-label';
    empty.style.textTransform = 'none';
    empty.textContent = 'No boards yet';
    list.appendChild(empty);
  }

  for (const meta of S.boards) {
    const item = document.createElement('button');
    item.className = 'menu-item' + (meta.id === S.board.id ? ' active' : '');

    const nm = document.createElement('span');
    nm.className = 'mi-name';
    nm.textContent = meta.name;

    const dt = document.createElement('span');
    dt.className = 'mi-date';
    dt.textContent = fmtDate(meta.updatedAt);

    const del = document.createElement('span');
    del.className = 'mi-del';
    del.innerHTML = icons.trash;
    del.title = 'Delete board';

    item.appendChild(nm);
    item.appendChild(dt);
    item.appendChild(del);

    item.addEventListener('click', async (e) => {
      if (e.target.closest('.mi-del')) {
        if (!confirm(`Delete board "${meta.name}"? This cannot be undone.`)) return;
        try {
          await store.deleteBoard(meta.id);
        } catch (_) {
          return;
        }
        S.boards = await store.listBoards().catch(() => []);
        if (S.board && S.board.id === meta.id) {
          els.boardMenu.hidden = true;
          const next = S.boards[0];
          if (next) await openBoard(next.id, true);
          else await createDefaultBoard();
        } else {
          renderBoardMenu();
        }
        return;
      }
      els.boardMenu.hidden = true;
      if (!S.board || meta.id !== S.board.id) await openBoard(meta.id, true);
    });

    list.appendChild(item);
  }
  menu.appendChild(list);

  const nb = document.createElement('button');
  nb.className = 'menu-new';
  nb.innerHTML = icons.plus + '<span>New board</span>';
  nb.addEventListener('click', async () => {
    els.boardMenu.hidden = true;
    await createBoardFlow();
  });
  menu.appendChild(nb);
}

async function openBoard(id, fit) {
  let b = null;
  try {
    b = await store.loadBoard(id);
  } catch (_) {}
  if (!b || !Array.isArray(b.nodes)) {
    S.boards = await store.listBoards().catch(() => []);
    const alt = S.boards.find((x) => x.id !== id);
    if (alt) return openBoard(alt.id, fit);
    return;
  }
  S.board = b;
  S.selected = null;
  S.editing = null;
  S.fitted = false;
  S.hueIdx = 1;
  S.sizes = new Map();
  hideMiniToolbar();
  resetHistory();
  localStorage.setItem('mm_board', id);
  renderAll();
  requestAnimationFrame(() => {
    if (!S.board || S.board.view !== 'mindmap') return;
    const hadPending = S.board.nodes.some((n) => n.x == null || n.y == null);
    if (hadPending) {
      arrangePending();
      renderMindmap();
    }
    if (!S.fitted) {
      S.fitted = true;
      fitView(false);
    }
  });
}

async function createBoardFlow() {
  if (S.editing) commitEdit();
  try {
    const b = await store.createBoard(newBoardData('Untitled map'));
    await openBoard(b.id, true);
    requestAnimationFrame(() => {
      const root = S.board && S.board.nodes[0];
      if (root) editNode(root.id);
    });
  } catch (_) {
    setSave('error', 'Could not create board');
  }
}

async function createDefaultBoard() {
  try {
    const b = await store.createBoard(newBoardData('My first map'));
    await openBoard(b.id, true);
  } catch (_) {
    setSave('error', 'Could not create board');
  }
}

async function init() {
  applyTheme(localStorage.getItem('mm_theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  bindTopbar();
  bindSchemeMenu();
  bindDetails();
  bindMindmap();
  bindExtras();
  bindExportDialog();
  bindKeys();
  window.addEventListener('beforeunload', () => {
    if (S.mode === 'server' && S.board) flushUnload();
  });
  try {
    S.boards = await store.listBoards();
  } catch (_) {
    S.mode = 'local';
    setSave('saving', 'Browser-only mode');
    try {
      S.boards = await store.listBoards();
    } catch (__) {
      S.boards = [];
    }
  }
  const last = localStorage.getItem('mm_board');
  const meta = S.boards.find((b) => b.id === last) || S.boards[0];
  if (meta) await openBoard(meta.id, true);
  else await createDefaultBoard();
}

init();
