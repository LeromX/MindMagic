'use strict';

function renderMindmap() {
  if (S.editing) return;
  els.edges.innerHTML = '';
  for (const el of [...els.world.querySelectorAll('.node')]) el.remove();

  const vis = visibleNodes();
  els.hint.hidden = S.board.nodes.length !== 0;

  for (const n of vis) {
    const el = document.createElement('div');
    el.className = 'node'
      + (n.parent === null ? ' root' : '')
      + (n.epic ? ' epic' : '')
      + (n.id === S.selected ? ' selected' : '');
    el.dataset.id = n.id;
    el.style.transform = `translate(${n.x}px, ${n.y}px)`;
    el.style.zIndex = n.parent === null ? 4 : 2;
    el.style.setProperty('--eh', schemeHue(n.hue));

    const accent = document.createElement('div');
    accent.className = 'accent';
    accent.style.background = hsl(n.hue, 65, 55);
    el.appendChild(accent);

    if (n.epic) {
      const tag = document.createElement('span');
      tag.className = 'epic-tag';
      tag.innerHTML = icons.flag + '<b>Epic</b>';
      const kids = childrenOf(n.id).length;
      if (kids) {
        tag.innerHTML += `<i>${kids} subtask${kids > 1 ? 's' : ''}</i>`;
      }
      el.appendChild(tag);
    }

    const txt = document.createElement('div');
    txt.className = 'node-text';
    txt.textContent = n.text;
    el.appendChild(txt);
    const meta = cardMetaEl(n);
    if (meta) el.appendChild(meta);

    const kids = childrenOf(n.id);
    if (kids.length) {
      const chev = document.createElement('button');
      chev.className = 'chev' + (n.collapsed ? ' open' : '');
      chev.innerHTML = n.collapsed ? icons.chevR : icons.chevD;
      chev.title = (n.collapsed ? 'Expand' : 'Collapse') + ` (${kids.length})`;
      el.appendChild(chev);
    }

    els.world.appendChild(el);
  }

  measureSizes();
  drawWires();
  buildMiniToolbar();
  positionMiniToolbar();
}

function measureSizes() {
  for (const el of els.world.querySelectorAll('.node')) {
    S.sizes.set(el.dataset.id, { w: el.offsetWidth, h: el.offsetHeight });
  }
}

