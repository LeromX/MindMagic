'use strict';

function openSearch() {
  if (!S.board) return;
  els.searchOverlay.hidden = false;
  els.searchInput.value = '';
  renderSearch('');
  els.searchInput.focus();
}

function closeSearch() {
  els.searchOverlay.hidden = true;
}

function renderSearch(q) {
  const ql = q.trim().toLowerCase();
  const res = els.searchResults;
  res.innerHTML = '';
  // Cards whose title matches come first, then cards matched only by their notes.
  const inTitle = S.board.nodes.filter((n) => (n.text || '').toLowerCase().includes(ql));
  const inNote = ql ? S.board.nodes.filter((n) => !inTitle.includes(n) && (n.note || '').toLowerCase().includes(ql)) : [];
  const matches = inTitle.concat(inNote).slice(0, 8);
  els.searchEmpty.hidden = matches.length > 0;
  for (const n of matches) {
    const item = document.createElement('button');
    item.className = 'sr-item';
    item.dataset.id = n.id;

    const dot = document.createElement('span');
    dot.className = 'sr-dot';
    dot.style.background = hsl(n.hue, 65, 55);

    const txt = document.createElement('span');
    txt.className = 'sr-text';
    txt.textContent = n.text || '(empty card)';
    const note = n.note || '';
    const hit = ql ? note.toLowerCase().indexOf(ql) : -1;
    if (hit >= 0 && !(n.text || '').toLowerCase().includes(ql)) {
      const snip = document.createElement('small');
      snip.className = 'sr-snip';
      const from = Math.max(0, hit - 24);
      snip.textContent = (from ? '…' : '') + note.slice(from, hit + ql.length + 40).replace(/\s+/g, ' ') + '…';
      txt.appendChild(snip);
    }

    const badge = document.createElement('span');
    badge.className = 'sr-badge';
    badge.textContent = laneLabel(n);

    item.appendChild(dot);
    item.appendChild(txt);
    item.appendChild(badge);
    item.addEventListener('click', () => jumpToNode(n.id));
    res.appendChild(item);
  }
  S.searchIdx = matches.length ? 0 : -1;
  updateSearchActive();
}

function laneLabel(n) {
  if (n.parent) {
    const p = node(n.parent);
    return p ? '↳ ' + (p.text || '(empty)').slice(0, 24) : 'branch';
  }
  if (!n.column) return 'Inbox';
  const c = S.board.columns.find((x) => x.id === n.column);
  return c ? c.title : 'lane';
}

function updateSearchActive() {
  [...els.searchResults.children].forEach((el, i) => {
    el.classList.toggle('active', i === S.searchIdx);
  });
}

function jumpToNode(id) {
  closeSearch();
  const n = node(id);
  if (!n) return;
  if (S.board.view !== 'mindmap') setView('mindmap');
  requestAnimationFrame(() => {
    const sz = S.sizes.get(id) || { w: 170, h: 46 };
    const k = clamp(S.vp.k, 0.55, 1.05);
    const c = canvasCenter();
    targetView(c.x - (n.x + sz.w / 2) * k, c.y - (n.y + sz.h / 2) * k, k, true);
    selectNode(id);
    const el = nodeEl(id);
    if (el) {
      el.classList.add('flash');
      setTimeout(() => el.classList.remove('flash'), 1400);
    }
  });
}

function showHelp() {
  clearTimeout(S.helpTimer);
  els.helpPanel.hidden = false;
}

function scheduleHideHelp() {
  if (S.helpPinned) return;
  clearTimeout(S.helpTimer);
  S.helpTimer = setTimeout(() => {
    els.helpPanel.hidden = true;
  }, 240);
}

function exportBoardFlow() {
  openExportDialog();
}

function importBoardFlow() {
  els.boardMenu.hidden = true;
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.json,application/json';
  inp.addEventListener('change', async () => {
    const f = inp.files && inp.files[0];
    if (!f) return;
    try {
      const raw = JSON.parse(await f.text());
      delete raw.id;
      raw.name = (raw.name || 'Imported') + ' (imported)';
      if (!Array.isArray(raw.nodes)) throw new Error('bad file');
      const b = await store.createBoard(raw);
      await openBoard(b.id, true);
    } catch (_) {
      setSave('error', 'Import failed — invalid file');
    }
  });
  inp.click();
}

async function duplicateBoardFlow() {
  els.boardMenu.hidden = true;
  try {
    const copy = JSON.parse(JSON.stringify(S.board));
    delete copy.id;
    delete copy.updatedAt;
    copy.name = (copy.name || 'Untitled') + ' copy';
    const b = await store.createBoard(copy);
    await openBoard(b.id, true);
  } catch (_) {
    setSave('error', 'Could not duplicate board');
  }
}

function bindExtras() {
  els.helpBtn.innerHTML = icons.help;
  els.helpBtn.addEventListener('mouseenter', showHelp);
  els.helpBtn.addEventListener('mouseleave', scheduleHideHelp);
  els.helpBtn.addEventListener('click', () => {
    if (els.helpPanel.hidden) {
      S.helpPinned = true;
      showHelp();
    } else {
      S.helpPinned = false;
      els.helpPanel.hidden = true;
    }
  });
  els.helpPanel.addEventListener('mouseenter', () => clearTimeout(S.helpTimer));
  els.helpPanel.addEventListener('mouseleave', scheduleHideHelp);
  document.addEventListener('pointerdown', (e) => {
    if (S.helpPinned && !e.target.closest('#helpPanel, #helpBtn')) {
      S.helpPinned = false;
      els.helpPanel.hidden = true;
    }
  });

  els.undoBtn.addEventListener('click', undo);
  els.redoBtn.addEventListener('click', redo);
  els.collapseAllBtn.addEventListener('click', toggleAllCollapsed);

  els.searchOverlay.addEventListener('pointerdown', (e) => {
    if (e.target === els.searchOverlay) closeSearch();
  });
  els.searchInput.addEventListener('input', () => renderSearch(els.searchInput.value));
  els.searchInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
    const items = [...els.searchResults.children];
    if (e.key === 'Escape') {
      e.preventDefault();
      closeSearch();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (items.length) {
        S.searchIdx = (S.searchIdx + 1) % items.length;
        updateSearchActive();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (items.length) {
        S.searchIdx = (S.searchIdx - 1 + items.length) % items.length;
        updateSearchActive();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (S.searchIdx >= 0 && items[S.searchIdx]) jumpToNode(items[S.searchIdx].dataset.id);
    }
  });

  document.addEventListener('keydown', (e) => {
    const inEditor = e.target.closest('input, textarea, [contenteditable="true"], [contenteditable="plaintext-only"], #searchOverlay');
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (!inEditor) openSearch();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      if (inEditor) return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      if (inEditor) return;
      e.preventDefault();
      redo();
      return;
    }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !inEditor) {
      e.preventDefault();
      openSearch();
    }
  });
}
