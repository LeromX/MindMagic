'use strict';

function cardsFor(colId) {
  return S.board.nodes
    .filter((n) => (n.column || null) === colId)
    .sort((a, b) => (a.order || 0) - (b.order || 0));
}

function renderKanban() {
  const known = new Set(S.board.columns.map((c) => c.id));
  for (const n of S.board.nodes) {
    if (n.column && !known.has(n.column)) n.column = null;
  }
  const kb = els.kanban;
  kb.innerHTML = '';
  kb.appendChild(columnEl({ id: null, title: 'Inbox', inbox: true }));
  for (const c of S.board.columns) kb.appendChild(columnEl(c));
  kb.appendChild(makeAddCol());
}

function columnEl(c) {
  const col = document.createElement('div');
  col.className = 'col' + (c.inbox ? ' inbox' : '');
  col.dataset.col = c.id || '';

  const head = document.createElement('div');
  head.className = 'col-head';

  const title = document.createElement('span');
  title.className = 'col-title';
  title.textContent = c.title;
  if (!c.inbox) title.addEventListener('dblclick', () => editColTitle(c, title));

  const count = document.createElement('span');
  count.className = 'col-count';
  count.textContent = cardsFor(c.id).length;

  head.appendChild(title);
  head.appendChild(count);

  if (!c.inbox) {
    const del = document.createElement('button');
    del.className = 'col-del';
    del.innerHTML = icons.trash;
    del.title = 'Delete lane';
    del.addEventListener('click', () => deleteColumn(c));
    head.appendChild(del);
  }

  col.appendChild(head);

  const list = document.createElement('div');
  list.className = 'col-cards';

  for (const n of cardsFor(c.id)) list.appendChild(kcardEl(n));

  const addBtn = document.createElement('button');
  addBtn.className = 'addcard';
  addBtn.textContent = 'Add a card';
  addBtn.addEventListener('click', () => openComposer(c, list, addBtn));
  list.appendChild(addBtn);

  bindColDnD(c, col, list);
  col.appendChild(list);
  return col;
}

function makeAddCol() {
  const b = document.createElement('button');
  b.className = 'addcol';
  b.textContent = '+ Add lane';
  b.addEventListener('click', () => addColumnFlow());
  return b;
}

// Toolbar "+ Card": opens the composer in the first lane (the Inbox), like its own "Add a card" button.
function addCardToInbox() {
  if (S.board.view !== 'kanban') setView('kanban');
  const btn = els.kanban.querySelector('.col .addcard');
  if (btn) {
    btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    btn.click();
  }
}

function addColumnFlow() {
  // Lanes only exist on the kanban board, so show it rather than adding one out of sight.
  if (S.board.view !== 'kanban') setView('kanban');
  if (S.editing) commitEdit();
  pushHistory();
  const col = { id: 'c_' + uid(), title: 'New lane' };
  S.board.columns.push(col);
  scheduleSave();
  renderKanban();
  requestAnimationFrame(() => {
    const el = [...els.kanban.querySelectorAll('.col')].find((x) => x.dataset.col === col.id);
    if (el) editColTitle(col, el.querySelector('.col-title'));
  });
}

function editColTitle(c, title) {
  if (title.isContentEditable) return;
  title.contentEditable = 'true';
  title.focus();
  const r = document.createRange();
  r.selectNodeContents(title);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(r);
  let done = false;
  const finish = (save) => {
    if (done) return;
    done = true;
    title.contentEditable = 'false';
    title.onblur = null;
    title.onkeydown = null;
    title.onpaste = null;
    if (save) {
      const v = title.innerText.trim().slice(0, 80);
      if (v && v !== c.title) {
        pushHistory();
        c.title = v;
        scheduleSave();
      }
    }
    renderKanban();
  };
  title.onblur = () => finish(true);
  title.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      finish(true);
    } else if (e.key === 'Escape') {
      finish(false);
    }
  };
  title.onpaste = (e) => {
    e.preventDefault();
    const t = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, t);
  };
}

function deleteColumn(c) {
  if (S.editing) commitEdit();
  const cards = cardsFor(c.id);
  const msg = cards.length
    ? `Delete lane "${c.title}"? Its ${cards.length} card${cards.length > 1 ? 's' : ''} move to Inbox.`
    : `Delete lane "${c.title}"?`;
  if (!confirm(msg)) return;
  pushHistory();
  for (const n of cards) n.column = null;
  S.board.columns = S.board.columns.filter((x) => x.id !== c.id);
  scheduleSave();
  renderKanban();
}