function roundedPath(pts, r) {
  if (pts.length === 2) {
    return `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}L${pts[1][0].toFixed(1)} ${pts[1][1].toFixed(1)}`;
  }
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const vx1 = x1 - x0, vy1 = y1 - y0;
    const vx2 = x2 - x1, vy2 = y2 - y1;
    const l1 = Math.hypot(vx1, vy1) || 1;
    const l2 = Math.hypot(vx2, vy2) || 1;
    const rr = Math.min(r, l1 / 2, l2 / 2);
    const ax = x1 - (vx1 / l1) * rr;
    const ay = y1 - (vy1 / l1) * rr;
    const bx = x1 + (vx2 / l2) * rr;
    const by = y1 + (vy2 / l2) * rr;
    d += `L${ax.toFixed(1)} ${ay.toFixed(1)}Q${x1.toFixed(1)} ${y1.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  d += `L${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
  return d;
}

function drawWires() {
  let html = '';
  for (const n of visibleNodes()) {
    if (!n.parent) continue;
    const p = node(n.parent);
    if (!p) continue;
    const ps = S.sizes.get(p.id);
    const cs = S.sizes.get(n.id);
    if (!ps || !cs) continue;
    const sy = p.y + ps.h / 2;
    const ey = n.y + cs.h / 2;
    let sx, ex;
    if (n.x + cs.w / 2 >= p.x + ps.w / 2) {
      sx = p.x + ps.w;
      ex = n.x;
    } else {
      sx = p.x;
      ex = n.x + cs.w;
    }
    const W = WORLD_PAD;
    let d;
    if (Math.abs(ey - sy) < 1) {
      d = `M${(sx + W).toFixed(1)} ${(sy + W).toFixed(1)}L${(ex + W).toFixed(1)} ${(ey + W).toFixed(1)}`;
    } else if (Math.abs(ex - sx) < 14) {
      const mx = (sx + ex) / 2 + W;
      d = `M${(sx + W).toFixed(1)} ${(sy + W).toFixed(1)}C${mx.toFixed(1)} ${(sy + W).toFixed(1)} ${mx.toFixed(1)} ${(ey + W).toFixed(1)} ${(ex + W).toFixed(1)} ${(ey + W).toFixed(1)}`;
    } else {
      const midX = (sx + ex) / 2;
      d = roundedPath([[sx + W, sy + W], [midX + W, sy + W], [midX + W, ey + W], [ex + W, ey + W]], 15);
    }
    html += `<path class="wire" stroke="${hsl(n.hue, 62, 58)}" d="${d}"/>`;
  }
  els.edges.innerHTML = html;
}

function nodeEl(id) {
  return [...els.world.querySelectorAll('.node')].find((el) => el.dataset.id === id);
}

function selectNode(id) {
  S.selected = id;
  for (const el of els.world.querySelectorAll('.node')) {
    el.classList.toggle('selected', el.dataset.id === id);
  }
  buildMiniToolbar();
  positionMiniToolbar();
}

function deselect() {
  S.selected = null;
  for (const el of els.world.querySelectorAll('.node')) el.classList.remove('selected');
  hideMiniToolbar();
}

const MINI_IDLE_MS = 2500;
let miniIdleTimer = 0;

function armMiniFade() {
  clearTimeout(miniIdleTimer);
  els.mini.classList.remove('faded');
  miniIdleTimer = setTimeout(function tick() {
    if (els.mini.matches(':hover') || S.colorPickFor) {
      miniIdleTimer = setTimeout(tick, MINI_IDLE_MS);
    } else {
      els.mini.classList.add('faded');
    }
  }, MINI_IDLE_MS);
}

function disarmMiniFade() {
  clearTimeout(miniIdleTimer);
  els.mini.classList.remove('faded');
}

function buildMiniToolbar() {
  const n = node(S.selected);
  if (!n || S.board.view !== 'mindmap' || S.editing) {
    hideMiniToolbar();
    return;
  }
  els.mini.innerHTML = '';
  if (S.colorPickFor !== n.id) S.colorPickFor = null;
  const mk = (icon, title, cls, fn) => {
    const b = document.createElement('button');
    b.innerHTML = icon;
    b.title = title;
    if (cls) b.className = cls;
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
    els.mini.appendChild(b);
  };
  mk(icons.child, 'Add child (Tab)', '', () => addChild(n.id));
  mk(icons.plus, 'Add sibling (Enter)', '', () => addSibling(n.id));
  mk(icons.pencil, 'Edit text', '', () => editNode(n.id));
  mk(icons.note, 'Notes, checklist & due date (N)', n.note || n.due ? 'on' : '', () => openDetails(n.id));
  mk(icons.drop, 'Choose color', S.colorPickFor === n.id ? 'on' : '', () => toggleColorPicker(n.id));
  mk(icons.flag, n.epic ? 'Remove epic (E)' : 'Mark as epic (E)', n.epic ? 'on' : '', () => toggleEpic(n.id));
  if (childrenOf(n.id).length) {
    mk(n.collapsed ? icons.chevR : icons.chevD, n.collapsed ? 'Expand' : 'Collapse', '', () => toggleCollapse(n.id));
  }
  mk(icons.trash, 'Delete (Del)', 't-danger', () => deleteNode(n.id));
  if (S.colorPickFor === n.id) els.mini.appendChild(colorPickerEl(n));
  els.mini.hidden = false;
  armMiniFade();
}

// Swatch popover under the quick toolbar: the 12 palette slots, shown in the board's colour scheme.
function colorPickerEl(n) {
  const pop = document.createElement('div');
  pop.className = 'color-pop';
  pop.addEventListener('pointerdown', (e) => e.stopPropagation());
  for (const h of PALETTE) {
    const b = document.createElement('button');
    b.className = 'swatch' + (h === n.hue ? ' active' : '');
    b.style.background = hsl(h, 65, 55);
    b.title = h === n.hue ? 'Current color' : 'Use this color';
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      setColor(n.id, h);
    });
    pop.appendChild(b);
  }
  return pop;
}

