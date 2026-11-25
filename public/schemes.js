'use strict';

/* Colour schemes — stored per board (board.scheme) and applied to the mind map, kanban and exports.
   Cards keep their "classic" hue in the data; a scheme maps each classic palette slot to its own hue,
   so switching schemes is purely visual, survives undo/redo and switching back restores the original.
   ui: { ah, as } = accent hue/saturation, { th, ts } = surface tint hue/saturation. Classic has no ui
   override and keeps the hand-tuned colours in style.css. */
const SCHEMES = [
  { id: 'classic', name: 'Classic', hues: null, sat: 1, lit: 0, ui: null },
  { id: 'ocean', name: 'Ocean', hues: [205, 185, 222, 170, 195, 240, 160, 212, 178, 250, 198, 230], sat: 1, lit: 0, ui: { ah: 199, as: 78, th: 200, ts: 38 } },
  { id: 'forest', name: 'Forest', hues: [140, 95, 30, 160, 75, 115, 45, 170, 60, 130, 20, 150], sat: 0.85, lit: -3, ui: { ah: 152, as: 48, th: 110, ts: 22 } },
  { id: 'sunset', name: 'Sunset', hues: [12, 28, 345, 40, 0, 330, 20, 50, 355, 35, 315, 8], sat: 1.05, lit: 0, ui: { ah: 14, as: 76, th: 25, ts: 45 } },
  { id: 'pastel', name: 'Pastel', hues: null, sat: 0.6, lit: 10, ui: { ah: 262, as: 58, th: 270, ts: 40 } },
  { id: 'vivid', name: 'Vivid', hues: null, sat: 1.35, lit: -3, ui: { ah: 328, as: 84, th: 300, ts: 20 } },
  { id: 'graphite', name: 'Graphite', hues: [215, 200, 225, 210, 195, 230, 205, 220, 190, 235, 212, 218], sat: 0.28, lit: -4, ui: { ah: 215, as: 22, th: 215, ts: 12 } }
];

function schemeById(id) {
  return SCHEMES.find((s) => s.id === id) || SCHEMES[0];
}

function currentScheme() {
  return schemeById(S.board && S.board.scheme);
}

// Index of the classic palette slot a stored hue belongs to (nearest hue for imported/custom values).
function classicIndex(h) {
  const exact = PALETTE.indexOf(h);
  if (exact >= 0) return exact;
  let best = 0, bd = Infinity;
  PALETTE.forEach((p, i) => {
    const d = Math.min(Math.abs(p - h), 360 - Math.abs(p - h));
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

function schemeColor(h, s, l, scheme) {
  const sc = scheme || currentScheme();
  if (sc.id === 'classic') return { h, s, l };
  return {
    h: sc.hues ? sc.hues[classicIndex(h) % sc.hues.length] : h,
    s: Math.min(100, Math.round(s * sc.sat)),
    l: Math.max(0, Math.min(100, l + sc.lit))
  };
}

function schemeHue(h) {
  return schemeColor(h, 0, 0).h;
}

function applyScheme() {
  const sc = currentScheme();
  const root = document.documentElement;
  if (!sc.ui) {
    root.removeAttribute('data-scheme');
    for (const v of ['--ah', '--as', '--th', '--ts']) root.style.removeProperty(v);
  } else {
    root.setAttribute('data-scheme', sc.id);
    root.style.setProperty('--ah', sc.ui.ah);
    root.style.setProperty('--as', sc.ui.as + '%');
    root.style.setProperty('--th', sc.ui.th);
    root.style.setProperty('--ts', sc.ui.ts + '%');
  }
  root.style.setProperty('--bsat', sc.sat);
  root.style.setProperty('--blit', sc.lit + '%');
  if (els.schemeMenu && !els.schemeMenu.hidden) renderSchemeMenu();
}

function setScheme(id) {
  if (!S.board || currentScheme().id === id) return;
  if (S.editing) commitEdit();
  S.board.scheme = id;
  scheduleSave();
  renderAll();
}

function renderSchemeMenu() {
  const menu = els.schemeMenu;
  menu.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'menu-label';
  head.textContent = 'Colour scheme — this board';
  menu.appendChild(head);
  const active = currentScheme().id;
  for (const sc of SCHEMES) {
    const b = document.createElement('button');
    b.className = 'scheme-item' + (sc.id === active ? ' active' : '');
    b.dataset.scheme = sc.id;
    const sw = document.createElement('span');
    sw.className = 'scheme-sw';
    for (const h of PALETTE.slice(0, 6)) {
      const c = schemeColor(h, 65, 55, sc);
      const dot = document.createElement('i');
      dot.style.background = `hsl(${c.h} ${c.s}% ${c.l}%)`;
      sw.appendChild(dot);
    }
    const name = document.createElement('span');
    name.className = 'scheme-name';
    name.textContent = sc.name;
    const check = document.createElement('span');
    check.className = 'scheme-check';
    check.textContent = sc.id === active ? '✓' : '';
    b.append(sw, name, check);
    menu.appendChild(b);
  }
}

function bindSchemeMenu() {
  els.schemeBtn.addEventListener('click', () => {
    if (els.schemeMenu.hidden) {
      renderSchemeMenu();
      els.schemeMenu.hidden = false;
    } else {
      els.schemeMenu.hidden = true;
    }
  });
  els.schemeMenu.addEventListener('click', (e) => {
    const b = e.target.closest('.scheme-item');
    if (b) setScheme(b.dataset.scheme);
  });
  document.addEventListener('pointerdown', (e) => {
    if (!els.schemeMenu.hidden && !e.target.closest('.scheme-ctl')) els.schemeMenu.hidden = true;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.schemeMenu.hidden) els.schemeMenu.hidden = true;
  });
}