function moveNodeToColumn(id, colId, idx) {
  const n = node(id);
  if (!n) return;
  pushHistory();
  const others = cardsFor(colId || null).filter((x) => x.id !== id);
  const i = clamp(idx, 0, others.length);
  n.column = colId || null;
  const final = [...others.slice(0, i), n, ...others.slice(i)];
  final.forEach((x, j) => { x.order = j; });
  scheduleSave();
  renderKanban();
}

function indexForY(list, y) {
  const cards = [...list.querySelectorAll('.kcard')];
  for (let i = 0; i < cards.length; i++) {
    const r = cards[i].getBoundingClientRect();
    if (y < r.top + r.height / 2) return i;
  }
  return cards.length;
}

function showDropLine(list, idx) {
  clearDropLine();
  const line = document.createElement('div');
  line.className = 'drop-line';
  const cards = [...list.querySelectorAll('.kcard')];
  if (idx >= cards.length) {
    const addBtn = list.querySelector('.addcard');
    list.insertBefore(line, addBtn);
  } else {
    list.insertBefore(line, cards[idx]);
  }
  S.dropLine = line;
}

function clearDropLine() {
  if (S.dropLine) {
    S.dropLine.remove();
    S.dropLine = null;
  }
}

function bindColDnD(c, col, list) {
  col.addEventListener('dragover', (e) => {
    if (S.dndId == null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    col.classList.add('dropover');
    showDropLine(list, indexForY(list, e.clientY));
  });
  col.addEventListener('dragleave', (e) => {
    if (e.relatedTarget && col.contains(e.relatedTarget)) return;
    col.classList.remove('dropover');
    clearDropLine();
  });
  col.addEventListener('drop', (e) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || S.dndId;
    const idx = indexForY(list, e.clientY);
    col.classList.remove('dropover');
    clearDropLine();
    S.dndId = null;
    if (id) moveNodeToColumn(id, c.id, idx);
  });
}

function topEpicOf(n) {
  let cur = n;
  const seen = new Set();
  while (cur && cur.parent && !seen.has(cur.parent)) {
    seen.add(cur.parent);
    const p = node(cur.parent);
    if (!p) break;
    if (p.epic) return p;
    cur = p;
  }
  return null;
}

function kcardEl(n) {
  const el = document.createElement('div');
  el.className = 'kcard' + (n.epic ? ' epic' : '');
  el.style.setProperty('--eh', schemeHue(n.hue));
  el.dataset.id = n.id;

  const bar = document.createElement('div');
  bar.className = 'bar';
  bar.style.background = hsl(n.hue, 65, 55);

  if (n.epic) {
    const tag = document.createElement('div');
    tag.className = 'epic-tag';
    const kids = childrenOf(n.id).length;
    tag.innerHTML = icons.flag + '<b>Epic</b>' + (kids ? `<i>${kids} subtask${kids > 1 ? 's' : ''}</i>` : '');
    el.appendChild(tag);

    const add = document.createElement('button');
    add.className = 'kadd';
    add.type = 'button';
    add.draggable = false;
    add.innerHTML = icons.plus;
    add.title = 'Add subtask (mind map child in this lane)';
    add.addEventListener('click', (e) => {
      e.stopPropagation();
      addSubtask(n.id);
    });
    add.addEventListener('mousedown', (e) => e.preventDefault());
    el.appendChild(add);
  }

  const anc = n.epic ? null : topEpicOf(n);
  if (anc) {
    const chip = document.createElement('button');
    chip.className = 'epic-chip';
    chip.type = 'button';
    chip.draggable = false;
    const d = document.createElement('i');
    d.style.background = hsl(anc.hue, 65, 55);
    chip.appendChild(d);
    chip.appendChild(document.createTextNode(anc.text || 'Epic'));
    chip.title = 'Jump to this epic in the mind map';
    chip.addEventListener('click', (e) => {
      e.stopPropagation();
      jumpToNode(anc.id);
    });
    chip.addEventListener('mousedown', (e) => e.preventDefault());
    el.appendChild(chip);
  }

  const txt = document.createElement('div');
  txt.className = 'kcard-text';
  txt.textContent = n.text;

  const del = document.createElement('button');
  del.className = 'kdel';
  del.draggable = false;
  del.innerHTML = icons.trash;
  del.title = 'Delete card';
  del.addEventListener('click', (e) => {
    e.stopPropagation();
    deleteNode(n.id);
  });

  el.appendChild(bar);
  el.appendChild(txt);
  const meta = cardMetaEl(n);
  if (meta) el.appendChild(meta);
  el.appendChild(del);

  el.addEventListener('dblclick', () => {
    clearTimeout(el._openTimer);
    editCard(n, el);
  });
  // Single click opens the card's details (notes, checklist, due date); double-click still edits the text.
  el.addEventListener('click', (e) => {
    if (e.target.closest('button, textarea, a') || el.classList.contains('editing') || e.detail > 1) return;
    clearTimeout(el._openTimer);
    el._openTimer = setTimeout(() => openDetails(n.id), 220);
  });

  el.addEventListener('dragstart', (e) => {
    S.dndId = n.id;
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', n.id);
    } catch (_) {}
    el.classList.add('dragging');
  });
  el.addEventListener('dragend', () => {
    el.classList.remove('dragging');
    clearDropLine();
    for (const c of els.kanban.querySelectorAll('.col')) c.classList.remove('dropover');
  });

  return el;
}