function toggleColorPicker(id) {
  S.colorPickFor = S.colorPickFor === id ? null : id;
  buildMiniToolbar();
  positionMiniToolbar();
}

// Colours the card and the branch below it; sub-branches that were given their own colour keep it.
function setColor(id, hue) {
  const n = node(id);
  S.colorPickFor = null;
  if (!n || n.hue === hue) {
    buildMiniToolbar();
    positionMiniToolbar();
    return;
  }
  pushHistory();
  const old = n.hue;
  const paint = (x) => {
    x.hue = hue;
    for (const k of childrenOf(x.id)) if (k.hue === old) paint(k);
  };
  paint(n);
  pushHistory();
  scheduleSave();
  renderMindmap();
  buildMiniToolbar();
  positionMiniToolbar();
}

function hideMiniToolbar() {
  disarmMiniFade();
  els.mini.hidden = true;
}

function positionMiniToolbar() {
  if (els.mini.hidden || !S.selected || !S.board || S.board.view !== 'mindmap') return;
  const n = node(S.selected);
  const el = nodeEl(S.selected);
  if (!n || !el) {
    hideMiniToolbar();
    return;
  }
  const k = S.vp.k;
  const sx = n.x * k + S.vp.x;
  const sy = n.y * k + S.vp.y;
  const w = el.offsetWidth * k;
  const h = el.offsetHeight * k;
  const tw = els.mini.offsetWidth;
  const th = els.mini.offsetHeight;
  const cw = els.canvas.clientWidth;
  const ch = els.canvas.clientHeight;
  const left = clamp(sx + w / 2 - tw / 2, 8, Math.max(8, cw - tw - 8));
  let top = sy - th - 12;
  const above = top >= 8;
  if (!above) top = Math.min(sy + h + 12, ch - th - 8);
  // Open the colour palette on the side away from the card so it never covers it.
  const pop = els.mini.querySelector('.color-pop');
  const popUp = above && (!pop || top - pop.offsetHeight - 6 >= 8);
  els.mini.classList.toggle('pop-up', popUp);
  els.mini.style.left = left + 'px';
  els.mini.style.top = top + 'px';
}

function addChild(parentId) {
  if (S.editing) commitEdit();
  const p = node(parentId);
  if (!p) return;
  pushHistory();
  const pos = childSlot(p);
  const child = {
    id: 'n_' + uid(),
    text: '',
    parent: p.id,
    x: pos.x,
    y: pos.y,
    hue: p.parent === null ? nextHue() : p.hue,
    collapsed: false,
    column: null,
    order: maxOrder() + 1
  };
  S.board.nodes.push(child);
  S.selected = child.id;
  renderMindmap();
  if (pos.side === 'left') {
    // Left-hand branches grow leftwards: right-align the new card at the gap from its parent.
    child.x = p.x - ROOM_HGAP - nodeSize(child).w;
  }
  makeRoom(child.id);
  scheduleSave();
  renderMindmap();
  editNode(child.id);
}

function addSibling(id) {
  if (S.editing) commitEdit();
  const n = node(id);
  if (!n) return;
  pushHistory();
  if (n.parent === null) {
    addRootAt(n.x, n.y + (S.sizes.get(n.id) || { h: 48 }).h + 18);
    return;
  }
  const ns = S.sizes.get(n.id) || { h: 44 };
  const sib = {
    id: 'n_' + uid(),
    text: '',
    parent: n.parent,
    x: n.x,
    y: n.y + 0.5, // sorts right after its sibling; makeRoom() moves it below and pushes the rest down
    hue: n.hue,
    collapsed: false,
    column: null,
    order: maxOrder() + 1
  };
  S.board.nodes.push(sib);
  S.selected = sib.id;
  renderMindmap();
  makeRoom(sib.id);
  scheduleSave();
  renderMindmap();
  editNode(sib.id);
}

function addRootAt(wx, wy) {
  if (S.editing) commitEdit();
  pushHistory();
  const n = {
    id: 'n_' + uid(),
    text: '',
    parent: null,
    x: wx,
    y: wy,
    hue: nextHue(),
    collapsed: false,
    column: null,
    order: maxOrder() + 1
  };
  S.board.nodes.push(n);
  S.selected = n.id;
  renderMindmap();
  makeRoom(n.id);
  scheduleSave();
  renderMindmap();
  editNode(n.id);
}

/* ---------- Making room: cards claim their space instead of overlapping ---------- */

const ROOM_GAP = 14;   // vertical gap kept between cards
const ROOM_HGAP = 64;  // horizontal gap between a parent and its children

function nodeSize(n) {
  const el = nodeEl(n.id);
  if (el) return { w: el.offsetWidth, h: el.offsetHeight };
  return S.sizes.get(n.id) || { w: 160, h: 44 };
}

// Where the next child of p goes: under its lowest existing child, on the side the branch grows.
function childSlot(p) {
  const ps = nodeSize(p);
  const pcx = p.x + ps.w / 2;
  let side = 'right';
  if (p.parent === null) {
    // Central card: balance the map like MindManager, adding to the side with fewer branches.
    let left = 0, right = 0;
    for (const k of childrenOf(p.id)) {
      if (k.x == null) continue;
      if (k.x + nodeSize(k).w / 2 < pcx) left++;
      else right++;
    }
    side = left < right ? 'left' : 'right';
  } else {
    const gp = node(p.parent);
    if (gp && gp.x != null && pcx < gp.x + nodeSize(gp).w / 2) side = 'left';
  }
  const kids = childrenOf(p.id).filter((k) => k.x != null && ((k.x + nodeSize(k).w / 2 < pcx) === (side === 'left')));
  let y;
  if (kids.length) {
    y = Math.max(...kids.map((k) => k.y + nodeSize(k).h)) + ROOM_GAP;
  } else {
    y = p.y + ps.h / 2 - 22; // level with the parent (a fresh card is ~44px tall)
  }
  const x = side === 'right' ? p.x + ps.w + ROOM_HGAP : p.x - ROOM_HGAP - 160;
  return { x, y, side };
}