function editCard(n, kcard) {
  if (kcard.classList.contains('editing')) return;
  if (S.editing) commitEdit();
  kcard.classList.add('editing');
  const txt = kcard.querySelector('.kcard-text');
  const ta = document.createElement('textarea');
  ta.value = n.text;
  ta.spellcheck = false;
  ta.rows = Math.max(2, n.text.split('\n').length);
  txt.replaceWith(ta);
  ta.focus();
  ta.select();
  let done = false;
  const finish = (save) => {
    if (done) return;
    done = true;
    ta.onblur = null;
    ta.onkeydown = null;
    ta.oninput = null;
    if (save) {
      const v = ta.value.trim().slice(0, 2000);
      if (v !== n.text) {
        pushHistory();
        n.text = v;
        scheduleSave();
      }
    }
    renderKanban();
  };
  ta.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      finish(true);
    } else if (e.key === 'Escape') {
      finish(false);
    }
  };
  ta.onblur = () => finish(true);
  ta.oninput = () => {
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
  };
}

function addSubtask(epicId) {
  if (S.editing) commitEdit();
  const ep = node(epicId);
  if (!ep) return;
  pushHistory();
  const n = {
    id: 'n_' + uid(),
    text: '',
    parent: ep.id,
    x: null,
    y: null,
    hue: ep.hue,
    collapsed: false,
    epic: false,
    column: ep.column || null,
    order: 0
  };
  if (n.column) {
    const list = cardsFor(n.column);
    const idx = list.findIndex((x) => x.id === ep.id);
    const arr = [...list.slice(0, idx + 1), n, ...list.slice(idx + 1)];
    arr.forEach((x, i) => { x.order = i; });
  } else {
    n.order = maxOrder() + 1;
  }
  S.board.nodes.push(n);
  scheduleSave();
  renderKanban();
  requestAnimationFrame(() => {
    const el = [...els.kanban.querySelectorAll('.kcard')].find((x) => x.dataset.id === n.id);
    if (el) editCard(n, el);
  });
}

function openComposer(c, list, btn) {
  if (S.editing) commitEdit();
  const wrap = document.createElement('div');
  wrap.className = 'composer';
  const ta = document.createElement('textarea');
  ta.placeholder = 'Type a card… (Enter to save)';
  ta.spellcheck = false;
  wrap.appendChild(ta);
  list.insertBefore(wrap, btn);
  ta.focus();
  let done = false;
  const finish = (save) => {
    if (done) return;
    done = true;
    ta.onblur = null;
    ta.onkeydown = null;
    ta.oninput = null;
    const text = ta.value.trim().slice(0, 2000);
    if (save && text) {
      pushHistory();
      S.board.nodes.push({
        id: 'n_' + uid(),
        text,
        parent: null,
        x: null,
        y: null,
        hue: nextHue(),
        collapsed: false,
        column: c.id || null,
        order: maxOrder() + 1
      });
      scheduleSave();
      renderKanban();
      requestAnimationFrame(() => {
        const col = [...els.kanban.querySelectorAll('.col')].find((x) => x.dataset.col === (c.id || ''));
        if (col) {
          const l = col.querySelector('.col-cards');
          openComposer(c, l, l.querySelector('.addcard'));
        }
      });
    } else {
      renderKanban();
    }
  };
  ta.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      finish(true);
    } else if (e.key === 'Escape') {
      finish(false);
    }
  };
  ta.onblur = () => finish(true);
  ta.oninput = () => {
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
  };
}