// Stacks branches so nothing overlaps, starting at the changed card and working up to the top of
// its tree. At each level the siblings on the changed card's side are taken top to bottom and every
// branch is pushed down just enough to clear the branches above it. One pass per level, and cards only
// ever move down, so it always finishes (no back-and-forth between interleaved branches).
// Works on the live DOM, so it can run while a card is being edited. Returns the number of cards moved.
function makeRoom(id) {
  const start = node(id);
  if (!start || start.x == null || S.board.view !== 'mindmap') return 0;
  const visible = new Set(visibleNodes().filter((n) => n.x != null && n.y != null).map((n) => n.id));
  const sizes = new Map();
  for (const nid of visible) {
    const sz = nodeSize(node(nid));
    sizes.set(nid, sz);
    S.sizes.set(nid, sz);
  }
  const moved = new Set();
  const branchIds = (rootId) => {
    const out = [], stack = [rootId], seen = new Set();
    while (stack.length) {
      const x = stack.pop();
      if (seen.has(x)) continue;
      seen.add(x);
      out.push(x);
      for (const k of childrenOf(x)) stack.push(k.id);
    }
    return out;
  };
  // Bounding box of the visible part of a branch.
  const branchBox = (rootId) => {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const nid of branchIds(rootId)) {
      if (!visible.has(nid)) continue;
      const n = node(nid), sz = sizes.get(nid);
      x1 = Math.min(x1, n.x); y1 = Math.min(y1, n.y);
      x2 = Math.max(x2, n.x + sz.w); y2 = Math.max(y2, n.y + sz.h);
    }
    return { x1, y1, x2, y2 };
  };
  const shift = (rootId, dy) => {
    for (const nid of branchIds(rootId)) {
      const n = node(nid);
      if (!n || n.y == null) continue;
      n.y += dy;
      moved.add(nid);
    }
  };
  const centerX = (n) => n.x + (sizes.get(n.id) || nodeSize(n)).w / 2;

  let cur = start;
  for (let level = 0; cur && level < 64; level++) {
    if (!cur.parent) {
      // A free topic (no parent): only nudge the changed card itself below any card it covers.
      if (cur === start) {
        for (let tries = 0; tries < visible.size; tries++) {
          const sz = sizes.get(start.id);
          const hit = [...visible].map(node).find((o) => o !== start && !isDescendant(o.id, start.id) &&
            o.x < start.x + sz.w && start.x < o.x + sizes.get(o.id).w &&
            o.y < start.y + sz.h + ROOM_GAP && start.y < o.y + sizes.get(o.id).h + ROOM_GAP);
          if (!hit) break;
          shift(start.id, hit.y + sizes.get(hit.id).h + ROOM_GAP - start.y);
        }
      }
      break;
    }
    const p = node(cur.parent);
    if (!p || p.x == null) break;
    const pcx = centerX(p);
    const left = centerX(cur) < pcx;
    const sibs = childrenOf(p.id)
      .filter((k) => visible.has(k.id) && (centerX(k) < pcx) === left)
      .sort((a, b) => a.y - b.y || (a.id === start.id ? 1 : b.id === start.id ? -1 : 0));
    const placed = [];
    for (const k of sibs) {
      const box = branchBox(k.id);
      let need = -Infinity;
      for (const q of placed) {
        if (q.x1 < box.x2 && box.x1 < q.x2) need = Math.max(need, q.y2 + ROOM_GAP);
      }
      if (need > box.y1) {
        const dy = need - box.y1;
        shift(k.id, dy);
        box.y1 += dy;
        box.y2 += dy;
      }
      placed.push(box);
    }
    cur = p;
  }
  // Free topics (other trees) that the changed tree now covers move down out of its way, with their branch.
  let treeRoot = start;
  for (let i = 0; treeRoot.parent && i < 64; i++) treeRoot = node(treeRoot.parent) || treeRoot;
  const treeIds = branchIds(treeRoot.id).filter((nid) => visible.has(nid));
  for (const r of S.board.nodes) {
    if (r.parent || r === treeRoot || !visible.has(r.id)) continue;
    const freeIds = branchIds(r.id).filter((nid) => visible.has(nid));
    for (let tries = 0; tries < treeIds.length; tries++) {
      let dy = 0;
      for (const a of treeIds) {
        const an = node(a), as = sizes.get(a);
        for (const f of freeIds) {
          const fn = node(f), fs = sizes.get(f);
          if (an.x < fn.x + fs.w && fn.x < an.x + as.w && an.y < fn.y + fs.h + ROOM_GAP && fn.y < an.y + as.h + ROOM_GAP) {
            dy = Math.max(dy, an.y + as.h + ROOM_GAP - fn.y);
          }
        }
      }
      if (dy <= 0) break;
      shift(r.id, dy);
    }
  }
  for (const nid of moved) {
    const el = nodeEl(nid);
    const n = node(nid);
    if (el && n) el.style.transform = `translate(${n.x}px, ${n.y}px)`;
  }
  if (moved.size) drawWires();
  return moved.size;
}

// "Tidy": lays the whole map out cleanly. Branches keep their side and their top-to-bottom order,
// each parent sits centred on its children, and free topics stay put with their own branches tidied.
function tidyMap() {
  if (!S.board || S.board.view !== 'mindmap') return;
  if (S.editing) commitEdit();
  const placedNodes = S.board.nodes.filter((n) => n.x != null && n.y != null);
  if (!placedNodes.length) return;
  pushHistory();
  const size = (n) => nodeSize(n);
  const kidsOf = (n) => childrenOf(n.id).filter((k) => k.x != null && k.y != null).sort((a, b) => a.y - b.y);
  const memo = new Map();
  const blockH = (n) => {
    if (memo.has(n.id)) return memo.get(n.id);
    memo.set(n.id, size(n).h); // guards against cycles
    const kids = kidsOf(n);
    let h = size(n).h;
    if (kids.length && !n.collapsed) h = Math.max(h, stackH(kids));
    memo.set(n.id, h);
    return h;
  };
  const stackH = (kids) => kids.reduce((s, k) => s + blockH(k), 0) + ROOM_GAP * Math.max(0, kids.length - 1);
  const done = new Set();
  const layKids = (n, side, kids, top) => {
    let y = top;
    for (const k of kids) {
      k.x = side === 'right' ? n.x + size(n).w + ROOM_HGAP : n.x - ROOM_HGAP - size(k).w;
      place(k, side, y);
      y += blockH(k) + ROOM_GAP;
    }
  };
  const place = (n, side, top) => {
    if (done.has(n.id)) return;
    done.add(n.id);
    const bh = blockH(n);
    n.y = top + (bh - size(n).h) / 2;
    const kids = kidsOf(n);
    if (!kids.length) return;
    // Collapsed branches are laid out too (so expanding them later looks right) but take no space now.
    const total = stackH(kids);
    layKids(n, side, kids, n.collapsed ? n.y + size(n).h / 2 - total / 2 : top + (bh - total) / 2);
  };
  for (const r of placedNodes.filter((n) => !n.parent)) {
    done.add(r.id);
    const rcx = r.x + size(r).w / 2;
    const kids = kidsOf(r);
    for (const side of ['right', 'left']) {
      const group = kids.filter((k) => ((k.x + size(k).w / 2) < rcx ? 'left' : 'right') === side);
      if (group.length) layKids(r, side, group, r.y + size(r).h / 2 - stackH(group) / 2);
    }
  }
  pushHistory();
  scheduleSave();
  renderMindmap();
  fitView(true);
}

function onEditInput() {
  if (S.editing && makeRoom(S.editing)) positionMiniToolbar();
}

function deleteNode(id) {
  if (S.editing) commitEdit();
  const n = node(id);
  if (!n) return;
  pushHistory();
  const parent = n.parent;
  for (const k of childrenOf(id)) k.parent = parent;
  S.board.nodes = S.board.nodes.filter((x) => x.id !== id);
  if (S.selected === id) S.selected = parent || (S.board.nodes[0] && S.board.nodes[0].id) || null;
  scheduleSave();
  if (S.board.view === 'mindmap') renderMindmap();
  else renderKanban();
}

function toggleCollapse(id) {
  const n = node(id);
  if (!n) return;
  pushHistory();
  n.collapsed = !n.collapsed;
  renderMindmap();
  if (!n.collapsed) makeRoom(id);
  scheduleSave();
  buildMiniToolbar();
  positionMiniToolbar();
}

function toggleEpic(id) {
  if (S.editing) commitEdit();
  const n = node(id);
  if (!n) return;
  pushHistory();
  n.epic = !n.epic;
  scheduleSave();
  if (S.board.view === 'mindmap') {
    renderMindmap();
    buildMiniToolbar();
    positionMiniToolbar();
  } else {
    renderKanban();
  }
}

function toggleAllCollapsed() {
  if (S.editing) commitEdit();
  const withKids = S.board.nodes.filter((n) => childrenOf(n.id).length);
  if (!withKids.length) return;
  pushHistory();
  const anyCollapsed = withKids.some((n) => n.collapsed);
  withKids.forEach((n) => { n.collapsed = !anyCollapsed; });
  scheduleSave();
  renderMindmap();
  buildMiniToolbar();
  positionMiniToolbar();
}

function editNode(id) {
  if (S.editing) commitEdit();
  const n = node(id);
  const el = nodeEl(id);
  if (!n || !el) return;
  S.selected = id;
  S.editing = id;
  hideMiniToolbar();
  for (const other of els.world.querySelectorAll('.node')) {
    other.classList.toggle('selected', other === el);
  }
  el.classList.add('editing');
  const txt = el.querySelector('.node-text');
  try {
    txt.contentEditable = 'plaintext-only';
  } catch (_) {
    txt.contentEditable = 'true';
  }
  if (txt.contentEditable !== 'plaintext-only' && txt.contentEditable !== 'true') txt.contentEditable = 'true';
  txt.addEventListener('keydown', onEditKey);
  txt.addEventListener('paste', onEditPaste);
  txt.addEventListener('blur', onEditBlur);
  txt.addEventListener('input', onEditInput);
  txt.focus();
  const r = document.createRange();
  r.selectNodeContents(txt);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(r);
}

function onEditKey(e) {
  e.stopPropagation();
  if (e.key === 'Escape') {
    e.preventDefault();
    cancelEdit();
  } else if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    commitEdit();
  }
}

function onEditPaste(e) {
  e.preventDefault();
  const t = e.clipboardData.getData('text/plain');
  document.execCommand('insertText', false, t);
}

function onEditBlur() {
  commitEdit();
}

function commitEdit() {
  if (!S.editing) return;
  const id = S.editing;
  S.editing = null;
  const el = nodeEl(id);
  const txt = el && el.querySelector('.node-text');
  let text = '';
  if (txt) {
    text = txt.innerText.replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').trim();
    txt.removeEventListener('keydown', onEditKey);
    txt.removeEventListener('paste', onEditPaste);
    txt.removeEventListener('blur', onEditBlur);
    txt.removeEventListener('input', onEditInput);
    txt.blur();
    txt.contentEditable = 'false';
  }
  if (el) {
    el.classList.remove('editing');
    if (txt) txt.textContent = text;
  }
  const n = node(id);
  if (n && n.text !== text) {
    pushHistory();
    n.text = text;
    scheduleSave();
  }
  renderMindmap();
  if (makeRoom(id)) scheduleSave();
  buildMiniToolbar();
  positionMiniToolbar();
}

function cancelEdit() {
  if (!S.editing) return;
  const id = S.editing;
  S.editing = null;
  const el = nodeEl(id);
  const txt = el && el.querySelector('.node-text');
  const n = node(id);
  if (txt) {
    txt.removeEventListener('keydown', onEditKey);
    txt.removeEventListener('paste', onEditPaste);
    txt.removeEventListener('blur', onEditBlur);
    txt.removeEventListener('input', onEditInput);
    txt.blur();
    txt.contentEditable = 'false';
    if (n) txt.textContent = n.text;
  }
  if (el) el.classList.remove('editing');
  renderMindmap();
  buildMiniToolbar();
  positionMiniToolbar();
}

function onWheel(e) {
  e.preventDefault();
  const r = els.canvas.getBoundingClientRect();
  zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top);
}

function onCanvasPointerDown(e) {
  if (e.button !== 0 && e.button !== 1) return;
  if (e.target.closest('.node') || e.target.closest('.mini-tb')) return;
  S.pan = { sx: e.clientX, sy: e.clientY, vx: S.vp.x, vy: S.vp.y, moved: false };
}

function onCanvasDblClick(e) {
  const nel = e.target.closest('.node');
  if (nel) {
    editNode(nel.dataset.id);
    return;
  }
  if (e.target.closest('.mini-tb')) return;
  const w = toWorld(e.clientX, e.clientY);
  addRootAt(w.x - 90, w.y - 24);
}

function onGlobalPointerMove(e) {
  if (S.pan) {
    const dx = e.clientX - S.pan.sx;
    const dy = e.clientY - S.pan.sy;
    if (!S.pan.moved && Math.hypot(dx, dy) > 3) {
      S.pan.moved = true;
      els.canvas.classList.add('panning');
    }
    if (S.pan.moved) {
      S.vp.x = S.pan.vx + dx;
      S.vp.y = S.pan.vy + dy;
      applyTransform();
      positionMiniToolbar();
    }
    return;
  }
  if (S.drag) onDragMove(e);
}

function onGlobalPointerUp() {
  if (S.pan) {
    const moved = S.pan.moved;
    S.pan = null;
    els.canvas.classList.remove('panning');
    if (!moved) deselect();
    return;
  }
  if (S.drag) onDragEnd();
}

function onNodePointerDown(e) {
  if (S.editing) return;
  if (e.button !== 0) return;
  const nel = e.target.closest('.node');
  if (!nel) return;
  e.stopPropagation();
  if (e.target.closest('.chev')) return;
  const n = node(nel.dataset.id);
  if (!n) return;
  S.drag = { id: n.id, el: nel, sx: e.clientX, sy: e.clientY, ox: n.x, oy: n.y, moved: false, target: null };
}

function onDragMove(e) {
  const d = S.drag;
  const dx = e.clientX - d.sx;
  const dy = e.clientY - d.sy;
  if (!d.moved) {
    if (Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    d.el.classList.add('dragging');
    hideMiniToolbar();
  }
  const n = node(d.id);
  if (!n) return;
  n.x = d.ox + dx / S.vp.k;
  n.y = d.oy + dy / S.vp.k;
  d.el.style.transform = `translate(${n.x}px, ${n.y}px)`;
  drawWires();
  updateDropHint(e);
}

function updateDropHint(e) {
  const d = S.drag;
  const w = toWorld(e.clientX, e.clientY);
  let target = null;
  for (const el of [...els.world.querySelectorAll('.node')].reverse()) {
    const id = el.dataset.id;
    if (id === d.id) continue;
    const n = node(id);
    if (!n) continue;
    const sz = S.sizes.get(id);
    if (!sz) continue;
    if (w.x >= n.x && w.x <= n.x + sz.w && w.y >= n.y && w.y <= n.y + sz.h) {
      target = id;
      break;
    }
  }
  if (target && isDescendant(target, d.id)) target = null;
  if (target && node(d.id).parent === target) target = null;
  if (S.hintTarget && S.hintTarget !== target) {
    const pe = nodeEl(S.hintTarget);
    if (pe) pe.classList.remove('drop-hint');
  }
  if (target) {
    const te = nodeEl(target);
    if (te) te.classList.add('drop-hint');
  }
  S.hintTarget = target;
  d.target = target;
}

function onDragEnd() {
  const d = S.drag;
  S.drag = null;
  if (S.hintTarget) {
    const pe = nodeEl(S.hintTarget);
    if (pe) pe.classList.remove('drop-hint');
    S.hintTarget = null;
  }
  if (!d.moved) {
    selectNode(d.id);
    return;
  }
  d.el.classList.remove('dragging');
  pushHistory();
  if (d.target) {
    const n = node(d.id);
    const t = node(d.target);
    if (n && t) {
      n.parent = t.id;
      const ts = S.sizes.get(t.id) || { w: 160, h: 44 };
      n.x = t.x + ts.w + 56;
      n.y = t.y + childrenOf(t.id).length * 36 - 18;
      if (t.collapsed) t.collapsed = false;
    }
  }
  scheduleSave();
  renderMindmap();
}

function onWorldClick(e) {
  const chev = e.target.closest('.chev');
  if (!chev) return;
  const nel = chev.closest('.node');
  if (nel) toggleCollapse(nel.dataset.id);
}

function bindMindmap() {
  els.canvas.addEventListener('wheel', onWheel, { passive: false });
  els.canvas.addEventListener('pointerdown', onCanvasPointerDown);
  els.canvas.addEventListener('dblclick', onCanvasDblClick);
  els.world.addEventListener('pointerdown', onNodePointerDown);
  els.world.addEventListener('click', onWorldClick);
  els.mini.addEventListener('pointerenter', armMiniFade);
  els.mini.addEventListener('pointerleave', armMiniFade);
  document.addEventListener('pointermove', onGlobalPointerMove);
  document.addEventListener('pointerup', onGlobalPointerUp);
  document.addEventListener('pointercancel', onGlobalPointerUp);
}

function bindKeys() {
  document.addEventListener('keydown', (e) => {
    const inEditor = e.target.closest('input, textarea, [contenteditable="true"], [contenteditable="plaintext-only"]');
    if (inEditor) {
      if (S.editing && e.key === 'Escape') {
        e.preventDefault();
        cancelEdit();
      }
      return;
    }
    if (!S.board) return;
    if (e.key === 'Escape') {
      els.boardMenu.hidden = true;
      if (S.board.view === 'mindmap') deselect();
      return;
    }
    if (S.board.view !== 'mindmap' || !S.selected) return;
    switch (e.key) {
      case 'Tab':
        e.preventDefault();
        addChild(S.selected);
        break;
      case 'Enter':
        e.preventDefault();
        addSibling(S.selected);
        break;
      case 'Delete':
      case 'Backspace':
        e.preventDefault();
        deleteNode(S.selected);
        break;
      case 'f':
      case 'F':
        e.preventDefault();
        fitView(true);
        break;
      case 'e':
      case 'E':
        e.preventDefault();
        toggleEpic(S.selected);
        break;
      case 'n':
      case 'N':
        e.preventDefault();
        openDetails(S.selected);
        break;
      case '+':
      case '=': {
        e.preventDefault();
        const c = canvasCenter();
        zoomAt(1.25, c.x, c.y);
        break;
      }
      case '-': {
        e.preventDefault();
        const c = canvasCenter();
        zoomAt(1 / 1.25, c.x, c.y);
        break;
      }
      case '0': {
        e.preventDefault();
        const c = canvasCenter();
        zoomAt(1 / S.vp.k, c.x, c.y);
        break;
      }
    }
  });
}
